// 账户操作：注销账号（需要 service_role，仅在服务端使用）
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cors, json } from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const auth = req.headers.get('Authorization') || '';
    if (!auth) return json({ error: 'missing authorization' }, 401);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: { user }, error } = await sb.auth.getUser();
    if (error || !user) return json({ error: 'unauthorized' }, 401);

    const body = await req.json().catch(() => ({}));
    if (body.action === 'gh') {
      /* GitHub 账号信息：登录名 + 公开仓库数（GitHub 公开接口即可，不需要令牌） */
      const ids = (user.identities || []) as Array<{ provider?: string; identity_id?: string; identity_data?: Record<string, unknown> }>;
      const gh = ids.find(i => i.provider === 'github');
      if (!gh) return json({ error: 'not a github account' }, 400);
      const d = gh.identity_data || {};
      const login = String(d.user_name || d.preferred_username || '');
      let repos: number | null = null, url = login ? 'https://github.com/' + login : '';
      if (login) {
        try {
          const tok = Deno.env.get('GITHUB_TOKEN') || '';
          const get = (auth: boolean) => fetch('https://api.github.com/users/' + encodeURIComponent(login), { headers: { accept: 'application/vnd.github+json', 'user-agent': 'townee-ai', ...(auth && tok ? { authorization: 'Bearer ' + tok } : {}) } });
          let r = await get(!!tok);
          if (!r.ok && tok) r = await get(false);
          if (r.ok) { const j = await r.json(); if (typeof j.public_repos === 'number') repos = j.public_repos; if (j.html_url) url = String(j.html_url); }
        } catch (e) { /* 查不到就留空 */ }
      }
      return json({ ok: true, login, id: String(d.id || gh.identity_id || ''), repos, url, avatar: String(d.avatar_url || '') });
    }
    if (body.action !== 'delete') return json({ error: 'unknown action' }, 400);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const { error: e2 } = await admin.auth.admin.deleteUser(user.id);
    if (e2) return json({ error: e2.message }, 500);
    return json({ ok: true });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
