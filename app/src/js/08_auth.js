
/* ============================================================
   10 启动动画 / 登录 / 账户中心
   演示：账号只存在本机浏览器，密码只存哈希；接入后端后替换 Auth.submit
   ============================================================ */
const Auth = (() => {
  const KEY = 'auth';
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const get = () => { const a = store.get(KEY, null); return (a && typeof a === 'object' && a.status) ? a : { status: 'out' }; };
  const set = a => store.set(KEY, a);
  const status = () => get().status;
  const isIn = () => status() === 'in';
  const isGuest = () => status() === 'guest';
  const validEmail = e => EMAIL_RE.test(String(e || '').trim());
  const norm = e => String(e || '').trim().toLowerCase();
  const hasPwd = () => !!store.get('hasPwd', false);
  const clearLocal = () => {
    Cloud.wipe(); set({ status: 'out' });
    try { state.convs = []; state.curId = null; store.set('convs', []); App.renderSidebar(); App.newChat(true); } catch (e) {}
  };

  /* 启动时恢复登录态：刷新页面不掉登录 */
  /* ---------- GitHub 授权登录 ---------- */
  const ghMeta = () => { const u = SB.user(), m = u && u.user_metadata; return m && m.github_id ? m : null; };
  const isGitHub = () => !!ghMeta();
  const gh = () => { const m = ghMeta() || {}, login = String(m.login || ''); return { login: login, id: String(m.github_id || ''), avatar: String(m.gh_avatar || ''), url: login ? 'https://github.com/' + login : '' }; };
  /* 占位邮箱（服务端签发登录凭证用）不算已绑定邮箱 */
  const mail = () => { const u = SB.user(), em = String((u && u.email) || ''); return /^gh-\d+@github\.townee\.local$/i.test(em) ? '' : em; };
  /* GitHub 新用户收尾：只写昵称和头像，不设密码 */
  async function finishGitHubRegister(name, avatar) {
    const u = SB.user(); if (!u) return { ok: false, err: '登录状态已失效，请重新授权' };
    const nm = String(name || '').trim().slice(0, 16);
    if (!nm) return { ok: false, err: '请填写你的 ID' };
    const d = await SB.updateUser({ data: { name: nm } });
    if (!d.ok) return { ok: false, err: SB.errMsg(d, '保存失败') };
    store.set('meName', nm); store.set('meAvatar', avatar || ''); store.set('hasPwd', false);
    set(Object.assign({}, get(), { name: nm, method: 'github' }));
    await Cloud.saveProfile({ name: nm, avatar: avatar || '', has_pwd: false });
    return { ok: true, name: nm };
  }
  function restore() {
    if (!SB.restore()) return false;
    const u = SB.user();
    set({ status: 'in', email: mail(), at: Date.parse(u.created_at || '') || Date.now(), method: isGitHub() ? 'github' : 'session' });
    if (!store.get('meName', '')) store.set('meName', (u.user_metadata && u.user_metadata.name) || (isGitHub() ? gh().login : '') || String(u.email || '').split('@')[0]);
    return true;
  }
  /* 登录页分流：邮箱是否已注册、是否已设密码（服务端查，客户端不存账号表） */
  async function check(email) {
    const em = norm(email);
    if (!validEmail(em)) return { ok: false, err: '请输入正确的邮箱地址' };
    const d = await SB.fn('check', { email: em }, { noAuth: true });
    if (!d.ok) return { ok: false, err: SB.errMsg(d, '网络异常，请稍后再试') };
    const r = { ok: true, exists: !!(d.data && d.data.exists), hasPwd: !!(d.data && d.data.hasPwd) };
    store.set('hasPwd', r.hasPwd);
    return r;
  }
  /* 发验证码：注册 / 登录走邮箱验证码，找回密码走重置验证码 */
  async function sendCode(email, kind) {
    const em = norm(email);
    const d = kind === 'recover' ? await SB.recover(em) : await SB.signInWithOtp(em, kind === 'reg');
    return d.ok ? { ok: true } : { ok: false, err: SB.errMsg(d, '验证码发送失败，请稍后再试') };
  }
  async function loginPwd(email, pwd) {
    const d = await SB.signInWithPassword(norm(email), pwd);
    if (!d.ok) return { ok: false, err: SB.errMsg(d, '登录失败') };
    set({ status: 'in', email: norm(email), at: Date.parse(d.data.user.created_at || '') || Date.now(), method: 'pwd' });
    store.set('hasPwd', true);
    return { ok: true };
  }
  async function loginCode(email, code, type) {
    const d = await SB.verifyOtp(norm(email), code, type);
    if (!d.ok) return { ok: false, err: SB.errMsg(d, '验证码不正确或已过期') };
    set({ status: 'in', email: norm(email), at: Date.parse(d.data.user.created_at || '') || Date.now(), method: type === 'recovery' ? 'recover' : 'code' });
    return { ok: true };
  }
  /* 注册收尾：写昵称 / 头像 / 密码 */
  async function finishRegister(name, pwd, avatar) {
    const u = SB.user(); if (!u) return { ok: false, err: '登录状态已失效，请重新验证' };
    const nm = String(name || '').trim().slice(0, 16);
    if (!nm) return { ok: false, err: '请填写你的 ID' };
    if (!pwd || pwd.length < 8) return { ok: false, err: '密码至少 8 位' };
    const d = await SB.updateUser({ password: pwd, data: { name: nm } });
    if (!d.ok) return { ok: false, err: SB.errMsg(d, '密码设置失败') };
    store.set('meName', nm); store.set('meAvatar', avatar || ''); store.set('hasPwd', true);
    set(Object.assign({}, get(), { name: nm, method: 'pwd' }));
    await Cloud.saveProfile({ name: nm, avatar: avatar || '', has_pwd: true });
    return { ok: true, name: nm };
  }
  /* 设置新密码（注册收尾 / 找回密码后 / 账户中心） */
  async function setPassword(pwd) {
    if (!pwd || pwd.length < 8) return { ok: false, err: '密码至少 8 位' };
    const d = await SB.updateUser({ password: pwd });
    if (!d.ok) return { ok: false, err: SB.errMsg(d, '密码设置失败') };
    store.set('hasPwd', true);
    set(Object.assign({}, get(), { method: 'pwd' }));
    await Cloud.saveProfile({ has_pwd: true });
    return { ok: true };
  }
  /* 账户中心：改密码（有旧密码时先核对） */
  async function changePwd(oldPwd, newPwd) {
    const u = SB.user(); if (!u) return { ok: false, err: '登录状态已失效' };
    if (!newPwd || newPwd.length < 8) return { ok: false, err: '新密码至少 8 位' };
    if (oldPwd) {
      const v = await SB.signInWithPassword(u.email, oldPwd, false);
      if (!v.ok) return { ok: false, err: '当前密码不正确' };
    }
    return setPassword(newPwd);
  }
  /* 账户中心：换绑邮箱（验证码发到新邮箱） */
  async function sendMailCode(newEmail) {
    const em = norm(newEmail), u = SB.user();
    if (!validEmail(em)) return { ok: false, err: '请输入正确的邮箱地址' };
    if (!u) return { ok: false, err: '登录状态已失效' };
    if (em === norm(mail())) return { ok: false, err: '新邮箱与当前邮箱相同' };
    const d = await SB.updateUser({ email: em });
    if (d.ok) return { ok: true };
    const raw = String((d.data && (d.data.error_description || d.data.msg || d.data.message)) || '');
    if (/already registered|already been registered|email.*already/i.test(raw)) return { ok: false, err: '这个邮箱已经被其他账号使用，换一个试试' };
    return { ok: false, err: SB.errMsg(d, '验证码发送失败') };
  }
  async function changeMail(newEmail, code) {
    const em = norm(newEmail);
    if (!/^\d{6}$/.test(String(code || ''))) return { ok: false, err: '请输入 6 位验证码' };
    const d = await SB.verifyOtp(em, String(code), 'email_change');
    if (!d.ok) return { ok: false, err: SB.errMsg(d, '验证码不正确或已过期') };
    set(Object.assign({}, get(), { email: em }));
    store.set('meEmail', em);
    return { ok: true };
  }
  /* 注销账号：服务端删号（资料 / 对话 / 消息级联清除），本机缓存一并清掉 */
  async function destroy() {
    const d = await SB.fn('account', { action: 'delete' });
    if (!d.ok) return { ok: false, err: SB.errMsg(d, '注销失败，请稍后再试') };
    SB.signOut(); clearLocal();
    return { ok: true };
  }
  function guest() { set({ status: 'guest' }); }
  async function logout() {
    const p = SB.signOut();          /* 先发退出请求，本机立刻清掉 */
    clearLocal();
    await p;
  }
  return { get, set, status, isIn, isGuest, validEmail, hasPwd, restore, check, sendCode, loginPwd, loginCode, finishRegister, finishGitHubRegister, setPassword, changePwd, sendMailCode, changeMail, destroy, guest, logout, isGitHub, gh, mail };
})();

/* 访客模式：可写操作统一拦下并提示登录 */
function guestGuard() {
  if (!Auth.isGuest()) return false;
  UI.toast('请先登录后使用', { icon: 'info' });
  return true;
}

const Splash = (() => {
  const el = id => document.getElementById(id);
  let timers = [], anims = [], pos = null, phase = '', mode = 'out', quick = false, busy = false;
  /* 登录流程状态：页（email / verify / profile）、分支（login / reg）、方式（pwd / code） */
  let aPage = 'email', aFlow = 'login', aMethod = 'pwd', aEmail = '', aCode = '', aCodeKind = 'otp', regAvatar = '', agree = false, codeTimer = 0, otpFocus = false;
  let busyEmail = false, busyVerify = false, busyProfile = false, cloudReady = null;
  let guideIdx = 0, guideTimer = 0, scene = '';
  const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const stopAnims = () => { anims.forEach(a => { try { a.cancel(); } catch (e) {} }); anims = []; pos = null; };
  const anim = a => { anims.push(a); return a; };
  const E_OUT = 'cubic-bezier(.16,1,.3,1)', E_IN = 'cubic-bezier(.4,0,1,1)';
  const VW = () => window.innerWidth, VH = () => window.innerHeight;
  const kidsOf = n => Array.prototype.slice.call(n.children).filter(k => !k.classList.contains('sp-err'));
  const setErr = (id, t) => { const n = el(id); if (!n) return; n.textContent = t || ''; n.classList.toggle('on', !!t); };
  const shake = n => { if (n && n.animate) n.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 360, easing: 'ease-out' }); };
  const focusLater = (id, ms) => later(() => { const n = el(id); if (n && phase === 'login') { try { n.focus({ preventScroll: true }); } catch (e) { try { n.focus(); } catch (e2) {} } } }, ms || 480);
  const clearFw = () => { const h = el('spFw'); if (h) h.innerHTML = ''; };

  /* ---------- 字标姿态：中心相对视口中心的偏移 + 缩放（-50% 只负责居中，不参与缩放） ---------- */
  const pose = (dx, dy, sx, sy) => 'translate(-50%,-50%) translate(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px) scale(' +
    (sx == null ? 1 : sx).toFixed(4) + ',' + (sy == null ? (sx == null ? 1 : sx) : sy).toFixed(4) + ')';
  function curPose(word) {
    const r = word.getBoundingClientRect(), h = word.offsetHeight || 46;
    let o = 1; try { o = parseFloat(getComputedStyle(word).opacity); if (isNaN(o)) o = 1; } catch (e) {}
    return { dx: r.left + r.width / 2 - VW() / 2, dy: r.top + r.height / 2 - VH() / 2, s: r.height / h, o: o };
  }
  /* 把字标从当前姿态平滑移到指定姿态（进入登录页 / 收回时用） */
  function wordTo(to, dur, easing) {
    const word = el('spWord'); if (!word || !word.animate) return null;
    const c = curPose(word);
    if (pos) { try { pos.cancel(); } catch (e) {} }
    pos = anim(word.animate([
      { transform: pose(c.dx, c.dy, c.s, c.s), opacity: c.o },
      { transform: pose(to.dx, to.dy, to.s, to.s), opacity: to.o == null ? 1 : to.o }
    ], { duration: dur || 760, easing: easing || 'cubic-bezier(.2,.92,.24,1)', fill: 'forwards' }));
    return pos;
  }
  const safeTop = () => { const p = el('spSafe'); return p ? (parseFloat(getComputedStyle(p).paddingTop) || 0) : 0; };
  const headDy = () => -(VH() / 2 - (safeTop() + 40));
  function wordHead(dur) { wordTo({ dx: 0, dy: headDy(), s: .6 }, dur || 760); }

  /* ---------- 问候语：逐字入场 ---------- */
  function buildHello() {
    const h = el('spHello'); if (!h) return;
    let i = 0, html = '';
    const put = t => { for (const ch of t) html += '<span style="--i:' + (i++) + '">' + ch + '</span>'; };
    put('你好，欢迎使用');
    html += '<span class="sp-brand" style="--i:' + (i++) + '">TowneeAI</span>';
    put('！');
    h.innerHTML = html;
  }

  /* ---------- 启动动画 ----------
     底色 → 四角星入场、逐渐旋转放大 → 蓄力微震 → 绽放成一片色彩并与主界面的霓虹对接 → 引出字标 → 问候与按钮
     全程只动 transform / opacity（合成器动画），实测锁 60fps */
  function play() {
    const sp = el('splash'), star = el('spStar'), shk = el('spShk'), inn = el('spStarIn'), bloom = el('spBloom'), bg = el('spBg'), word = el('spWord'), app = el('app');
    mode = Auth.isIn() ? 'in' : 'out'; quick = false; busy = false; phase = 'intro';
    const back = !!window.__oauthBack && mode === 'in'; window.__oauthBack = false;
    clearTimers(); stopAnims(); clearInterval(codeTimer); clearTimeout(guideTimer);
    sp.classList.remove('done', 'quick'); sp.style.pointerEvents = ''; sp.scrollTop = 0; sp.scrollLeft = 0;
    app.classList.add('booting', 'sp-on'); app.classList.remove('unfold-wait', 'no-anim', 'guest');
    ['spHello', 'spActions', 'spLoad'].forEach(id => el(id).classList.remove('in'));
    el('spUi').classList.remove('out');
    hideScene(); el('spAuth').classList.remove('open'); resetAuth();
    const hero = el('hero'); if (hero) hero.classList.remove('hide', 'enter');
    const logo = document.querySelector('.hero-logo'); if (logo) { logo.style.opacity = ''; logo.style.animationPlayState = ''; }
    buildHello();
    /* 初始态：底色不透明，星与字标隐形 */
    bg.style.opacity = ''; star.style.opacity = '0';
    word.style.opacity = '0'; word.style.transform = pose(0, 0, .05, .6);
    el('spGlow').classList.remove('on');
    void sp.offsetWidth;
    /* 霓虹先铺满全屏（此时还藏在底色后面），星绽放时露出来 */
    requestAnimationFrame(() => Neon.set(.46, .58, 1.55, { stiff: 30, damp: 12 }));
    /* 星在 37% 高度处展开，字标也落在同一位置；字标落定后先留一口气，再出问候，最后才是按钮 */
    const T_STAR = 4300, T_BLOOM = 3250, T_WORD = 4250, T_HELLO = 5950, T_ACT = 6950, dyW = -VH() * .13;
    /* GitHub 授权跳回：不再从四角星重播一遍（看起来像授权失败、网页重载了），直接亮出字标进入加载，并提示授权成功 */
    if (back) {
      anim(bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 460, easing: 'ease-out', fill: 'forwards' }));
      pos = anim(word.animate([
        { transform: pose(0, 0, .05, .6), opacity: 0, easing: 'cubic-bezier(.2,.9,.3,1)' },
        { transform: pose(0, dyW * .7, 1.03, 1.03), opacity: 1, offset: .6, easing: 'cubic-bezier(.3,0,.3,1)' },
        { transform: pose(0, dyW, 1, 1), opacity: 1 }
      ], { duration: 640, fill: 'forwards' }));
      later(() => {
        el('spHello').classList.add('in'); el('spLoad').classList.add('in');
        runLoad(() => { if (Auth.isGitHub() && Cloud.needsProfile) openGhProfile(); else reveal('in'); }, 'GitHub 授权成功，正在进入…');
      }, 380);
      UI.toast('GitHub 授权成功', { icon: 'check' });
      return;
    }
    /* 四角星：入场 → 逐渐旋转放大 → 蓄力微收 → 绽放成一片色彩（整体比原来小一档） */
    anim(star.animate([
      { transform: 'translate(0px,0px) scale(.17)', opacity: 0, easing: 'cubic-bezier(.2,.9,.3,1)' },
      { transform: 'translate(0px,0px) scale(.84)', opacity: 1, offset: .14, easing: 'cubic-bezier(.45,.05,.45,1)' },
      { transform: 'translate(0px,0px) scale(1.26)', opacity: 1, offset: .62, easing: 'cubic-bezier(.5,0,.75,1)' },
      { transform: 'translate(0px,0px) scale(1.16)', opacity: 1, offset: .76, easing: 'cubic-bezier(.7,0,.9,.35)' },
      { transform: 'translate(0px,0px) scale(7.6)', opacity: 0 }
    ], { duration: T_STAR, fill: 'forwards' }));
    /* 自转：入场快转 → 逐渐慢转 → 蓄力 → 绽放时加速 */
    anim(inn.animate([
      { transform: 'rotate(-200deg)', easing: 'cubic-bezier(.2,.85,.3,1)' },
      { transform: 'rotate(0deg)', offset: .14, easing: 'cubic-bezier(.4,0,.6,1)' },
      { transform: 'rotate(170deg)', offset: .62, easing: 'cubic-bezier(.5,0,.75,1)' },
      { transform: 'rotate(205deg)', offset: .76, easing: 'cubic-bezier(.7,0,.9,.35)' },
      { transform: 'rotate(540deg)' }
    ], { duration: T_STAR, fill: 'forwards' }));
    /* 蓄力时的微震 */
    const sh = [{ transform: 'translate(0px,0px)' }];
    for (let i = 1; i <= 22; i++) {
      const k = i / 22, amp = Math.sin(k * Math.PI) * 2.2;
      sh.push({ transform: 'translate(' + (Math.sin(i * 2.3) * amp).toFixed(2) + 'px,' + (Math.cos(i * 1.9) * amp * .7).toFixed(2) + 'px)' });
    }
    sh.push({ transform: 'translate(0px,0px)' });
    anim(shk.animate(sh, { duration: 900, delay: 2350, easing: 'linear', fill: 'both' }));
    el('spGlow').classList.add('on');
    /* 绽放：星的色彩从中心铺满全屏，底色同时淡出，交给主界面的霓虹 */
    later(() => {
      el('spGlow').classList.remove('on');
      anim(bloom.animate([
        { transform: 'scale(.06)', opacity: 0, easing: 'cubic-bezier(.3,.1,.3,1)' },
        { transform: 'scale(.6)', opacity: .95, offset: .2, easing: 'cubic-bezier(.25,.6,.3,1)' },
        { transform: 'scale(30)', opacity: .92, offset: .68, easing: 'ease-out' },
        { transform: 'scale(34)', opacity: 0 }
      ], { duration: 1250, fill: 'both' }));
      anim(bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 760, delay: 90, easing: 'ease-out', fill: 'forwards' }));
    }, T_BLOOM);
    /* 引出字标：从星的位置横向展开 */
    later(() => {
      pos = anim(word.animate([
        { transform: pose(0, 0, .05, .6), opacity: 0, easing: 'cubic-bezier(.2,.9,.3,1)' },
        { transform: pose(0, dyW * .7, 1.03, 1.03), opacity: 1, offset: .6, easing: 'cubic-bezier(.3,0,.3,1)' },
        { transform: pose(0, dyW, 1, 1), opacity: 1 }
      ], { duration: 900, fill: 'forwards' }));
    }, T_WORD);
    /* 问候 → 按钮 / 进度条 */
    later(() => el('spHello').classList.add('in'), T_HELLO);
    if (mode === 'in') later(() => { el('spLoad').classList.add('in'); runLoad(() => { if (Auth.isGitHub() && Cloud.needsProfile) openGhProfile(); else reveal('in'); }); }, T_HELLO);
    else later(() => el('spActions').classList.add('in'), T_ACT);
  }

  /* ---------- 已登录用户：进度条（云端同步 / 获取新版本 / 初始化） ---------- */
  function runLoad(done, firstText) {
    const fill = el('spBarFill'), txt = el('spLoadTxt'), pct = el('spLoadPct');
    const ST = [[0, .22, firstText || '正在连接云端…'], [.22, .56, '同步对话记录…'], [.56, .82, '正在获取新版本…'], [.82, 1, '初始化应用…']];
    const T = 1700, t0 = performance.now();
    const p = Cloud.load().catch(() => false);     /* 进度条跑的同时拉云端数据，跑完再放行 */
    let lastPct = -1, lastSt = -1;
    (function step(now) {
      if (phase !== 'intro') return;
      const k = Math.min(1, (now - t0) / T);
      let p2 = 1, st = ST.length - 1;
      for (let i = 0; i < ST.length; i++) {
        if (k < ST[i][1]) { const u = (k - ST[i][0]) / (ST[i][1] - ST[i][0]); p2 = ST[i][0] + (ST[i][1] - ST[i][0]) * (1 - Math.pow(1 - u, 2.4)); st = i; break; }
      }
      if (st !== lastSt) { lastSt = st; txt.textContent = ST[st][2]; }
      fill.style.transform = 'scaleX(' + p2.toFixed(4) + ')';
      const pc = Math.round(p2 * 100); if (pc !== lastPct) { lastPct = pc; pct.textContent = pc + '%'; }
      if (k < 1) requestAnimationFrame(step); else Promise.resolve(p).then(() => { applyCloud(); later(done, 260); });
    })(t0);
  }

  /* ============================================================
     登录 / 注册：每一步一页（邮箱 → 验证 → 资料），整屏铺开
     页面切换 = 旧页向左淡出 + 新页自右滑入，子项依次升起；全程只动 transform / opacity
     ============================================================ */
  function resetAuth() {
    aPage = 'email'; aFlow = 'login'; aMethod = 'pwd'; aCode = ''; aCodeKind = 'otp'; regAvatar = '';
    busyEmail = busyVerify = busyProfile = false; cloudReady = null;
    ['spErrEmail', 'spErrVerify', 'spErrProfile'].forEach(id => setErr(id, ''));
    el('spPwd').value = ''; el('spCode').value = ''; el('spName').value = ''; paintOtp('');
    el('spPwdSet').value = ''; el('spPwdSet').type = 'password'; el('spPwdSetRow').classList.remove('filled'); el('spPwdSetEye').innerHTML = icon('eye');
    el('spAvIn').innerHTML = icon('user');
    ['spEmailBox', 'spPwdRow', 'spNameBox'].forEach(id => el(id).classList.remove('filled'));
    setProfileMode('reg');
    setDots(0, 2);
    const bk = el('spAuthBack'), dt = el('spAuthDots'); if (bk) bk.style.display = ''; if (dt) dt.style.display = '';
    const st = el('spAuthStage');
    $$('.sp-page', st).forEach(p => { const on = p.dataset.page === 'email'; p.classList.toggle('on', on); if (on) p.removeAttribute('inert'); else p.setAttribute('inert', ''); });
    $$('.sp-page-in', st).forEach(n => { n.style.transform = ''; });
  }
  /* 资料页两种模式：注册（头像 + ID + 设密码）/ 找回密码后只设新密码 */
  function setProfileMode(mode) {
    const pg = el('spAuthStage').querySelector('[data-page="profile"]');
    if (!pg) return;
    const reset = mode === 'reset', gh = mode === 'gh', h = pg.querySelector('.sp-h'), p = pg.querySelector('.sp-p');
    if (h) h.textContent = gh ? '完善你的资料' : reset ? '设置新密码' : '给自己起个名字';
    if (p) p.textContent = gh ? 'GitHub 授权登录不用设密码，头像和 ID 已经帮你填好了' : reset ? '设好之后，下次就能直接用密码登录' : '再设一个登录密码，下次就不用收验证码了';
    el('spAv').style.display = reset ? 'none' : '';
    el('spNameBox').style.display = reset ? 'none' : '';
    el('spPwdSetRow').style.display = gh ? 'none' : '';
    const lbl = el('spPwdSetRow').querySelector('.sp-in-l'); if (lbl) lbl.textContent = reset ? '新密码（至少 8 位）' : '设置登录密码';
    const t = el('spGoProfile').querySelector('span'); if (t) t.textContent = gh || reset ? '完成' : '完成注册';
  }
  function setDots(idx, n) { const d = el('spAuthDots'); if (!d) return; d.dataset.n = n; $$('i', d).forEach((x, i) => x.classList.toggle('on', i === idx)); }
  function showPage(name, dir, base) {
    const stage = el('spAuthStage'), n = stage.querySelector('[data-page="' + name + '"]'), old = stage.querySelector('.sp-page.on');
    if (!n || n === old) return;
    aPage = name;
    if (old) {
      old.classList.remove('on'); old.setAttribute('inert', '');
      const a = old.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(' + (-44 * dir) + 'px) scale(.96)', opacity: 0 }], { duration: 260, easing: E_IN, fill: 'forwards' });
      a.onfinish = () => { try { a.cancel(); } catch (e) {} };
    }
    n.classList.add('on'); n.removeAttribute('inert');
    const pin = n.querySelector('.sp-page-in'); if (pin) pin.style.transform = '';
    if (dir) n.animate([{ transform: 'translateX(' + (56 * dir) + 'px) scale(.97)' }, { transform: 'none' }], { duration: 640, delay: 90, easing: E_OUT, fill: 'backwards' });
    kidsOf(pin || n).forEach((k, i) => k.animate([{ transform: 'translateY(22px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 600, delay: (base || 120) + i * 48, easing: E_OUT, fill: 'backwards' }));
    haptic(6);
  }
  function openAuth() {
    phase = 'login';
    el('spUi').classList.add('out');
    const au = el('spAuth'); au.classList.add('open'); au.setAttribute('aria-hidden', 'false');
    resetAuth();
    const first = el('spAuthStage').querySelector('[data-page="email"]');
    first.classList.remove('on');                       /* 让第一页也走一遍入场 */
    showPage('email', 0, 430);                        /* 等 logo 先走一段，表单再升起 */
    /* 霓虹缓缓收掉一点亮度，和薄纱一起「散开」，而不是被整块底色盖住 */
    Neon.set(.46, .58, 1.02, { stiff: 16, damp: 11 });
    if (quick) { const w = el('spWord'); w.style.opacity = '1'; w.style.transform = pose(0, headDy(), .6, .6); }
    else wordHead(880);
    if (!matchMedia('(pointer: coarse)').matches) focusLater('spEmail', 620);
  }
  /* GitHub 新用户：授权回来后只补头像和 ID（不用设密码），补完走注册成功的欢迎流程 */
  function openGhProfile() {
    phase = 'login'; quick = true;
    const g = Auth.gh();
    el('spUi').classList.add('out');
    const au = el('spAuth'); au.classList.add('open'); au.setAttribute('aria-hidden', 'false');
    resetAuth();
    aFlow = 'gh';
    el('spName').value = g.login || ''; el('spNameBox').classList.add('filled');
    regAvatar = g.avatar || ''; el('spAvIn').setAttribute('data-fb', icon('user'));
    el('spAvIn').innerHTML = regAvatar ? '<img src="' + SB.av(regAvatar) + '" alt="" data-av>' : icon('user');
    setProfileMode('gh');
    const bk = el('spAuthBack'), dt = el('spAuthDots'); if (bk) bk.style.display = 'none'; if (dt) dt.style.display = 'none';
    const pg = el('spAuthStage').querySelector('[data-page="profile"]');
    pg.classList.remove('on');                         /* 让这一页也走一遍入场 */
    showPage('profile', 0, 430);
    wordHead(880);                                   /* 字标上升到顶部（入场动画还占着 transform，直接写样式不生效） */
    Neon.set(.46, .58, 1.02, { stiff: 16, damp: 11 });
    if (!matchMedia('(pointer: coarse)').matches) focusLater('spName', 620);
  }
  function closeAuth() {
    const au = el('spAuth'); au.classList.remove('open'); au.setAttribute('aria-hidden', 'true');
    hideScene(); clearInterval(codeTimer); clearTimeout(guideTimer);
    if (!quick) { el('spUi').classList.remove('out'); phase = 'intro'; wordTo({ dx: 0, dy: -VH() * .13, s: 1 }, 700); Neon.set(.46, .58, 1.55, { stiff: 30, damp: 12 }); }
  }
  function back() {
    haptic(6);
    if (scene) return;
    if (aFlow === 'gh') return;                 /* GitHub 资料页只有一步，没有上一页 */
    if (aPage === 'profile') { setDots(1, 3); showPage('verify', -1); focusLater(aMethod === 'pwd' ? 'spPwd' : 'spCode', 480); return; }
    if (aPage === 'verify') { setDots(0, aFlow === 'reg' ? 3 : 2); showPage('email', -1); focusLater('spEmail', 480); return; }
    if (quick) reveal('guest'); else closeAuth();
  }
  function setAgree(v) {
    agree = !!v;
    const c = el('spCk'), row = el('spAgree');
    c.classList.toggle('on', agree); c.setAttribute('aria-checked', String(agree)); row.classList.toggle('on', agree);
    if (agree) setErr('spErrEmail', '');
    haptic(6);
  }
  function toggleEye() { const i = el('spPwd'); i.type = i.type === 'password' ? 'text' : 'password'; el('spEye').innerHTML = icon(i.type === 'password' ? 'eye' : 'eyeOff'); haptic(6); }

  /* ---------- 第 1 页 → 第 2 页：邮箱确认后分流（已注册走登录，没注册走注册） ---------- */
  async function goEmail() {
    if (phase !== 'login' || busyEmail) return;
    const em = (el('spEmail').value || '').trim();
    if (!Auth.validEmail(em)) { setErr('spErrEmail', '请输入正确的邮箱地址'); shake(el('spEmailBox')); return; }
    if (!agree) { setErr('spErrEmail', '请先阅读并同意用户协议和隐私政策'); shake(el('spAgree')); return; }
    aEmail = em.toLowerCase();
    const btn = el('spGoEmail'), old = btn.innerHTML;
    busyEmail = true; btn.disabled = true; btn.innerHTML = '<span class="sp-dot"></span>'; setErr('spErrEmail', '');
    const r = await Auth.check(aEmail);
    busyEmail = false;
    if (phase !== 'login') return;
    btn.disabled = false; btn.innerHTML = old;
    if (!r.ok) { setErr('spErrEmail', r.err); shake(el('spEmailBox')); haptic(20); return; }
    const has = r.exists;
    aFlow = has ? 'login' : 'reg';
    aMethod = has && r.hasPwd ? 'pwd' : 'code';
    el('spPwd').value = ''; el('spCode').value = ''; el('spPwdRow').classList.remove('filled'); paintOtp('');
    setVerify(false);
    setDots(1, aFlow === 'reg' ? 3 : 2);
    showPage('verify', 1);
    flyChip();
    if (aMethod === 'code') sendCode();
    focusLater(aMethod === 'pwd' ? 'spPwd' : 'spCode', 580);
    haptic(8);
  }
  /* 邮箱从输入框飞到副标题的胶囊里（FLIP：先量终态位置，再用 transform 反向补回去） */
  function flyChip() {
    const chip = el('spChip'), box = el('spEmailBox');
    chip.textContent = aEmail;
    const r0 = box.getBoundingClientRect(), r1 = chip.getBoundingClientRect();
    const dx = (r0.left + 16) - r1.left, dy = (r0.top + 17) - r1.top;
    chip.animate([{ transform: 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(.86)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 660, delay: 100, easing: E_OUT, fill: 'backwards' });
  }
  function setVerify(swap) {
    const reg = aFlow === 'reg';
    el('spVWrap').dataset.v = aMethod;
    el('spVTitle').textContent = reg ? '验证你的邮箱' : (aMethod === 'pwd' ? '欢迎回来' : '输入验证码');
    el('spVPre').textContent = (reg || aMethod === 'code') ? '验证码已发送到 ' : '登录 ';
    el('spGoVerifyTxt').textContent = reg ? '下一步' : '登录';
    const alt = el('spVAlt');
    if (reg) { alt.dataset.act = 'resend'; alt.textContent = '重新发送验证码'; }
    else if (aMethod === 'pwd') { alt.dataset.act = 'code'; alt.textContent = '忘记密码？改用验证码登录'; }
    else if (Auth.hasPwd()) { alt.dataset.act = 'pwd'; alt.textContent = '已有密码？改用密码登录'; }
    else { alt.dataset.act = 'resend'; alt.textContent = '重新发送验证码'; }
    alt.disabled = false;
    setErr('spErrVerify', '');
    if (swap) [el('spVTitle'), el('spVPre').parentNode, el('spGoVerify'), alt].forEach(n => n.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: E_OUT }));
  }
  function altAct() {
    const b = el('spVAlt'), act = b.dataset.act; haptic(6);
    if (act === 'resend') { sendCode(); return; }
    aMethod = act;
    el('spPwd').value = ''; el('spCode').value = ''; el('spPwdRow').classList.remove('filled'); paintOtp('');
    setVerify(true);
    if (aMethod === 'code') sendCode();
    focusLater(aMethod === 'pwd' ? 'spPwd' : 'spCode', 380);
  }
  async function sendCode() {
    const b = el('spVAlt'); let n = 60;
    clearInterval(codeTimer);
    const paint = () => { if (b.dataset.act === 'resend') { b.disabled = true; b.textContent = n + ' 秒后可重发'; } };
    paint();
    codeTimer = setInterval(() => { n--; if (n <= 0) { clearInterval(codeTimer); if (b.dataset.act === 'resend') { b.disabled = false; b.textContent = '重新发送验证码'; } } else paint(); }, 1000);
    /* 注册 / 无密码账号走邮箱验证码；有密码的账号点「忘记密码」走重置验证码 */
    const kind = aFlow === 'reg' ? 'reg' : (Auth.hasPwd() ? 'recover' : 'otp');
    aCodeKind = kind;
    const r = await Auth.sendCode(aEmail, kind);
    if (phase !== 'login') return;
    if (!r.ok) { setErr('spErrVerify', r.err); UI.toast(r.err, { icon: 'x' }); return; }
    UI.toast(kind === 'recover' ? '重置密码验证码已发送' : '验证码已发送，15 分钟内有效', { icon: 'mail' });
  }
  /* 验证码：一只透明输入框盖在 6 个格子上，输满自动提交 */
  function paintOtp(v) {
    const bs = $$('#spOtp .sp-otp-b i');
    bs.forEach((b, i) => {
      const ch = v[i] || '';
      if (b.textContent !== ch) { b.textContent = ch; if (ch) b.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,.92,.24,1)' }); }
      b.classList.toggle('cur', otpFocus && i === Math.min(v.length, 5));
    });
  }
  function onOtp() {
    const i = el('spCode'), v = i.value.replace(/\D/g, '').slice(0, 6);
    if (v !== i.value) i.value = v;
    paintOtp(v); setErr('spErrVerify', '');
    if (v.length === 6) later(goVerify, 280);
  }
  async function goVerify() {
    if (phase !== 'login' || aPage !== 'verify' || busyVerify) return;
    const btn = el('spGoVerify'), old = btn.innerHTML, secret = aMethod === 'pwd' ? el('spPwd').value : el('spCode').value;
    if (aMethod === 'pwd' && !secret) { setErr('spErrVerify', '请输入密码'); shake(el('spPwdRow')); return; }
    if (aMethod === 'code' && !/^\d{6}$/.test(secret)) { setErr('spErrVerify', '请输入 6 位验证码'); shake(el('spOtp')); return; }
    btn.disabled = true; btn.innerHTML = '<span class="sp-dot"></span>'; setErr('spErrVerify', '');
    busyVerify = true;
    const r = aMethod === 'pwd' ? await Auth.loginPwd(aEmail, secret) : await Auth.loginCode(aEmail, secret, aCodeKind === 'recover' ? 'recovery' : 'email');
    busyVerify = false;
    if (phase !== 'login') return;
    btn.disabled = false; btn.innerHTML = old;
    if (!r.ok) { setErr('spErrVerify', r.err); shake(el('spAuthStage').querySelector('.sp-page.on')); haptic(20); return; }
    if (aFlow === 'reg') { aCode = secret; setDots(2, 3); showPage('profile', 1); focusLater('spName', 580); return; }
    /* 用重置验证码进来的：验证通过后直接设新密码 */
    if (aMethod === 'code' && aCodeKind === 'recover') { aFlow = 'reset'; setDots(2, 3); setProfileMode('reset'); showPage('profile', 1); focusLater('spPwdSet', 580); return; }
    haptic(12); welcomeBack();
  }
  async function goProfile() {
    if (phase !== 'login' || aPage !== 'profile' || busyProfile) return;
    const nm = (el('spName').value || '').trim(), pw = el('spPwdSet').value, reset = aFlow === 'reset', gh = aFlow === 'gh';
    if (!reset && !nm) { setErr('spErrProfile', '请填写你的 ID'); shake(el('spNameBox')); return; }
    if (!gh && !pw) { setErr('spErrProfile', reset ? '请输入新密码' : '请设置登录密码'); shake(el('spPwdSetRow')); return; }
    if (!gh && pw.length < 8) { setErr('spErrProfile', '密码至少 8 位'); shake(el('spPwdSetRow')); return; }
    const btn = el('spGoProfile'), old = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = '<span class="sp-dot"></span>'; setErr('spErrProfile', '');
    busyProfile = true;
    const r = gh ? await Auth.finishGitHubRegister(nm, regAvatar) : reset ? await Auth.setPassword(pw) : await Auth.finishRegister(nm, pw, regAvatar);
    busyProfile = false;
    if (phase !== 'login') return;
    btn.disabled = false; btn.innerHTML = old;
    if (!r.ok) { setErr('spErrProfile', r.err); shake(el('spAuthStage').querySelector('.sp-page.on')); haptic(20); return; }
    haptic(14);
    if (reset) { UI.toast('密码已更新', { icon: 'check' }); welcomeBack(); return; }
    regSuccess();
  }
  /* 注册头像：裁成 256 方图先存在内存里，注册成功才写进本机 */
  function pickRegAvatar(file) {
    if (!file || !/^image\//.test(file.type)) { UI.toast('请选择图片文件', { icon: 'x' }); return; }
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
        const m = Math.min(img.width, img.height);
        try { c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S); } catch (e) { UI.toast('这张图片无法处理', { icon: 'x' }); return; }
        regAvatar = c.toDataURL('image/jpeg', .86);
        const box = el('spAvIn'); if (box) box.innerHTML = '<img src="' + regAvatar + '" alt="">';
      };
      img.onerror = () => UI.toast('图片读取失败', { icon: 'x' });
      img.src = fr.result;
    };
    fr.onerror = () => UI.toast('图片读取失败', { icon: 'x' });
    fr.readAsDataURL(file);
  }

  /* ============================================================
     整屏场景：注册成功 → 欢迎使用 → 功能指引 ／ 登录成功 → 欢迎回来
     ============================================================ */
  let sceneOut = null;
  function showScene(name) {
    const sc = el('spScene');
    if (sceneOut) { try { sceneOut.cancel(); } catch (e) {} sceneOut = null; }
    sc.classList.add('on'); sc.setAttribute('aria-hidden', 'false');
    el('spAuth').classList.add('scene');
    const prev = sc.querySelector('.sc.on');
    $$('.sc', sc).forEach(n => {
      if (n.dataset.scene === name) {
        n.classList.add('on'); n.removeAttribute('inert');
        n.animate([{ opacity: 0, transform: 'translateY(26px) scale(.98)' }, { opacity: 1, transform: 'none' }],
          { duration: 620, delay: prev ? 150 : 0, easing: E_OUT, fill: 'backwards' });
      } else if (n === prev) {
        /* 旧场景先往上淡出，和新场景交叉过渡，不做顺切 */
        n.setAttribute('inert', '');
        const a = n.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-22px) scale(.97)' }], { duration: 420, easing: E_IN, fill: 'forwards' });
        sceneOut = a;
        a.onfinish = () => { try { a.cancel(); } catch (e) {} if (sceneOut === a) sceneOut = null; n.classList.remove('on'); };
      } else { n.classList.remove('on'); n.setAttribute('inert', ''); }
    });
    scene = name; phase = name === 'ok' ? 'ok' : name === 'guide' ? 'guide' : 'back';
  }
  function hideScene() {
    const sc = el('spScene'); if (!sc) return;
    if (sceneOut) { try { sceneOut.cancel(); } catch (e) {} sceneOut = null; }
    sc.classList.remove('on'); sc.setAttribute('aria-hidden', 'true');
    $$('.sc', sc).forEach(n => { n.classList.remove('on'); n.setAttribute('inert', ''); });
    const au = el('spAuth'); if (au) au.classList.remove('scene');
    const ok = el('scOk'); if (ok) ok.classList.remove('play');
    clearFw(); clearTimeout(guideTimer); scene = '';
  }
  const riseText = (n, delay) => {
    const kids = n.children.length ? Array.prototype.slice.call(n.children) : [n];
    kids.forEach((k, i) => k.animate([{ transform: 'translateY(20px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 640, delay: (delay || 0) + i * 42, easing: E_OUT, fill: 'backwards' }));
  };
  function swapTitle(t, html) {
    const olds = Array.prototype.slice.call(t.children);
    olds.forEach((k, i) => k.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-16px)', opacity: 0 }], { duration: 260, delay: i * 26, easing: E_IN, fill: 'forwards' }));
    setTimeout(() => { t.innerHTML = html; riseText(t, 80); }, 300 + olds.length * 26);
  }
  function swapSub(s, text) {
    const a = s.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-10px)', opacity: 0 }], { duration: 240, easing: E_IN, fill: 'forwards' });
    a.onfinish = () => { try { a.cancel(); } catch (e) {} s.textContent = text; s.animate([{ transform: 'translateY(12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 540, easing: E_OUT }); };
  }
  function pageOut() {
    const pg = el('spAuthStage').querySelector('.sp-page.on');
    if (pg) { pg.classList.remove('on'); pg.setAttribute('inert', ''); pg.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-30px) scale(.96)', opacity: 0 }], { duration: 380, easing: E_IN, fill: 'forwards' }); }
  }
  /* 水彩烟花：柔边色团 + 小水珠，一朵一朵地放，每朵只动 transform / opacity */
  function firework() {
    const host = el('spFw'); if (!host) return;
    const COL = ['#38C1E2', '#703FA8', '#D0438D', '#E6A249', '#8EDDF0', '#B79BE8', '#EE9CC8'];
    const put = (html, at) => later(() => { host.insertAdjacentHTML('beforeend', html); }, at);
    const WASH = [[50, 44, 190, '#38C1E2', '#703FA8', 0, 1600], [28, 33, 168, '#D0438D', '#E6A249', 120, 1520],
                  [72, 35, 172, '#703FA8', '#38C1E2', 230, 1540], [26, 63, 160, '#E6A249', '#D0438D', 330, 1480],
                  [75, 64, 166, '#38C1E2', '#D0438D', 420, 1500]];
    WASH.forEach(W => put('<b class="wc" style="--x:' + W[0] + '%;--y:' + W[1] + '%;--s:' + W[2] + ';--c1:' + W[3] + ';--c2:' + W[4] + ';--t:0ms;--d:' + W[6] + 'ms"></b>', W[5]));
    const BURSTS = [[50, 42, 0, 12, 152], [29, 35, 150, 6, 120], [72, 39, 280, 6, 120]];
    BURSTS.forEach(B => {
      let html = '<b style="--x:' + B[0] + '%;--y:' + B[1] + '%;--t:0ms">';
      for (let i = 0; i < B[3]; i++) {
        const a = (i / B[3]) * 6.2832 + (Math.random() - .5) * .6, v = B[4] * (.5 + Math.random() * .7);
        html += '<i style="--dx:' + (Math.cos(a) * v).toFixed(1) + 'px;--dy:' + (Math.sin(a) * v).toFixed(1) + 'px;--d:' + (900 + (Math.random() * 420 | 0)) + 'ms;--t:' + (Math.random() * 70 | 0) + 'ms;--c:' + COL[(Math.random() * COL.length) | 0] + '"></i>';
      }
      put(html + '</b>', B[2]);
    });
    later(() => { host.innerHTML = ''; }, 3000);
  }
  /* 注册成功：页面退场 → 头像 + 霓虹环 + 对勾徽章 → 「注册成功」→ 换成「欢迎使用 TowneeAI」+ 水彩烟花 → 功能指引 */
  function regSuccess() {
    const nm = (store.get('meName', '') || '').trim();
    cloudReady = Cloud.load().catch(() => false);
    clearTimers(); clearInterval(codeTimer);
    pageOut();
    const av = el('scAv'); av.innerHTML = regAvatar ? '<img src="' + regAvatar + '" alt="">' : esc(nm.charAt(0) || 'T');
    const t = el('scT'), s = el('scS'), ok = el('scOk');
    t.innerHTML = '注册成功'.split('').map(c => '<span>' + c + '</span>').join('');
    s.textContent = '账号已经准备好了';
    ok.classList.remove('play');
    showScene('ok');
    requestAnimationFrame(() => requestAnimationFrame(() => ok.classList.add('play')));
    riseText(t, 280); riseText(s, 460);
    later(() => {
      let html = '';
      for (const ch of '欢迎使用') html += '<span>' + ch + '</span>';
      html += '<span class="sp-brand">TowneeAI</span>';
      swapTitle(t, html);
      swapSub(s, nm ? '很高兴见到你，' + nm : '很高兴见到你');
      firework();
    }, 1800);
    later(() => { clearFw(); showGuide(); }, 5000);
  }
  /* 功能指引：三张卡，可滑动、可点下一步、5 秒自动推进，可跳过 */
  function showGuide() { guideIdx = 0; showScene('guide'); paintGuide(); }
  function paintGuide() {
    const tr = el('gdTrack'); if (!tr) return;
    tr.style.transition = ''; tr.style.transform = 'translateX(' + (-guideIdx * 100) + '%)';
    $$('.gd-card', tr).forEach((c, i) => c.classList.toggle('on', i === guideIdx));
    $$('#gdBars i').forEach((b, i) => { b.classList.remove('cur'); b.classList.toggle('done', i < guideIdx); if (i === guideIdx) { void b.offsetWidth; b.classList.add('cur'); } });
    el('gdNextTxt').textContent = guideIdx === 2 ? '开始使用' : '下一步';
    clearTimeout(guideTimer);
    if (guideIdx === 2) countYen();
    else guideTimer = setTimeout(() => { if (scene === 'guide' && guideIdx < 2) { guideIdx++; paintGuide(); } }, 5200);
  }
  function countYen() {
    const b = el('csYen'); if (!b) return;
    const t0 = performance.now(), T = 1100;
    (function step(now) {
      if (scene !== 'guide' || guideIdx !== 2) return;
      const k = Math.min(1, (now - t0) / T);
      b.textContent = '¥' + (.012 * (1 - Math.pow(1 - k, 3))).toFixed(3);
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  function bindGuide() {
    const tr = el('gdTrack'); if (!tr) return;
    let g = null;
    tr.addEventListener('pointerdown', e => { g = { x: e.clientX, y: e.clientY, on: false, t: performance.now() }; clearTimeout(guideTimer); });
    tr.addEventListener('pointermove', e => {
      if (!g) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.on) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dy) > Math.abs(dx)) { g = null; return; }
        g.on = true; tr.style.transition = 'none';
        try { tr.setPointerCapture(e.pointerId); } catch (err) {}
      }
      const w = tr.offsetWidth || 1;
      let p = -guideIdx * 100 + dx / w * 100;
      if ((guideIdx === 0 && dx > 0) || (guideIdx === 2 && dx < 0)) p = -guideIdx * 100 + dx / w * 28;   /* 首尾加阻尼 */
      tr.style.transform = 'translateX(' + p.toFixed(2) + '%)';
    });
    const end = e => {
      if (!g) return; const gg = g; g = null;
      if (!gg.on) { paintGuide(); return; }
      const dx = (e.clientX || gg.x) - gg.x, w = tr.offsetWidth || 1, fast = performance.now() - gg.t < 260;
      let i = guideIdx;
      if (dx < -w * .16 || (fast && dx < -24)) i++; else if (dx > w * .16 || (fast && dx > 24)) i--;
      guideIdx = Math.max(0, Math.min(2, i)); haptic(6); paintGuide();
    };
    tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
  }
  function finishAuth() { clearTimeout(guideTimer); store.set('onboarded', true); Promise.resolve(cloudReady).then(() => { applyCloud(); reveal('in'); }); }
  /* 登录成功：欢迎回来 + 三步加载清单（连接云端 / 同步对话 / 初始化），跑完再把字标交给主界面 */
  function welcomeBack() {
    const nm = (store.get('meName', '') || '').trim();
    /* 头像：本地缓存 → GitHub 授权头像 → 云端资料到了再补画一次；都拿不到才退回昵称首字 */
    const paintAv = () => {
      const n2 = (store.get('meName', '') || '').trim();
      const av = store.get('meAvatar', '') || (Auth.isGitHub() ? Auth.gh().avatar : '');
      const box = el('bkAv'); box.setAttribute('data-fb', esc(n2.charAt(0) || 'T'));
      box.innerHTML = av ? '<img src="' + SB.av(av) + '" alt="" data-av>' : esc(n2.charAt(0) || 'T');
    };
    cloudReady = Cloud.load().catch(() => false).then(r => {
      if (scene === 'back') { paintAv(); const b = el('bkT').querySelector('.sp-brand'); if (b) b.textContent = (store.get('meName', '') || '').trim() || '朋友'; }
      return r;
    });
    paintAv();
    el('bkT').innerHTML = '<span>欢迎回来，</span><span class="sp-brand">' + esc(nm || '朋友') + '</span>';
    const steps = $$('#bkSteps .bk-step'), fill = el('bkFill');
    steps.forEach(s => { s.classList.remove('on', 'done'); });
    fill.style.transform = 'scaleX(0)';
    pageOut();
    showScene('back');
    riseText(el('bkT'), 220);
    const T = 2400, t0 = performance.now();
    let last = -1;
    (function step(now) {
      if (scene !== 'back') return;
      const k = Math.min(1, (now - t0) / T);
      fill.style.transform = 'scaleX(' + k.toFixed(4) + ')';
      const i = k < .36 ? 0 : k < .72 ? 1 : 2;
      if (i !== last) { last = i; steps.forEach((s, j) => { s.classList.toggle('done', j < i); s.classList.toggle('on', j === i); }); }
      if (k < 1) requestAnimationFrame(step);
      else { steps.forEach(s => { s.classList.remove('on'); s.classList.add('done'); }); Promise.resolve(cloudReady).then(() => { applyCloud(); later(() => reveal('in'), 460); }); }
    })(t0);
  }

  /* ---------- 状态落到界面上（访客条 / 输入框 / 侧栏用户） ---------- */
  function applyAuthUI() {
    const app = el('app'), guest = Auth.isGuest();
    app.classList.toggle('guest', guest);
    const bar = el('guestBar'); if (bar) bar.hidden = !guest;
    const input = el('input');
    if (input) { input.readOnly = guest; input.placeholder = guest ? '登录后开始对话' : '问问 Townee'; }
    syncMeUser();
  }

  /* ---------- 收尾：字标滑到主界面的 logo 位对接，再以 logo 为中心向两边展开整个 UI ---------- */
  function reveal(kind) {
    if (busy) return;
    busy = true; phase = 'fly';
    clearTimers(); clearInterval(codeTimer); clearTimeout(guideTimer);
    /* 收尾期间关掉毛玻璃（手机掉帧主因），展开结束后再打开 */
    const root = document.documentElement; root.classList.add('app-revealing');
    later(() => root.classList.remove('app-revealing'), 2200);
    const sp = el('splash'), word = el('spWord'), app = el('app'), hero = el('hero'), logo = document.querySelector('.hero-logo');
    sp.style.pointerEvents = 'none';
    el('spUi').classList.add('out');
    el('spAuth').classList.remove('open'); hideScene();
    el('spGlow').classList.remove('on');
    if (kind === 'guest') Auth.guest();
    applyAuthUI();
    /* 主界面先按最终布局就位（桌面端侧栏停靠），控件隐形；霓虹同时从满屏回落 */
    if (hero) hero.classList.remove('hide', 'enter');
    app.classList.add('no-anim', 'unfold-wait');
    app.classList.remove('booting');
    if (logo) { logo.style.opacity = '0'; logo.style.animationPlayState = 'paused'; }
    void app.offsetWidth;
    requestAnimationFrame(() => app.classList.remove('no-anim'));
    const to = logo ? logo.getBoundingClientRect() : null;
    /* 字标飞行期间保持满屏霓虹（和入场时同一个状态），不然登录层一撤就只剩一片白 */
    Neon.set(.46, .58, 1.55, { stiff: 120, damp: 22 });
    /* 字标：从当前位置滑到 logo 位（同一帧对换，不会出现两个 logo 并排） */
    const c = curPose(word), h = word.offsetHeight || 46, FLY = 820;
    const s1 = to ? to.height / h : c.s;
    const dx1 = to ? to.left + to.width / 2 - VW() / 2 : c.dx, dy1 = to ? to.top + to.height / 2 - VH() / 2 : c.dy;
    let landed = false;
    const land = () => {
      if (landed) return; landed = true;
      if (pos) { try { pos.cancel(); } catch (e) {} pos = null; }
      word.style.opacity = '0';
      if (logo) { logo.style.opacity = ''; logo.style.animationPlayState = ''; }
      unfold();
    };
    if (pos) { try { pos.cancel(); } catch (e) {} }
    pos = anim(word.animate([
      { transform: pose(c.dx, c.dy, c.s, c.s), opacity: c.o },
      { transform: pose(dx1, dy1, s1, s1), opacity: 1 }
    ], { duration: FLY, easing: 'cubic-bezier(.34,.9,.28,1)', fill: 'forwards' }));
    pos.onfinish = land;
    later(land, FLY + 90);   /* 兜底：动画事件丢失时也能收尾 */
  }

  /* 以 logo 所在的竖直中线为中心，顶栏、推荐问题、输入栏向两边展开；一道光带同时向两侧扫开 */
  function unfold() {
    const app = el('app'), sp = el('splash'), wave = el('spWave');
    app.classList.remove('unfold-wait');
    Neon.toIdle({ stiff: 46, damp: 15 });          /* 界面展开的同时，霓虹回落到输入栏 */
    const cx = VW() / 2, E = 'cubic-bezier(.16,1,.3,1)', uf = [];
    const run = (n, from, to, delay, dur) => { if (n && n.animate) uf.push(n.animate([from, to], { duration: dur || 900, delay: delay || 0, easing: E, fill: 'both' })); };
    const mid = n => { const r = n.getBoundingClientRect(); return cx - (r.left + r.width / 2); };
    /* 顶栏：左右两组从中线向两边滑出 */
    [['#btnMenu', 0], ['#titleBtn', 50], ['.tb-right', 0]].forEach(([sel, d]) => {
      const n = document.querySelector(sel); if (!n) return;
      run(n, { transform: 'translateX(' + (mid(n) * .7).toFixed(1) + 'px)', opacity: 0 }, { transform: 'translateX(0px)', opacity: 1 }, d, 880);
    });
    /* 标题与副标题：从 logo 下方升起 */
    run(document.querySelector('.hero-title'), { transform: 'translateY(22px) scale(.97)', opacity: 0 }, { transform: 'translateY(0px) scale(1)', opacity: 1 }, 110, 900);
    run(document.querySelector('.hero-sub'), { transform: 'translateY(16px)', opacity: 0 }, { transform: 'translateY(0px) scale(1)', opacity: 1 }, 190, 900);
    /* 推荐问题：全部从中间向两侧散开 */
    document.querySelectorAll('.hero-chips .chip').forEach((n, i) => {
      run(n, { transform: 'translateX(' + (mid(n) * .92).toFixed(1) + 'px) scale(.86)', opacity: 0 }, { transform: 'translateX(0px) scale(1)', opacity: 1 }, 240 + i * 55, 900);
    });
    /* 输入栏：从中间向两边展开 */
    run(el('composerBox'), { transform: 'scaleX(.36) translateY(14px)', opacity: 0 }, { transform: 'scaleX(1) translateY(0px)', opacity: 1 }, 150, 940);
    const gb = el('guestBar'); if (gb && !gb.hidden) run(gb, { transform: 'translateY(12px)', opacity: 0 }, { transform: 'translateY(0px)', opacity: 1 }, 300, 800);
    /* 桌面端：侧栏从左侧滑入 */
    if (app.classList.contains('docked') && app.classList.contains('sb-open')) run(el('sidebar'), { transform: 'translateX(-36px)', opacity: 0 }, { transform: 'translateX(0px)', opacity: 1 }, 60, 900);
    /* 光带：衬在 logo 后面，以 logo 为中心向两侧扫开 */
    const lg = document.querySelector('.hero-logo'), lr = lg ? lg.getBoundingClientRect() : null;
    const hero = el('hero'), hr = hero ? hero.getBoundingClientRect() : null;
    if (wave && hr) {
      wave.style.top = (lr ? lr.top + lr.height / 2 - hr.top : hr.height * .3) + 'px';
      uf.push(wave.animate([
        { transform: 'scaleX(.02)', opacity: 0 },
        { transform: 'scaleX(.4)', opacity: 1, offset: .32, easing: 'cubic-bezier(.2,.7,.3,1)' },
        { transform: 'scaleX(1)', opacity: 0 }
      ], { duration: 1000, delay: 30, easing: 'ease-out', fill: 'both' }));
    }
    /* 收尾：动画结束后释放，控件回到自身常态（悬停 / 按压过渡不再被占用） */
    later(() => {
      uf.forEach(a => { try { a.cancel(); } catch (e) {} });
      sp.classList.add('done');
      app.classList.remove('sp-on', 'no-anim');
      busy = false; phase = ''; quick = false;
    }, 1500);
  }

  /* ---------- 访客 / 退出登录 / 注销后：直接进入登录流程（不再重播入场） ---------- */
  function openLogin() {
    clearTimers(); stopAnims(); clearInterval(codeTimer); clearTimeout(guideTimer);
    quick = true; mode = 'out'; phase = 'login'; busy = false;
    const sp = el('splash'), app = el('app'), word = el('spWord');
    sp.classList.remove('done'); sp.classList.add('quick'); sp.style.pointerEvents = ''; sp.scrollTop = 0; sp.scrollLeft = 0;
    app.classList.add('booting', 'sp-on'); app.classList.remove('unfold-wait', 'no-anim');
    /* 个人中心 / 访客条都在侧栏里：先把侧栏收掉，登录完成后字标才有地方落到首页 logo 上 */
    if (app.classList.contains('sb-open')) { try { App.setSidebar(false); } catch (e) { app.classList.remove('sb-open'); } }
    el('spStar').style.opacity = '0'; el('spBg').style.opacity = '0'; el('spGlow').classList.remove('on');
    hideScene(); el('spAuth').classList.remove('open');
    if (word) { word.style.opacity = '1'; word.style.transform = pose(0, headDy(), .6, .6); }
    buildHello();
    ['spHello', 'spActions', 'spLoad'].forEach(id => el(id).classList.remove('in'));
    el('spUi').classList.add('out');
    /* 底色淡入、登录页自下而上滑入（等两帧再开，保证过渡从屏外开始） */
    requestAnimationFrame(() => requestAnimationFrame(() => { if (phase === 'login') openAuth(); }));
    Neon.set(.46, .58, 1.55, { stiff: 40, damp: 14 });
  }

  function bind() {
    const on = (id, ev, fn) => { const n = el(id); if (n) n.addEventListener(ev, fn); };
    on('spLogin', 'click', openAuth);
    on('spGh', 'click', () => { haptic(8); location.href = SB.ghStart(); });
    on('spGh2', 'click', () => { haptic(8); location.href = SB.ghStart(); });
    on('spSkip', 'click', () => reveal('guest'));
    on('spSkip2', 'click', () => reveal('guest'));
    on('spAuthBack', 'click', back);
    on('spGoEmail', 'click', goEmail);
    on('spGoVerify', 'click', goVerify);
    on('spGoProfile', 'click', goProfile);
    on('spVAlt', 'click', altAct);
    on('spEye', 'click', toggleEye);
    on('spCk', 'click', e => { e.stopPropagation(); setAgree(!agree); });
    on('spAgree', 'click', e => { if (!e.target.closest('.sp-doc')) setAgree(!agree); });
    on('spAv', 'click', () => el('spAvPick').click());
    on('spAvPick', 'change', e => { const f = e.target.files && e.target.files[0]; if (f) pickRegAvatar(f); e.target.value = ''; });
    on('spName', 'input', () => { const v = (el('spName').value || '').trim(); el('spNameBox').classList.toggle('filled', !!v); if (!regAvatar) el('spAvIn').innerHTML = v ? esc(v.charAt(0)) : icon('user'); setErr('spErrProfile', ''); });
    on('spPwdSet', 'input', () => { el('spPwdSetRow').classList.toggle('filled', !!el('spPwdSet').value); setErr('spErrProfile', ''); });
    on('spPwdSetEye', 'click', () => { const i = el('spPwdSet'); i.type = i.type === 'password' ? 'text' : 'password'; el('spPwdSetEye').innerHTML = icon(i.type === 'password' ? 'eye' : 'eyeOff'); haptic(6); });
    on('spEmail', 'input', () => { el('spEmailBox').classList.toggle('filled', !!el('spEmail').value); setErr('spErrEmail', ''); });
    on('spPwd', 'input', () => { el('spPwdRow').classList.toggle('filled', !!el('spPwd').value); setErr('spErrVerify', ''); });
    on('spCode', 'input', onOtp);
    on('spCode', 'focus', () => { otpFocus = true; paintOtp(el('spCode').value); });
    on('spCode', 'blur', () => { otpFocus = false; paintOtp(el('spCode').value); });
    on('gdNext', 'click', () => { haptic(6); if (guideIdx < 2) { guideIdx++; paintGuide(); } else finishAuth(); });
    on('gdSkip', 'click', finishAuth);
    const au = el('spAuth');
    au.addEventListener('click', e => { const d = e.target.closest('[data-doc]'); if (d) openDoc(d.dataset.doc); });
    au.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || scene || e.isComposing) return;
      e.preventDefault();
      if (aPage === 'email') goEmail(); else if (aPage === 'verify') goVerify(); else if (aPage === 'profile') goProfile();
    });
    /* 手机键盘顶起：把当前页整体上移，让输入框落在可视区舒适位置（只动 transform，不带动任何祖先） */
    const lift = () => {
      const a = document.activeElement; if (!a || a.tagName !== 'INPUT' || !au.contains(a)) return;
      const pg = a.closest('.sp-page-in'); if (!pg) return;
      const vv = window.visualViewport, vh = vv ? vv.height : VH(), top = vv ? vv.offsetTop : 0;
      const r = a.getBoundingClientRect(), want = top + vh * .4;
      pg.style.transform = 'translateY(' + Math.min(0, want - (r.top + r.height / 2)).toFixed(0) + 'px)';
    };
    au.addEventListener('focusin', e => { if (e.target.tagName === 'INPUT') setTimeout(lift, 320); });
    au.addEventListener('focusout', () => setTimeout(() => {
      const a = document.activeElement;
      if (!a || a.tagName !== 'INPUT' || !au.contains(a)) $$('.sp-page-in', au).forEach(n => { n.style.transform = ''; });
    }, 0));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (phase === 'login') lift(); });
    bindGuide();
    on('guestLogin', 'click', openLogin);
    /* 访客模式：可写操作统一拦下并提示登录（捕获阶段，先于原有监听） */
    const BLOCK = '#btnNew,#btnSbNew,#titleBtn,#composerBox,.hero-chips .chip,.sb-item .more,#btnClear,.pop-item[data-act="clear"],#segMode button,#segSpeed button,#swHaptic,.act,.ctx .pop-item,' +
      '.me-row[data-me="export"],.me-row[data-me="clear"],.me-row[data-me="edit"],.me-row[data-me="avatar"],.me-av,.me-edit,#expDownload,#expCopy,#avaPickBtn,#avaResetBtn';
    el('app').addEventListener('click', e => {
      if (!Auth.isGuest()) return;
      const t = e.target.closest(BLOCK); if (!t) return;
      e.preventDefault(); e.stopPropagation();
      UI.toast('请先登录后使用', { icon: 'info' });
    }, true);
  }

  function start() { if (!el('splash')) return; bind(); play(); }
  return { start, openLogin, reveal, get phase() { return phase; } };
})();

/* ============================================================
   11 账户中心：修改密码 / 换绑邮箱 / 注销账号
   ============================================================ */
const Acct = (() => {
  const el = id => document.getElementById(id);
  let view = 'main', codeTimer = 0;
  const fmt = t => { if (!t) return '—'; const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const err = t => { const n = el('acErr'); if (n) n.textContent = t || ''; };

  /* 每次渲染都追加一个新面板，切换时新旧两个面板做交叉位移 + 高度过渡 */
  function render() {
    const u = Auth.get(), body = el('acctBody'); if (!body) return null;
    const has = Auth.hasPwd(), ghUser = Auth.isGitHub(), g = ghUser ? Auth.gh() : null, pane = document.createElement('div');
    pane.className = 'acct-pane';
    if (view === 'main') {
      if (ghUser) {
        /* GitHub 授权登录的账号：只显示 GitHub ID 和公开仓库数，不设密码；邮箱可以绑定 */
        pane.innerHTML =
          '<div class="acct-mail"><i data-icon="github"></i><div><b>@' + esc(g.login || 'GitHub') + '</b><span>GitHub ID · 授权登录</span></div></div>' +
          '<div class="acct-gh"><div><b id="acRepos">…</b><span>公开仓库</span></div><div><b>' + fmt(u.at) + '</b><span>注册于</span></div></div>' +
          '<button class="acct-row" data-acct="mail"><i data-icon="mail"></i><span>' + (Auth.mail() ? '换绑邮箱' : '绑定邮箱') + '</span><em>' + esc(Auth.mail() || '未绑定') + '</em><i data-icon="chevronRight"></i></button>' +
          '<button class="acct-row danger" data-acct="kill"><i data-icon="trash"></i><span>注销账号</span><em>永久删除，不可恢复</em><i data-icon="chevronRight"></i></button>' +
          '<p class="acct-note">GitHub 授权登录的账号不用设密码；绑定邮箱后，可以用邮箱验证码或 GitHub 登录（邮箱不能和已经注册的账号冲突）。公开仓库数来自 GitHub 公开接口。</p>';
      } else {
        pane.innerHTML =
          '<div class="acct-mail"><i data-icon="mail"></i><div><b>' + esc(u.email || '—') + '</b><span>' + (has ? '密码登录' : '验证码登录') + ' · 注册于 ' + fmt(u.at) + '</span></div></div>' +
          '<button class="acct-row" data-acct="pwd"><i data-icon="lock"></i><span>修改密码</span><em>' + (has ? '定期更换更安全' : '设置登录密码') + '</em><i data-icon="chevronRight"></i></button>' +
          '<button class="acct-row" data-acct="mail"><i data-icon="mail"></i><span>换绑邮箱</span><em>' + esc(u.email || '') + '</em><i data-icon="chevronRight"></i></button>' +
          '<button class="acct-row danger" data-acct="kill"><i data-icon="trash"></i><span>注销账号</span><em>永久删除，不可恢复</em><i data-icon="chevronRight"></i></button>' +
          '<p class="acct-note">账号、对话与设置都保存在云端并与本机同步；改密码、换绑邮箱与注销都会直接作用在云端账号上。</p>';
      }
    } else if (view === 'pwd') {
      pane.innerHTML =
        '<h4>' + (has ? '修改密码' : '设置登录密码') + '</h4>' +
        (has ? '<label class="sp-field"><i data-icon="lock"></i><input id="acOld" type="password" placeholder="当前密码" autocomplete="current-password"></label>' : '') +
        '<label class="sp-field"><i data-icon="lock"></i><input id="acNew" type="password" placeholder="新密码（至少 8 位）" autocomplete="new-password"></label>' +
        '<label class="sp-field"><i data-icon="lock"></i><input id="acNew2" type="password" placeholder="确认新密码" autocomplete="new-password"></label>' +
        '<p class="sp-err" id="acErr"></p>' +
        '<div class="acct-btns"><button class="ghost" data-acct="back">返回</button><button class="pri" data-acct="pwdSave">保存</button></div>';
    } else if (view === 'mail') {
      const bind = ghUser && !Auth.mail();
      pane.innerHTML =
        '<h4>' + (bind ? '绑定邮箱' : '换绑邮箱') + '</h4>' +
        '<label class="sp-field"><i data-icon="mail"></i><input id="acMail" type="email" inputmode="email" placeholder="' + (bind ? '要绑定的邮箱地址' : '新邮箱地址') + '" spellcheck="false"></label>' +
        '<div class="sp-field"><i data-icon="shield"></i><input id="acCode" type="text" inputmode="numeric" maxlength="6" placeholder="6 位验证码"><button class="sp-code-btn" id="acSend" type="button" data-acct="send">获取验证码</button></div>' +
        '<p class="sp-err" id="acErr"></p>' +
        '<div class="acct-btns"><button class="ghost" data-acct="back">返回</button><button class="pri" data-acct="mailSave">' + (bind ? '确认绑定' : '确认换绑') + '</button></div>' +
        '<p class="acct-note">验证码会发到新邮箱，15 分钟内有效。' + (ghUser ? '不能绑定已经被其他账号使用的邮箱；绑定后可以用邮箱验证码或 GitHub 登录。' : '') + '</p>';
    } else {
      pane.innerHTML =
        '<h4>注销账号</h4>' +
        '<p class="acct-warn">注销后将永久删除本机保存的账号、全部对话记录、昵称、头像与用量统计，<b>无法恢复</b>。建议先在「个人中心 → 导出聊天记录」备份需要保留的内容。</p>' +
        '<label class="sp-field"><i data-icon="' + (ghUser ? 'github' : 'mail') + '"></i><input id="acKill" type="text" placeholder="' + (ghUser ? '输入你的 GitHub ID 以确认' : '输入当前邮箱以确认') + '" spellcheck="false"></label>' +
        '<p class="sp-err" id="acErr"></p>' +
        '<div class="acct-btns"><button class="ghost" data-acct="back">再想想</button><button class="danger" data-acct="killGo">确认注销</button></div>';
    }
    body.appendChild(pane);
    hydrateIcons();
    if (view === 'main' && ghUser) loadGh();
    return pane;
  }
  /* GitHub 公开仓库数（走服务端，避免浏览器被限流） */
  async function loadGh() {
    const d = await SB.fn('account', { action: 'gh' });
    const n = el('acRepos'); if (!n) return;
    n.textContent = d.ok && d.data && d.data.repos != null ? String(d.data.repos) : '—';
  }
  /* ---- 面板过渡：旧面板原地淡出、新面板从一侧滑入，子项依次升起，卡片顶边平滑伸缩 ----
     掉帧的根源有三个，这里逐个拆掉：
     1) 不再用 clip-path 裁剪——它会把整棵子树压回单层，每帧都要在 CPU 上重绘文字；
     2) 高度不再做布局动画——卡片高度一次定好，顶边用 transform 补偿（卡片整体下沉了一个「水槽」，
        底边永远在屏幕外，所以增高 / 收缩都不会露底），全程零布局、零重绘；
     3) 面板与子项各自提升为合成层，账户中心打开期间关掉全站毛玻璃（身后主界面在缩放，模糊要每帧重算）。 */
  let goTimer = 0;
  const kidsOf = n => Array.prototype.slice.call(n.children);
  function stage(n, dir) {            /* 起始态；dir=0 表示从下方升起（首次打开用） */
    n.classList.add('stg');
    n.style.cssText = 'opacity:0;transform:' + (dir ? 'translateX(' + (dir * 38) + 'px) scale(.97)' : 'translateY(22px) scale(.98)');
    kidsOf(n).forEach(k => { k.style.cssText = 'opacity:0;transform:translateY(14px)'; });
    void n.offsetHeight;              /* 强制回流，确保起始态先落地 */
  }
  function play(n, base) {
    const t = base == null ? 60 : base;
    n.style.transition = 'opacity .3s ease ' + t + 'ms, transform .52s var(--spring-soft) ' + t + 'ms';
    n.style.opacity = '1'; n.style.transform = 'none';
    kidsOf(n).forEach((k, i) => {
      const d = t + 60 + i * 34;
      k.style.transition = 'opacity .36s ease ' + d + 'ms, transform .56s var(--spring) ' + d + 'ms';
      k.style.opacity = '1'; k.style.transform = 'none';
    });
  }
  function settle(n) { n.classList.remove('stg'); n.style.cssText = ''; kidsOf(n).forEach(k => { k.style.cssText = ''; }); }
  /* 视图切换：旧面板向左淡出、新面板自右滑入（返回则反向），卡片顶边用 transform 平滑伸缩 */
  function go(v) {
    const body = el('acctBody'), card = el('acctCard'); if (!body || !card) { view = v; render(); return; }
    const dir = v === 'main' ? -1 : 1, old = body.lastElementChild;
    Array.prototype.slice.call(body.children).forEach(c => { if (c !== old && c.parentNode) c.remove(); });   /* 连点时清掉上一轮残留 */
    const h0 = body.offsetHeight;
    view = v;
    if (old) old.style.cssText = 'position:absolute;left:0;right:0;top:0;pointer-events:none;';
    const n = render(); if (!n) return;
    body.style.height = '';           /* 清掉上一轮留下的行内高度再量，否则量到的是旧面板 */
    const h1 = n.offsetHeight, d = h1 - h0;
    body.style.height = h1 + 'px';
    card.style.transition = 'none';
    card.style.transform = d ? 'translateY(' + d + 'px)' : 'none';
    stage(n, dir);
    requestAnimationFrame(() => {
      card.style.transition = 'transform .46s var(--spring-soft)';
      card.style.transform = 'none';
      if (old) { old.style.transition = 'opacity .18s ease, transform .42s var(--ease-out)'; old.style.opacity = '0'; old.style.transform = 'translateX(' + (-dir * 38) + 'px) scale(.97)'; }
      play(n);
    });
    clearTimeout(goTimer);
    goTimer = setTimeout(() => {
      card.style.transition = ''; card.style.transform = ''; body.style.height = '';
      if (old && old.parentNode) old.remove();
      settle(n);
    }, 940);
    haptic(6);
  }
  function open() {
    const body = el('acctBody'), card = el('acctCard'); if (!body) return;
    clearTimeout(goTimer);
    body.innerHTML = ''; body.style.height = ''; body.style.transition = '';
    if (card) { card.style.transition = ''; card.style.transform = ''; }
    view = 'main';
    const n = render();
    if (n) { stage(n, 0); requestAnimationFrame(() => play(n, 170)); goTimer = setTimeout(() => settle(n), 1100); }
    /* 叠在个人中心之上：个人中心后退成一张卡片，而不是被关掉 */
    const me = document.getElementById('me'); if (me && me.classList.contains('open')) me.classList.add('pushed');
    document.documentElement.classList.add('acct-on');
    el('acct').classList.add('open'); el('acctScrim').classList.add('open'); haptic(8);
  }
  function close() {
    clearInterval(codeTimer); clearTimeout(goTimer);
    const me = document.getElementById('me'); if (me) me.classList.remove('pushed');
    el('acct').classList.remove('open'); el('acctScrim').classList.remove('open');
    setTimeout(() => document.documentElement.classList.remove('acct-on'), 700);   /* 等卡片收完再把毛玻璃还回去 */
  }
  async function savePwd() {
    const o = el('acOld'), n = el('acNew'), n2 = el('acNew2');
    if (!n.value || n.value.length < 8) { err('新密码至少 8 位'); return; }
    if (n.value !== n2.value) { err('两次输入的新密码不一致'); return; }
    err('处理中…');
    const r = await Auth.changePwd(o ? o.value : '', n.value);
    if (!r.ok) { err(r.err); return; }
    UI.toast('密码已更新', { icon: 'check' }); go('main');
  }
  async function sendCode() {
    const b = el('acSend'); if (!b || b.disabled) return;
    err('发送中…');
    const r = await Auth.sendMailCode(el('acMail').value);
    if (!r.ok) { err(r.err); return; }
    err('');
    UI.toast('验证码已发送到新邮箱', { icon: 'mail' });
    let n = 60;
    clearInterval(codeTimer); b.disabled = true; b.textContent = n + ' 秒后重发';
    codeTimer = setInterval(() => { n--; if (n <= 0) { clearInterval(codeTimer); b.disabled = false; b.textContent = '获取验证码'; } else b.textContent = n + ' 秒后重发'; }, 1000);
  }
  async function saveMail() {
    const bind = Auth.isGitHub() && !Auth.mail();
    err('处理中…');
    const r = await Auth.changeMail(el('acMail').value, el('acCode').value);
    if (!r.ok) { err(r.err); return; }
    UI.toast(bind ? '邮箱已绑定' : '邮箱已更换', { icon: 'check' });
    syncMeUser(); go('main'); renderMe();
  }
  async function kill() {
    const u = Auth.get(), ghUser = Auth.isGitHub(), v = (el('acKill').value || '').trim().toLowerCase().replace(/^@/, '');
    const want = ghUser ? (Auth.gh().login || '').toLowerCase() : (u.email || '').toLowerCase();
    if (!want || v !== want) { err(ghUser ? '请输入你的 GitHub ID 以确认注销' : '请输入当前邮箱以确认注销'); return; }
    err('正在注销…');
    const r = await Auth.destroy();
    if (!r.ok) { err(r.err); return; }
    close(); closeMe();
    UI.toast('账号已注销', { icon: 'trash' });
    Splash.openLogin();
  }
  function bind() {
    const body = el('acctBody'); if (!body) return;
    body.addEventListener('click', e => {
      const b = e.target.closest('[data-acct]'); if (!b) return;
      const a = b.dataset.acct;
      if (a === 'pwd' || a === 'mail' || a === 'kill') return go(a);
      if (a === 'back') return go('main');
      if (a === 'pwdSave') return savePwd();
      if (a === 'mailSave') return saveMail();
      if (a === 'killGo') return kill();
      if (a === 'send') return sendCode();
    });
    el('acctClose').addEventListener('click', close);
    el('acctScrim').addEventListener('click', close);
  }
  return { open, close, bind };
})();
