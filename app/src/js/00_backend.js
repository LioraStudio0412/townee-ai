<script>
'use strict';
/* ============================================================
   00 后端接入：Supabase 登录 / 数据库 / Edge Functions
   配置由构建脚本注入（见 app/build.py）。这里只有公开的客户端钥匙（anon key），
   真正的密钥（DeepSeek、邮箱授权码、service_role）只在服务端，仓库与网页里都没有。
   ============================================================ */
const CFG = (() => { try { return JSON.parse('__APP_CONFIG__') || {}; } catch (e) { return {}; } })();
const APP_VERSION = CFG.version || 'dev';

const SB = (() => {
  const BASE = CFG.supabaseUrl || '', KEY = CFG.supabaseAnonKey || '';
  const SKEY = 'townee.session';
  const ready = !!(BASE && KEY);
  let session = null, timer = 0, pending = null;

  const hdr = (token, extra) => Object.assign({ apikey: KEY, Authorization: 'Bearer ' + (token || KEY) }, extra || {});
  async function parse(r) {
    const text = await r.text();
    let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
    return { ok: r.ok, status: r.status, data: data, text: text };
  }
  function save(s) {
    session = s;
    try { s ? localStorage.setItem(SKEY, JSON.stringify(s)) : localStorage.removeItem(SKEY); } catch (e) {}
    arm();
  }
  /* 提前 90 秒自动续期，页面放着不动也不会掉登录 */
  function arm() {
    clearTimeout(timer);
    if (!session || !session.refresh_token) return;
    const exp = (session.expires_at ? session.expires_at * 1000 : Date.now() + 3600000) - Date.now() - 90000;
    timer = setTimeout(refresh, Math.max(8000, exp));
  }
  async function refresh() {
    if (!session || !session.refresh_token) return null;
    if (pending) return pending;
    pending = (async () => {
      try {
        const r = await fetch(BASE + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', headers: hdr(null, { 'content-type': 'application/json' }),
          body: JSON.stringify({ refresh_token: session.refresh_token })
        });
        const d = await parse(r);
        if (d.ok && d.data && d.data.access_token) { save(d.data); return session; }
        if (d.status === 400 || d.status === 401) save(null);   /* 刷新令牌失效：退回未登录 */
        return null;
      } catch (e) { return null; } finally { pending = null; }
    })();
    return pending;
  }
  async function token() {
    if (!session) return null;
    const exp = session.expires_at ? session.expires_at * 1000 : 0;
    if (exp && Date.now() > exp - 60000) await refresh();
    return session ? session.access_token : null;
  }
  async function call(path, o) {
    o = o || {};
    if (!ready) return { ok: false, status: 0, data: null, text: 'backend not configured' };
    const t = o.noAuth ? null : await token();
    let r;
    try {
      r = await fetch(BASE + path, {
        method: o.method || 'POST',
        headers: hdr(t, Object.assign({ 'content-type': 'application/json' }, o.headers)),
        body: o.body != null ? JSON.stringify(o.body) : undefined,
        signal: o.signal
      });
    } catch (e) {
      if (o.signal && o.signal.aborted) return { ok: false, status: 0, aborted: true, data: null, text: 'aborted' };
      return { ok: false, status: 0, net: true, data: null, text: String((e && e.message) || e) };
    }
    if (o.raw && r.ok) return r;
    return parse(r);
  }

  /* 服务端返回的英文错误 → 中文提示（服务端文案在 d.data 里，包装层只有 ok/status） */
  function errMsg(d, fallback) {
    const b = d && d.data && typeof d.data === 'object' ? d.data : (d || {});
    const raw = b.error_description || b.msg || b.message || (b.error && b.error.message) || b.error;
    const s = String(raw || '');
    if (/Invalid login credentials/i.test(s)) return '邮箱或密码不正确';
    if (/Email not confirmed/i.test(s)) return '这个邮箱还没有完成验证';
    if (/Token has expired|invalid.*token|otp_expired|token.*invalid/i.test(s)) return '验证码不正确或已过期';
    if (/already registered|already been registered|email.*already/i.test(s)) return '这个邮箱已经注册过了，直接登录就好';
    if (/rate limit|too many|over_email_send_rate_limit/i.test(s)) return '操作太频繁，请稍后再试';
    if (/different from the old|same.*password/i.test(s)) return '新密码不能和旧密码相同';
    if (/Password should be at least/i.test(s)) return '密码至少 8 位';
    if (/weak|easy to guess/i.test(s)) return '密码太简单，换一个试试';
    if (/invalid.*email|unable to validate email/i.test(s)) return '请输入正确的邮箱地址';
    if (d && d.net) return '网络连接失败，请检查网络后重试';
    if (d && d.status === 429) return '操作太频繁，请稍后再试';
    if (d && d.status === 500) return '服务器开小差了，请稍后再试';
    return s && s.length < 100 ? s : (fallback || '操作失败，请稍后再试');
  }

  function restore() {
    try {
      const s = JSON.parse(localStorage.getItem(SKEY) || 'null');
      if (s && s.access_token && s.user && s.user.id) { session = s; arm(); return true; }
    } catch (e) {}
    session = null; return false;
  }
  const user = () => (session ? session.user : null);
  const uid = () => (session && session.user ? session.user.id : null);

  /* ---------- GitHub 一键登录（OAuth 隐式流：授权完带着令牌跳回本页） ---------- */
  const oauthHash = () => { try { return new URLSearchParams((location.hash || '').replace(/^#/, '')); } catch (e) { return new URLSearchParams(''); } };
  const hasOAuth = () => { const q = oauthHash(); return q.has('access_token') || q.has('error') || q.has('error_description') || q.has('gh_error'); };
  const ghStart = () => BASE + '/functions/v1/gh-auth/start';
  /* GitHub 头像走自家边缘函数代理：手机上直连 avatars.githubusercontent.com 经常加载失败 */
  const av = u => /^https:\/\/avatars\d*\.githubusercontent\.com\//.test(u || '') ? BASE + '/functions/v1/avatar?u=' + encodeURIComponent(u) : u;
  /* 头像兜底：图片加载失败时退回昵称首字 / 默认图标，不留裂图 */
  document.addEventListener('error', e => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG' || !t.hasAttribute('data-av')) return;
    const p = t.parentNode; if (!p) return;
    const fb = p.getAttribute('data-fb') || ''; t.remove(); if (fb) p.innerHTML = fb;
  }, true);
  async function adoptOAuth() {
    const q = oauthHash(), at = q.get('access_token'), ghErr = q.get('gh_error'), err = ghErr || q.get('error_description') || q.get('error');
    const clean = () => { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} };
    if (!at) { clean(); return err ? { ok: false, err: ghErr || (/access_denied/i.test(err) ? '已取消 GitHub 授权' : 'GitHub 授权没有完成，请再试一次') } : null; }
    let u = null;
    try { const r = await fetch(BASE + '/auth/v1/user', { headers: { apikey: KEY, Authorization: 'Bearer ' + at } }); u = await r.json(); } catch (e) { u = null; }
    clean();
    if (!u || !u.id) return { ok: false, err: 'GitHub 授权没有完成，请再试一次' };
    const exp = Number(q.get('expires_in') || 3600);
    save({ access_token: at, refresh_token: q.get('refresh_token') || '', token_type: 'bearer', expires_in: exp,
      expires_at: Math.floor(Date.now() / 1000) + exp, provider_token: q.get('provider_token') || '', user: u });
    return { ok: true };
  }

  return {
    ready, restore, user, uid, errMsg, token, call, hasOAuth, ghStart, adoptOAuth, av,
    /* 邮箱验证码（登录 / 注册）；create=true 时邮箱没注册过会自动建号 */
    signInWithOtp: (email, create) => call('/auth/v1/otp', { noAuth: true, body: { email: email, create_user: !!create } }),
    /* 找回密码验证码 */
    recover: email => call('/auth/v1/recover', { noAuth: true, body: { email: email } }),
    verifyOtp: async (email, code, type) => {
      const d = await call('/auth/v1/verify', { noAuth: true, body: { email: email, token: code, type: type } });
      if (d.ok && d.data && d.data.access_token) save(d.data);
      return d;
    },
    signInWithPassword: async (email, password, keep) => {
      const d = await call('/auth/v1/token?grant_type=password', { noAuth: true, body: { email: email, password: password } });
      if (d.ok && d.data && d.data.access_token && keep !== false) save(d.data);
      return d;
    },
    updateUser: async patch => {
      const d = await call('/auth/v1/user', { method: 'PUT', body: patch });
      if (d.ok && d.data && session) { session.user = d.data; save(session); }
      return d;
    },
    signOut: async () => { try { await call('/auth/v1/logout', { body: {} }); } catch (e) {} save(null); },
    /* Edge Function；raw=true 时返回原始 Response（流式） */
    fn: (name, body, o) => call('/functions/v1/' + name, Object.assign({ body: body }, o)),
    /* 数据库（行级权限保证只能读写自己的数据） */
    rest: (table, o) => {
      o = o || {};
      const headers = {}; if (o.prefer) headers.Prefer = o.prefer;
      return call('/rest/v1/' + table + (o.query ? '?' + o.query : ''), { method: o.method || 'GET', headers: headers, body: o.body });
    }
  };
})();

/* ============================================================
   云端同步：对话 / 消息 / 设置 / 资料
   本机 localStorage 仍是缓存，断网时照常能看；登录后以云端为准
   ============================================================ */
const Cloud = (() => {
  const PREFS = ['theme', 'mode', 'model', 'search', 'speed', 'haptic'];
  let sig = {}, timer = 0, prefTimer = 0, busy = false, again = false, hasProfile = false, needsProfile = false;
  const prefsNow = () => { const o = {}; PREFS.forEach(k => { o[k] = store.get(k, null); }); return o; };
  const sigOf = c => c.id + '|' + c.title + '|' + c.updated + '|' + c.messages.map(m =>
    m.id + ':' + (m.text || '').length + ':' + (m.thinking || '').length + ':' + (m.liked || 0) + ':' + (m.stopped ? 1 : 0) + ':' + (m.time || 0)).join(',');
  const rowOf = (m, c, uid) => ({
    id: m.id, conv_id: c.id, user_id: uid, role: m.role === 'ai' ? 'ai' : 'user', text: m.text || '',
    images: (m.images || []).filter(s => typeof s === 'string'), mode: m.mode || 'fast',
    meta: { thinking: m.thinking || '', thinkSec: m.thinkSec || 0, model: m.model || '', search: m.search || null, prompt: m.prompt || '',
      variant: m.variant || 0, dur: m.dur || '', liked: m.liked || 0, stopped: !!m.stopped, time: m.time || Date.now(), usage: m.usage || null,
      thinkBlocks: (m.thinkBlocks && m.thinkBlocks.length) ? m.thinkBlocks : null }
  });
  const convRow = (c, uid) => ({ id: c.id, user_id: uid, title: c.title || '新对话', model: c.model || state.model || 'flash' });
  const cache = () => store.set('convs', state.convs.map(c => Object.assign({}, c, {
    messages: c.messages.map(m => Object.assign({}, m, { images: (m.images || []).filter(s => typeof s === 'string' && s.length < 3000) }))
  })));

  /* 登录后拉取云端数据，替换本机状态 */
  async function load() {
    const uid = SB.uid(); if (!uid) return false;
    const [prof, set, convs, msgs] = await Promise.all([
      SB.rest('profiles', { query: 'select=name,avatar,email,has_pwd&id=eq.' + uid }),
      SB.rest('settings', { query: 'select=data&user_id=eq.' + uid }),
      SB.rest('conversations', { query: 'select=id,title,model,updated_at&order=updated_at.desc&limit=300' }),
      SB.rest('messages', { query: 'select=id,conv_id,role,text,images,mode,meta,created_at&order=created_at.asc&limit=4000' })
    ]);
    if (!convs.ok) return false;
    const p = prof.ok && prof.data && prof.data[0];
    hasProfile = !!p;
    /* 资料行是建号时自动插入的；头像还是空、也没设过密码 = 还没走过注册收尾 */
    needsProfile = !p || (!p.avatar && !p.has_pwd);
    if (p) {
      store.set('meName', p.name || ''); store.set('meAvatar', p.avatar || '');
      if (p.email && !/^gh-\d+@github\.townee\.local$/i.test(p.email)) store.set('meEmail', p.email);
      store.set('hasPwd', !!p.has_pwd);
    }
    const pref = set.ok && set.data && set.data[0] && set.data[0].data;
    if (pref) PREFS.forEach(k => { if (pref[k] != null) store.set(k, pref[k]); });
    const byConv = {};
    (msgs.ok ? msgs.data : []).forEach(r => { (byConv[r.conv_id] = byConv[r.conv_id] || []).push(r); });
    state.convs = convs.data.map(c => {
      const updated = Date.parse(c.updated_at) || Date.now();
      return {
        id: c.id, title: c.title, model: c.model, group: App.groupOf(updated), updated: updated,
        messages: (byConv[c.id] || []).map(r => {
          const mt = r.meta || {};
          return { id: r.id, role: r.role, text: r.text || '', images: r.images || [], mode: r.mode || 'fast', model: mt.model || c.model,
            thinking: mt.thinking || '', thinkSec: mt.thinkSec || 0, search: mt.search || null, prompt: mt.prompt || '', variant: mt.variant || 0,
            dur: mt.dur || '', liked: mt.liked || 0, stopped: !!mt.stopped, time: mt.time || Date.parse(r.created_at) || Date.now(), usage: mt.usage || null,
            thinkBlocks: mt.thinkBlocks || [] };
        })
      };
    });
    sig = {}; state.convs.forEach(c => { sig[c.id] = sigOf(c); });
    cache();
    return true;
  }

  /* 把有变化的对话同步到云端（防抖 0.9 秒，只传改过的对话） */
  function touch() { clearTimeout(timer); timer = setTimeout(sync, 900); }
  async function sync() {
    const uid = SB.uid(); if (!uid) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      const convs = state.convs.filter(c => c.messages && c.messages.length);
      const ids = convs.map(c => c.id);
      const remote = await SB.rest('conversations', { query: 'select=id' });
      if (remote.ok) {
        const gone = remote.data.map(r => r.id).filter(id => ids.indexOf(id) < 0);
        if (gone.length) await SB.rest('conversations', { method: 'DELETE', query: 'id=in.(' + gone.join(',') + ')' });
      }
      for (const c of convs) {
        const s = sigOf(c);
        if (sig[c.id] === s) continue;
        const up = await SB.rest('conversations', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: [convRow(c, uid)] });
        if (!up.ok) continue;
        await SB.rest('messages', { method: 'DELETE', query: 'conv_id=eq.' + c.id });
        /* 按体积分批上传，避免单次请求过大（图片是内嵌的 data URL） */
        let batch = [], size = 0;
        const flush = async () => { if (batch.length) await SB.rest('messages', { method: 'POST', prefer: 'return=minimal', body: batch }); batch = []; size = 0; };
        for (const m of c.messages) {
          const row = rowOf(m, c, uid), len = JSON.stringify(row).length;
          if (size + len > 900000) await flush();
          batch.push(row); size += len;
        }
        await flush();
        sig[c.id] = s;
      }
    } catch (e) { /* 网络抖动：下次再试 */ }
    busy = false;
    if (again) { again = false; touch(); }
  }

  function touchPrefs() { clearTimeout(prefTimer); prefTimer = setTimeout(savePrefs, 1200); }
  async function savePrefs() {
    const uid = SB.uid(); if (!uid) return;
    await SB.rest('settings', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: [{ user_id: uid, data: prefsNow() }] });
  }
  async function saveProfile(patch) {
    const uid = SB.uid(); if (!uid) return false;
    const d = await SB.rest('profiles', { method: 'PATCH', query: 'id=eq.' + uid, prefer: 'return=minimal', body: patch });
    return d.ok;
  }
  /* 退出 / 注销后清掉本机缓存，避免下一个账号看到上一个账号的数据 */
  function wipe() {
    sig = {}; clearTimeout(timer); clearTimeout(prefTimer);
    ['meName', 'meAvatar', 'meEmail', 'hasPwd', 'convs', 'plan'].forEach(k => { try { localStorage.removeItem('townee.' + k); } catch (e) {} });
    try { state.convs = []; state.curId = null; } catch (e) {}
  }
  return { load, sync, touch, touchPrefs, savePrefs, saveProfile, wipe, PREFS, get hasProfile() { return hasProfile; }, get needsProfile() { return needsProfile; } };
})();

/* 图片压缩：长边不超过 max，输出 JPEG data URL（发请求与存云端都更省） */
function shrinkImage(src, max, q) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      try { c.getContext('2d').drawImage(img, 0, 0, w, h); } catch (e) { rej(e); return; }
      res(c.toDataURL('image/jpeg', q || .82));
    };
    img.onerror = () => rej(new Error('图片读取失败'));
    img.src = src;
  });
}
