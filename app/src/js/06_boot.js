
/* ============================================================
   09 启动与事件绑定
   ============================================================ */
function loadConvs() {
  const saved = store.get('convs', null);
  if (saved && Array.isArray(saved) && saved.length) { state.convs = saved; return; }
  if (Auth.isIn()) { state.convs = []; return; }     /* 登录用户以云端为准，不播种演示对话 */
  const now = Date.now(), D = 86400000;
  const mk = (id, q, mode, ago, dur) => {
    const r = Mock.pick(q, [], mode, 0);
    return {
      id: 'c_' + id, title: q.slice(0, 14), group: App.groupOf(now - ago), updated: now - ago,
      messages: [
        { id: 'm_' + id + 'u', role: 'user', text: q, images: [], time: now - ago },
        { id: 'm_' + id + 'a', role: 'ai', text: r.answer, thinking: mode === 'deep' ? r.thinking : '', thinkSec: mode === 'deep' ? 6 : 0, mode: mode, model: 'pro', prompt: q, dur: dur, time: now - ago }
      ]
    };
  };
  state.convs = [
    mk('s1', '写一个带动画的登录页面，HTML 实时预览', 'fast', 3600000, '用时 3.4 秒'),
    mk('s2', '帮我做一份一周学习计划表', 'fast', D, '用时 2.8 秒'),
    mk('s3', '用最通俗的话解释什么是注意力机制', 'deep', 3 * D, '用时 6.1 秒')
  ];
}

/* 把主题 / 模式 / 模型 / 联网 / 速度 / 震动重新落到界面上（云端设置到位后调用） */
function applyPrefs() {
  if (!MODELS[state.model]) state.model = 'flash';
  /* 默认模型改为 V4.1-Flash：以前存的 pro 一次性迁过来（之后用户自己选的 pro 不再被改） */
  if (state.model === 'pro' && !store.get('modelToFlash', false)) { state.model = 'flash'; store.set('model', 'flash'); }
  store.set('modelToFlash', true);
  document.documentElement.setAttribute('data-theme', state.theme);
  const mt = $('#metaTheme'); if (mt) mt.content = state.theme === 'dark' ? '#0E0F12' : '#FBFBFD';
  App.syncThemeUI();
  $$('#popModel .model').forEach(b => b.classList.toggle('on', b.dataset.model === state.model));
  $$('#segSpeed button').forEach(b => b.classList.toggle('on', b.dataset.v === state.speed));
  $('#swHaptic').classList.toggle('on', state.haptic);
  App.setMode(state.mode, true); App.setSearch(state.search, true); App.setTitle();
  Neon.theme(state.theme); Orb.theme(state.theme);
}
/* 云端数据到位后：设置生效、侧栏重画、用户信息刷新 */
function applyCloud() {
  applyPrefs();
  App.renderSidebar();
  syncMeUser();
  const app = $('#app'), guest = Auth.isGuest();
  app.classList.toggle('guest', guest);
  const bar = $('#guestBar'); if (bar) bar.hidden = !guest;
  const input = $('#input'); if (input) { input.readOnly = guest; input.placeholder = guest ? '登录后开始对话' : '问问 Townee'; }
}

function openConvMenu(id, anchor) {
  const pc = $('#popConv'); pc.dataset.id = id;
  UI.openPop(pc, { anchor: anchor, place: 'bottom', gap: 6 });
}

function clearCurrentConv() {
  const c = App.cur();
  if (c) c.messages = [];
  UI.closeSheet(); App.newChat(true); App.persist();
  UI.toast('已清空当前对话', { icon: 'trash' });
}

function bind() {
  const on = (sel, ev, fn, opt) => { const n = $(sel); if (n) n.addEventListener(ev, fn, opt); };
  const app = $('#app'), input = $('#input');

  /* 顶栏 / 侧栏 */
  on('#btnMenu', 'click', () => App.setSidebar(!app.classList.contains('sb-open')));
  on('#btnSbClose', 'click', () => App.setSidebar(false));
  on('#sbCatch', 'click', () => App.setSidebar(false));
  const newChat = () => { App.newChat(); if (innerWidth < 1024) App.setSidebar(false); };
  on('#btnNew', 'click', newChat);
  on('#btnSbNew', 'click', newChat);
  on('#btnTheme', 'click', e => App.setTheme(state.theme === 'dark' ? 'light' : 'dark', e.currentTarget));
  on('#btnSettings', 'click', () => { App.setSidebar(false); setTimeout(UI.openSheet, innerWidth < 1024 ? 280 : 0); });
  /* 个人中心 */
  on('#btnUser', 'click', openMe);
  on('#meBack', 'click', closeMe);
  $('#meScroll').addEventListener('click', e => {
    const th = e.target.closest('#meTheme button');
    if (th) {
      App.setTheme(th.dataset.v, th);
      setTimeout(() => {
        $$('#meTheme button').forEach(b => b.classList.toggle('on', b.dataset.v === state.theme));
        const row = th.closest('.me-row'), svg = row && row.querySelector('svg'); if (svg) svg.outerHTML = icon(state.theme === 'dark' ? 'moon' : 'sun');
      }, 0);
      return;
    }
    const pass = e.target.closest('#pass');
    if (pass) { passFlipped = !passFlipped; pass.classList.toggle('flipped', passFlipped); haptic(10); return; }
    const row = e.target.closest('[data-me]'); if (!row) return;
    const act = row.dataset.me;
    if (act === 'avatar') openAva();
    else if (act === 'export') openExport();
    else if (act === 'edit') renameMe();
    else if (act === 'clear') clearAllConvs();
    else if (act === 'about') openAbout();
    else if (act === 'acct') { Acct.open(); }
    else if (act === 'login') { closeMe(); Splash.openLogin(); }
    else if (act === 'logout') { Auth.logout(); closeMe(); UI.toast('已退出登录', { icon: 'logout' }); Splash.openLogin(); }
  });
  on('#aboutBack', 'click', closeAbout);
  $('#about').addEventListener('click', e => {
    const d = e.target.closest('[data-doc]'); if (d) { openDoc(d.dataset.doc); return; }
    const up = e.target.closest('#abUpdate'); if (up) checkUpdate(up);
  });
  on('#docScrim', 'click', closeDoc); on('#docClose', 'click', closeDoc);
  $('#docBody').addEventListener('click', e => { const q = e.target.closest('.qa-q'); if (!q) return; q.parentElement.classList.toggle('open'); haptic(6); });
  $('#meScroll').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'pass') { e.preventDefault(); passFlipped = !passFlipped; e.target.classList.toggle('flipped', passFlipped); } });
  on('#avaScrim', 'click', closeAva);
  on('#avaPickBtn', 'click', () => $('#avaPick').click());
  on('#avaResetBtn', 'click', resetAvatar);
  on('#avaPick', 'change', e => { const f = e.target.files && e.target.files[0]; if (f) pickAvatar(f); e.target.value = ''; });
  on('#expScrim', 'click', closeExport);
  on('#expScope', 'click', e => { const b = e.target.closest('button'); if (b) { expState.scope = b.dataset.v; refreshExport(); } });
  on('#expFmt', 'click', e => { const b = e.target.closest('button'); if (b) { expState.fmt = b.dataset.v; refreshExport(); } });
  on('#expDownload', 'click', () => {
    const r = expState.last; if (!r || !r.count) return;
    const ok = downloadText(r.name, r.text, expState.fmt === 'json' ? 'application/json' : 'text/markdown');
    UI.toast(ok ? '已开始下载 ' + r.name : '下载被浏览器拦截，请改用「复制内容」', { icon: ok ? 'download' : 'x' });
  });
  on('#expCopy', 'click', () => { const r = expState.last; if (r && r.count) UI.copyText(r.text, '已复制到剪贴板'); });
  on('#sbSearch', 'input', () => App.renderSidebar());
  on('#sbList', 'click', e => {
    const item = e.target.closest('.sb-item'); if (!item) return;
    const id = item.dataset.id;
    if (e.target.closest('.more')) { openConvMenu(id, e.target.closest('.more')); return; }
    openConv(id); App.renderSidebar();
  });
  const pc = document.createElement('div'); pc.className = 'pop'; pc.id = 'popConv';
  pc.innerHTML = '<button class="pop-item" data-act="rename" style="--i:0">' + icon('edit') + '<span>重命名</span></button><button class="pop-item danger" data-act="delete" style="--i:1">' + icon('trash') + '<span>删除</span></button>';
  app.appendChild(pc);
  pc.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const id = pc.dataset.id; UI.closePop();
    if (b.dataset.act === 'rename') App.renameConv(id); else App.deleteConv(id);
  });

  /* 模型选择卡片 */
  on('#titleBtn', 'click', e => {
    if (UI.isPopOpen($('#popModel'))) { UI.closePop(); return; }
    $('#titleBtn').classList.add('open');
    UI.openPop($('#popModel'), { anchor: e.currentTarget, place: 'bottom', gap: 6 });
  });
  $('#popModel').addEventListener('click', e => {
    const b = e.target.closest('.model'); if (!b) return;
    App.setModel(b.dataset.model); UI.closePop(); haptic(8);
    UI.toast('已切换到 ' + MODELS[b.dataset.model].name, { icon: 'sparkle' });
  });

  /* 顶栏「更多」卡片 */
  on('#btnMore', 'click', e => {
    if (UI.isPopOpen($('#popMore'))) { UI.closePop(); return; }
    UI.openPop($('#popMore'), { anchor: e.currentTarget, place: 'bottom', gap: 8 });
  });
  $('#popMore').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act; UI.closePop();
    if (act === 'theme') App.setTheme(state.theme === 'dark' ? 'light' : 'dark', $('#btnMore'));
    else if (act === 'settings') UI.openSheet();
    else if (act === 'clear') clearCurrentConv();
  });

  /* 附件菜单卡片 */
  on('#btnPlus', 'click', e => {
    if (UI.isPopOpen($('#popAttach'))) { UI.closePop(); return; }
    $('#btnPlus').classList.add('open');
    UI.openPop($('#popAttach'), { anchor: e.currentTarget, place: 'top', gap: 12 });
  });
  $('#popAttach').addEventListener('click', e => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    UI.closePop();
    const f = $('#filePick');
    if (b.dataset.pick === 'camera') f.setAttribute('capture', 'environment'); else f.removeAttribute('capture');
    if (b.dataset.pick === 'file') f.removeAttribute('accept'); else f.setAttribute('accept', 'image/*');
    f.click();
  });
  on('#filePick', 'change', e => { App.addFiles(e.target.files); e.target.value = ''; });

  /* 输入框 */
  input.addEventListener('input', App.autoGrow);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); }
  });
  input.addEventListener('focus', () => $('#composerBox').classList.add('focus'));
  input.addEventListener('blur', () => $('#composerBox').classList.remove('focus'));
  input.addEventListener('paste', e => {
    const items = e.clipboardData && e.clipboardData.items; if (!items) return;
    const files = [];
    for (const it of items) if (it.type && it.type.startsWith('image/')) { const f = it.getAsFile(); if (f) files.push(f); }
    if (files.length) { e.preventDefault(); App.addFiles(files); }
  });
  $('#composerBox').addEventListener('click', e => { if (!e.target.closest('button')) input.focus(); });
  $('#attachRow').addEventListener('click', e => { const b = e.target.closest('.att button'); if (b) App.removeAttachment(b.parentElement.dataset.id); });
  on('#btnSend', 'click', () => { if (state.generating) stopGenerate(); else send(); });
  /* 模式胶囊：点击在 快速 / 深度思考 之间切换 */
  on('#modeChip', 'click', () => App.setMode(state.mode === 'deep' ? 'fast' : 'deep'));
  /* 推荐问题：沿用当前选择的模式（不再强制改成快速），生成中不打断 */
  $('#hero').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (state.generating) { UI.toast('正在生成中，请先停止'); return; }
    input.value = b.dataset.q; App.autoGrow(); send();
  });
  on('#searchChip', 'click', () => App.setSearch(!state.search));
  on('#scrollBtn', 'click', () => scrollToBottom(true));

  /* 浮层 */
  on('#popScrim', 'click', () => UI.closePop());
  on('#sheetScrim', 'click', UI.closeSheet);
  on('#usageScrim', 'click', UI.closeUsage);
  on('#srcScrim', 'click', UI.closeSources);
  on('#viewer', 'click', e => { if (e.target.id === 'viewer' || e.target.closest('button')) UI.closeViewer(); });
  on('#selCancel', 'click', clearSelection);
  on('#selCopy', 'click', () => { const t = String(getSelection() || ''); if (t) UI.copyText(t, '已复制选中内容'); clearSelection(); });
  $('#segTheme').addEventListener('click', e => { const b = e.target.closest('button'); if (b) App.setTheme(b.dataset.v, b); });
  $('#segMode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; App.setMode(b.dataset.v, true); });
  $('#segSpeed').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; state.speed = b.dataset.v; store.set('speed', state.speed); $$('#segSpeed button').forEach(x => x.classList.toggle('on', x === b)); UI.toast('输出速度：' + b.textContent, { icon: 'zap' }); });
  on('#swHaptic', 'click', e => { state.haptic = !state.haptic; store.set('haptic', state.haptic); e.currentTarget.classList.toggle('on', state.haptic); if (state.haptic) haptic(12); });
  on('#btnClear', 'click', clearCurrentConv);

  /* 全局 */
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      /* 叠层只关最上面那层：账户中心 / 关于 都是压在个人中心之上的 */
      if ($('#acct').classList.contains('open')) { Acct.close(); return; }
      if ($('#about').classList.contains('open')) { closeAbout(); return; }
      closeExport(); closeDoc(); closeAva(); closeAbout(); closeMe(); UI.closePop(); UI.closeSheet(); UI.closeUsage(); UI.closeSources(); if ($('#viewer').classList.contains('show')) UI.closeViewer(); if (state.selecting) clearSelection();
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!guestGuard()) App.newChat(); }
  });
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea,.code-card')) e.preventDefault(); });
  const main = $('#main');
  /* 防止浏览器因聚焦 / scrollIntoView 滚动 overflow:hidden 的主容器 */
  main.addEventListener('scroll', () => { if (main.scrollTop || main.scrollLeft) { main.scrollTop = 0; main.scrollLeft = 0; } });
  main.addEventListener('dragover', e => e.preventDefault());
  main.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length) App.addFiles(e.dataTransfer.files); });
}

/* ---------- 主界面右滑呼出侧边栏（跟手拖拽；开态左滑收起） ---------- */
function bindSwipe() {
  const app = $('#app'), main = $('#main'), sb = $('#sidebar'), sh = $('#mainShadow');
  let ov = 300, w = 1;
  /* 拖动中直接写 transform：只动合成层，不触发整棵树的样式重算；宽度在起手时量一次，避免每次 move 都强制布局 */
  const setP = p => {
    /* 精简模式：只平移不缩放（缩放 + 圆角裁切会让整屏每帧重新光栅化，正是右滑掉帧的来源） */
    const t = LITE ? 'translateX(' + ((ov + 6) * p).toFixed(2) + 'px)' : 'translateX(' + ((ov + 6) * p).toFixed(2) + 'px) scale(' + (1 - .1 * p).toFixed(4) + ')';
    main.style.transform = t; sh.style.transform = t;
    sb.style.transform = 'translateX(' + (-104 * (1 - p)).toFixed(2) + '%)';
  };
  const clearP = () => { main.style.transform = ''; sh.style.transform = ''; sb.style.transform = ''; };
  let s = null, timer = 0;
  const busy = () => !!document.querySelector('.pop.open, .sheet.open, #viewer.show, #app.selecting');
  const blocked = t => !!(t && t.closest && t.closest('#composer, #sidebar, .code-card, table, .think-inner, .hero-chips, .msg .imgs, input, textarea, button'));
  /* 起点落在能横向滚动的内容里（带框的长公式、宽表格等）就交给内容自己滑，别当成在拉侧边栏 */
  const inScrollerX = t => {
    for (let n = t; n && n !== app; n = n.parentElement) {
      if (n.scrollWidth > n.clientWidth + 1) { const ox = getComputedStyle(n).overflowX; if (ox === 'auto' || ox === 'scroll') return true; }
    }
    return false;
  };
  app.addEventListener('touchstart', e => {
    s = null;
    if (e.touches.length !== 1 || app.classList.contains('docked')) return;
    /* 启动动画 / 登录面板期间不响应右滑：否则会把霓虹和侧边栏一起划走 */
    if (e.target && e.target.closest && e.target.closest('#splash')) return;
    const t = e.touches[0];
    s = { x0: t.clientX, y0: t.clientY, lastX: t.clientX, decided: false, active: false, open: app.classList.contains('sb-open'), samples: [[t.clientX, performance.now()]] };
  }, { passive: true });
  app.addEventListener('touchmove', e => {
    if (!s || e.touches.length !== 1) return;
    const t = e.touches[0], dx = t.clientX - s.x0, dy = t.clientY - s.y0, now = performance.now();
    s.lastX = t.clientX; s.samples.push([t.clientX, now]); if (s.samples.length > 8) s.samples.shift();
    if (!s.decided) {
      if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
      s.decided = true;
      const want = (!s.open && dx > 0) || (s.open && dx < 0);
      if (!want || Math.abs(dx) < Math.abs(dy) * 1.15 || busy() || blocked(t.target) || inScrollerX(t.target)) { s = null; return; }
      s.active = true; s.x0 = s.open ? t.clientX + 28 : t.clientX - 28;
      ov = sb.offsetWidth || 300; w = main.offsetWidth || innerWidth;
      app.classList.add('sb-drag'); App.sbFx(true); Neon.pause(true);
    }
    if (s.active) {
      setP(Math.max(0, Math.min(1, (s.lastX - s.x0) / w)));
      if (e.cancelable) e.preventDefault();
    }
  }, { passive: false });
  const end = () => {
    if (!s) return;
    const g = s; s = null;
    if (!g.active) return;
    const now = performance.now(), a = g.samples[0], b = g.samples[g.samples.length - 1];
    const v = (b[1] - a[1] > 0 && now - b[1] < 120) ? (b[0] - a[0]) / (b[1] - a[1]) * 1000 : 0;   /* px/s */
    const prog = Math.max(0, Math.min(1, (g.lastX - g.x0) / w));
    const open = v > 380 ? true : v < -380 ? false : prog > 0.34;
    app.classList.remove('sb-drag'); clearP();
    app.classList.toggle('sb-open', open); app.classList.toggle('sb-closed', !open);
    if (open) App.renderSidebar();
    Neon.redraw();
    clearTimeout(timer);
    timer = setTimeout(() => { App.sbFx(false); Neon.pause(false); }, 700);
    setTimeout(() => haptic(6), 0);
  };
  app.addEventListener('touchend', end, { passive: true });
  app.addEventListener('touchcancel', end, { passive: true });
}

function boot() {
  hydrateIcons();
  /* 版本号来自构建注入（网页版每次发布都会变） */
  const ver = 'v' + APP_VERSION, abVer = $('#abVer'), sv = document.querySelector('.sheet-ver');
  if (abVer) abVer.textContent = ver;
  if (sv) sv.textContent = 'Townee · DeepSeek V4 · ' + ver;
  if (!MODELS[state.model]) { state.model = 'flash'; store.set('model', 'flash'); }   /* 旧版本存下来的模型已下线 */
  document.documentElement.setAttribute('data-theme', state.theme);
  const mt = $('#metaTheme'); if (mt) mt.content = state.theme === 'dark' ? '#0E0F12' : '#FBFBFD';
  App.layout();
  Neon.init(); Neon.theme(state.theme); Orb.init(); Orb.theme(state.theme);
  App.syncThemeUI();
  $$('#popModel .model').forEach(b => b.classList.toggle('on', b.dataset.model === state.model));
  $$('#segSpeed button').forEach(b => b.classList.toggle('on', b.dataset.v === state.speed));
  $('#swHaptic').classList.toggle('on', state.haptic);
  Auth.restore();                                    /* 刷新页面不掉登录 */
  loadConvs();
  App.setMode(state.mode, true);
  App.setSearch(state.search, true);
  App.setTitle();
  bind(); bindSwipe(); bindMeSwipe(); bindPassTilt(); bindDocDrag(); bindMsgEvents(); syncMeUser(); UI.bindSheetDrag(); UI.bindSheetDrag('#usage', UI.closeUsage); UI.bindSheetDrag('#srcs', UI.closeSources); UI.bindSheetDrag('#exp', closeExport);
  App.renderSidebar();
  App.syncSend();
  requestAnimationFrame(() => { Neon.measure(); Neon.snapIdle(); });
  window.addEventListener('resize', () => { App.layout(); Neon.measure(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { Neon.measure(); });
  /* 启动动画 / 登录：覆盖在主界面之上，播完再把主界面交出来 */
  Splash.start();
  Acct.bind();
  /* 发送音效：开机先解码好；浏览器要求第一次触摸 / 点击 / 按键时「解锁」音频 */
  Sfx.prepare();
  ['pointerdown', 'touchstart', 'keydown'].forEach(ev => window.addEventListener(ev, Sfx.unlock, { capture: true, passive: true }));
}
/* GitHub 授权跳回时地址栏带着令牌：先换成会话，再正常启动 */
if (SB.hasOAuth && SB.hasOAuth()) {
  SB.adoptOAuth().then(r => {
    if (r && !r.ok && r.err) setTimeout(() => UI.toast(r.err, { icon: 'x' }), 1500);
    else window.__oauthBack = true;          /* 授权成功跳回：开屏不重播四角星，直接进入加载并提示 */
    boot();
  }, boot);
} else boot();
</script>
</body>
</html>
