// GitHub 一键登录：授权与回调都在服务端完成，密钥不进前端。
// /start    → 跳去 GitHub 授权页
// /callback → GitHub 跳回这里：换令牌、读 GitHub 资料、找到或创建独立账号、签发一次性登录凭证后跳回应用
import { cors } from '../_shared/cors.ts';

const SUPA = Deno.env.get('SUPABASE_URL')!;
const SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const GH_ID = Deno.env.get('GITHUB_CLIENT_ID')!;
const GH_SECRET = Deno.env.get('GITHUB_CLIENT_SECRET')!;
const APP = (Deno.env.get('APP_URL') || 'https://liorastudio0412.github.io/townee-ai/').replace(/\/*$/, '/');
const FN = SUPA + '/functions/v1/gh-auth';
/* 占位邮箱：不是真实信箱，只用来让服务端签发一次性登录凭证；绑定真实邮箱后会被换掉 */
const SYNTH = (id: number) => 'gh-' + id + '@github.townee.local';

const admin = (path: string, init: RequestInit = {}) =>
  fetch(SUPA + path, { ...init, headers: { apikey: SRK, Authorization: 'Bearer ' + SRK, 'Content-Type': 'application/json', ...(init.headers || {}) } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'content-type': 'application/json' } });

async function sign(msg: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(GH_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(msg)))].map(b => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const path = url.pathname;

  if (path.endsWith('/start')) {
    const ts = String(Date.now()), nonce = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
    const u = new URL('https://github.com/login/oauth/authorize');
    u.searchParams.set('client_id', GH_ID);
    u.searchParams.set('redirect_uri', FN + '/callback');
    u.searchParams.set('scope', 'read:user');
    u.searchParams.set('state', ts + '.' + nonce + '.' + (await sign(ts + '.' + nonce)));
    u.searchParams.set('allow_signup', 'false');
    return Response.redirect(u.toString(), 302);
  }

  if (path.endsWith('/callback')) {
    const fail = (msg: string) => Response.redirect(APP + '#gh_error=' + encodeURIComponent(msg), 302);
    try {
      const code = url.searchParams.get('code') || '';
      const [ts, nonce, sig] = (url.searchParams.get('state') || '').split('.');
      if (!code) return fail('已取消 GitHub 授权');
      if (!ts || !nonce || !sig || (await sign(ts + '.' + nonce)) !== sig) return fail('授权状态无效，请重新登录');
      if (Date.now() - Number(ts) > 10 * 60 * 1000) return fail('授权已过期，请重新登录');

      const tok = await (await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ client_id: GH_ID, client_secret: GH_SECRET, code, redirect_uri: FN + '/callback' }),
      })).json();
      if (!tok || !tok.access_token) return fail('GitHub 授权没有完成，请再试一次');

      const me = await fetch('https://api.github.com/user', { headers: { accept: 'application/vnd.github+json', authorization: 'Bearer ' + tok.access_token, 'user-agent': 'townee-ai' } });
      if (!me.ok) return fail('读取 GitHub 资料失败');
      const g = await me.json();
      const gid = Number(g.id);
      if (!gid || !g.login) return fail('读取 GitHub 资料失败');

      /* 找到或创建账号：GitHub 账号永远是独立账号，不会和邮箱账号合并 */
      let email = SYNTH(gid);
      const q = await admin('/rest/v1/gh_accounts?github_id=eq.' + gid + '&select=user_id').then(r => r.json()).catch(() => []);
      const found = Array.isArray(q) && q[0] ? String(q[0].user_id) : '';
      if (found) {
        const u = await admin('/auth/v1/admin/users/' + found).then(r => r.json()).catch(() => null);
        if (!u || !u.id) return fail('账号状态异常，请稍后再试');
        if (u.email) email = String(u.email);
        await admin('/rest/v1/gh_accounts?github_id=eq.' + gid, { method: 'PATCH', body: JSON.stringify({ login: String(g.login), avatar: String(g.avatar_url || '') }) });
      } else {
        const cu = await admin('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({
          email, email_confirm: true,
          user_metadata: { provider: 'github', github_id: gid, login: String(g.login), gh_avatar: String(g.avatar_url || '') },
        }) });
        const cj = await cu.json().catch(() => ({}));
        if (!cu.ok || !cj.id) return fail('创建账号失败，请稍后再试');
        await admin('/rest/v1/gh_accounts', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ github_id: gid, user_id: cj.id, login: String(g.login), avatar: String(g.avatar_url || '') }) });
      }

      /* 签发一次性登录凭证（不发邮件）：浏览器跟随后自动跳回应用并带上会话 */
      const gl = await admin('/auth/v1/admin/generate_link', { method: 'POST', body: JSON.stringify({ type: 'magiclink', email, options: { redirect_to: APP } }) });
      const gj = await gl.json().catch(() => ({}));
      if (!gl.ok || !gj.action_link) return fail('签发登录凭证失败，请稍后再试');
      return Response.redirect(String(gj.action_link), 302);
    } catch (e) {
      return fail('GitHub 登录失败，请稍后再试');
    }
  }

  return json({ error: 'not found' }, 404);
});
