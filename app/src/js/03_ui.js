
/* ============================================================
   05 浮层系统：卡片弹出 / 收回、提示条、底部面板、图片查看器
   ============================================================ */
const UI = (() => {
  let curPop = null, toastTimer = null;
  const popScrim = () => $('#popScrim');

  /* 弹出卡片：scale + 位移 的弹性入场，原点跟随触发点 */
  let settleTimer = 0;
  function openPop(el, o) {
    o = o || {};
    if (curPop && curPop !== el) closePop(true);
    el.classList.remove('open');
    void el.offsetWidth;
    const w = el.offsetWidth, h = el.offsetHeight, vw = innerWidth, vh = innerHeight;
    let x, y, ox = 50, oy = 100, a = null;
    if (o.anchor) a = o.anchor.getBoundingClientRect();
    const cx = a ? a.left + a.width / 2 : o.x, cy = a ? (o.place === 'bottom' ? a.bottom : a.top) : o.y;
    x = cx - w / 2;
    y = o.place === 'bottom' ? cy + (o.gap || 10) : cy - h - (o.gap || 10);
    const below = () => { y = (a ? a.bottom : o.y) + (o.gap || 10); oy = 0; };
    const above = () => { y = (a ? a.top : o.y) - h - (o.gap || 10); oy = 100; };
    if (o.place === 'bottom') { if (y + h > vh - 10) above(); } else { if (y < 10) below(); }
    x = clamp(x, 10, vw - w - 10);
    y = clamp(y, 10, vh - h - 10);
    ox = clamp((cx - x) / w * 100, 6, 94);
    el.style.left = x.toFixed(1) + 'px'; el.style.top = y.toFixed(1) + 'px';
    el.style.setProperty('--ox', ox.toFixed(1) + '%'); el.style.setProperty('--oy', oy + '%');
    el.classList.add('open');
    el.classList.remove('settled');
    clearTimeout(settleTimer); settleTimer = setTimeout(() => { if (curPop === el) el.classList.add('settled'); }, 340);   /* 落定后再开背景模糊 */
    popScrim().classList.add('show');
    curPop = el;
    if (o.onOpen) o.onOpen();
  }
  function closePop(silent) {
    if (!curPop) return;
    curPop.classList.remove('open', 'settled');
    popScrim().classList.remove('show');
    if (curPop.id === 'popAttach') $('#btnPlus').classList.remove('open');
    if (curPop.id === 'popModel') $('#titleBtn').classList.remove('open');
    curPop = null;
  }
  function isPopOpen(el) { return curPop === el; }

  function toast(text, o) {
    o = o || {};
    const t = $('#toast');
    t.innerHTML = icon(o.icon || 'check') + '<span></span>' + (o.undo ? '<button class="undo">撤销</button>' : '');
    $('span', t).textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), o.undo ? 3800 : 1700);
    const u = $('.undo', t);
    if (u) u.onclick = () => { t.classList.remove('show'); o.undo(); };
  }

  /* 底部面板（可拖拽关闭） */
  function openSheet() { $('#sheet').classList.add('open'); $('#sheetScrim').classList.add('show'); haptic(6); }
  function closeSheet() { $('#sheet').classList.remove('open'); $('#sheetScrim').classList.remove('show'); }
  /* 用量面板：数字滚动 + 上下文进度环 */
  const fmtInt = n => Math.round(n).toLocaleString('en-US');
  function tweenNum(el, to, fmt, dur, delay) {
    if (!el) return;
    const t0 = performance.now() + (delay || 0);
    (function step(now) {
      const k = Math.min(1, Math.max(0, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(to * e);
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  function openUsage(d) {
    const set = (id, v) => { const n = $('#' + id); if (n) n.textContent = v; };
    set('usSub', '按「' + (d.peak ? '高峰' : '空闲') + '时段」价格计算 · ' + d.model);
    set('usInPrice', d.inPrice + ' 元 / 百万 tokens'); set('usOutPrice', d.outPrice + ' 元 / 百万 tokens');
    set('usHitPrice', d.hit + ' 元 / 百万 tokens');
    $('#usSearch').hidden = !d.search;
    set('usCtx', '截至本轮，对话长度已用 ' + d.ctxPct + '%');
    set('usCtxSub', '已用 ' + fmtInt(d.ctxTok) + ' / ' + fmtInt(d.ctxMax) + ' tokens');
    $('#usage').classList.add('open'); $('#usageScrim').classList.add('show'); haptic(6);
    tweenNum($('#usTotal'), d.total, v => v.toFixed(6), 900, 0);
    tweenNum($('#usInTok'), d.inTok, v => fmtInt(v) + ' tokens', 620, 80);
    tweenNum($('#usOutTok'), d.outTok, v => fmtInt(v) + ' tokens', 620, 130);
    tweenNum($('#usInCost'), d.inCost, v => v.toFixed(6) + ' 元', 760, 170);
    tweenNum($('#usOutCost'), d.outCost, v => v.toFixed(6) + ' 元', 760, 220);
    const ring = $('#usRing'), C = 94.25;
    ring.style.transition = 'none'; ring.style.strokeDashoffset = C;
    requestAnimationFrame(() => requestAnimationFrame(() => { ring.style.transition = ''; ring.style.strokeDashoffset = C * (1 - Math.min(1, d.ctxTok / d.ctxMax)); }));
  }
  function closeUsage() { $('#usage').classList.remove('open'); $('#usageScrim').classList.remove('show'); }
  /* 联网搜索的参考来源面板 */
  function openSources(list, hi) {
    const box = $('#srcList'); box.innerHTML = '';
    (list || []).forEach((s, i) => {
      const n = document.createElement('div'); n.className = 'src-item'; n.style.setProperty('--i', i);
      n.innerHTML = '<i class="fav"></i><div><b></b><span></span><p></p></div>';
      const f = $('.fav', n); f.style.background = s.color || '#8A8F9C'; f.textContent = (s.site || '?').charAt(0);
      $('b', n).textContent = s.title; $('span', n).textContent = (s.site || '') + ' · ' + (s.host || ''); $('p', n).textContent = s.snippet || '';
      if (hi && hi === i + 1) n.classList.add('hi');
      box.appendChild(n);
    });
    $('#srcs').classList.add('open'); $('#srcScrim').classList.add('show'); haptic(6);
    if (hi) { const t = box.children[hi - 1]; if (t) setTimeout(() => t.scrollIntoView({ block: 'nearest' }), 60); }
  }
  function closeSources() { $('#srcs').classList.remove('open'); $('#srcScrim').classList.remove('show'); }
  function bindSheetDrag(sel, close) {
    const sh = $(sel || '#sheet'), closeFn = close || closeSheet; let sy = 0, dy = 0, on = false;
    const start = e => { if (e.target.closest('button,.seg3,.switch')) return; on = true; sy = e.clientY; dy = 0; sh.style.transition = 'none'; };
    const move = e => { if (!on) return; dy = Math.max(0, e.clientY - sy); sh.style.transform = 'translateY(' + dy + 'px)'; };
    const end = () => {
      if (!on) return; on = false; sh.style.transition = ''; sh.style.transform = '';
      if (dy > 90) closeFn();
    };
    sh.addEventListener('pointerdown', start);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  /* 图片查看器：从缩略图位置放大 */
  function viewImage(src, fromEl) {
    const v = $('#viewer'), img = $('img', v);
    img.src = src; v.classList.add('show');
    if (fromEl) {
      const r = fromEl.getBoundingClientRect();
      requestAnimationFrame(() => {
        const w = img.offsetWidth, h = img.offsetHeight;
        if (!w || !h) return;
        const sx = r.width / w, sy = r.height / h;
        const dx = r.left + r.width / 2 - (innerWidth / 2), dy = r.top + r.height / 2 - (innerHeight / 2);
        img.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')', borderRadius: '18px', opacity: .7 },
          { transform: 'none', borderRadius: '20px', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,1,.3,1)' });
      });
    }
  }
  function closeViewer() {
    const v = $('#viewer'), img = $('img', v);
    const a = img.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.7)', opacity: 0 }], { duration: 240, easing: 'cubic-bezier(.6,0,.9,.2)' });
    a.onfinish = () => { v.classList.remove('show'); img.removeAttribute('src'); };
  }

  async function copyText(text, okMsg) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) {}
      ta.remove();
    }
    toast(ok ? (okMsg || '已复制') : '复制失败', { icon: ok ? 'check' : 'x' });
    return ok;
  }
  return { openPop, closePop, isPopOpen, toast, openSheet, closeSheet, openUsage, closeUsage, openSources, closeSources, bindSheetDrag, viewImage, closeViewer, copyText, fmtInt, tweenNum };
})();

/* ============================================================
   06 主题 / 侧边栏 / 输入栏
   ============================================================ */
const App = (() => {
  const app = () => $('#app');

  /* ---------- 主题：圆形揭示切换 ---------- */
  function setTheme(t, origin) {
    if (t === state.theme) return;
    state.theme = t; store.set('theme', t);
    const root = document.documentElement;
    const apply = () => {
      root.setAttribute('data-theme', t);
      const mt = $('#metaTheme'); if (mt) mt.content = t === 'dark' ? '#0E0F12' : '#FBFBFD';
      syncThemeUI(); Neon.theme(t); Orb.theme(t); Neon.redraw();
    };
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    /* 个人中心 / 关于页是整屏浮层，整页 View Transition 会连侧边栏一起截取、卡片错位；改用纯色遮罩淡入淡出 */
    const pageOpen = !!document.querySelector('#me.open, #about.open');
    /* 切换期间暂停霓虹、关掉毛玻璃与常驻动画：这三项是手机上掉帧的主要来源 */
    root.classList.add('theme-moving'); Neon.pause(true);
    const done = () => { root.classList.remove('theme-moving'); Neon.pause(!!document.querySelector('#me.open')); };
    if (document.startViewTransition && !reduce && !pageOpen) {
      try {
        const vt = document.startViewTransition(apply);
        vt.ready.then(() => {
          const r = (origin || $('#btnTheme')).getBoundingClientRect();
          const x = r.left + r.width / 2, y = r.top + r.height / 2;
          const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
          root.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + R + 'px at ' + x + 'px ' + y + 'px)'] },
            { duration: 620, easing: 'cubic-bezier(.3,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
        }).catch(() => {});
        vt.finished.then(done, done);
        return;
      } catch (e) {}
    }
    /* 兜底：浏览器不支持 View Transitions 时，用一层纯色遮罩淡入淡出，把瞬切藏在遮罩后面 */
    const veil = document.createElement('div'); veil.className = 'theme-veil';
    veil.style.background = t === 'dark' ? 'radial-gradient(120% 80% at 50% 0%, #1B1731 0%, #0E0F12 62%)' : 'radial-gradient(120% 80% at 50% 0%, #F3EEFF 0%, #FBFBFD 62%)';
    document.body.appendChild(veil);
    const a = veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out', fill: 'forwards' });
    a.onfinish = () => {
      apply();
      requestAnimationFrame(() => {
        const b = veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in-out', fill: 'forwards' });
        b.onfinish = () => { veil.remove(); done(); };
      });
    };
  }
  function syncThemeUI() {
    const dark = state.theme === 'dark', label = dark ? '深色' : '浅色';
    const tl = $('#themeLabel'); if (tl) tl.textContent = label;
    const ml = $('#moreTheme'); if (ml) ml.textContent = label;
    const ic = $('#themeIcon'); if (ic) ic.innerHTML = icon(dark ? 'moon' : 'sun');
    $$('#segTheme button').forEach(b => b.classList.toggle('on', b.dataset.v === state.theme));
  }

  /* ---------- 侧边栏 ---------- */
  let dockedInit = false;
  function layout() {
    const docked = innerWidth >= 1024;
    app().classList.toggle('docked', docked);
    if (docked) {
      if (!dockedInit) { dockedInit = true; const open = store.get('sbDocked', true); app().classList.toggle('sb-open', open); app().classList.toggle('sb-closed', !open); }
    } else {
      app().classList.remove('sb-closed');
      if (!dockedInit) { dockedInit = true; app().classList.remove('sb-open'); }
    }
  }
  /* 侧栏动画期间：只给少数几个元素打标记（不用祖先类，避免整棵子树重算样式与重绘） */
  const FX_SEL = '.hero-logo,.hero-title,.hero-sub,.composer-box,.glass-btn,.glass-pill,#scrollBtn,.chip,.avatar-me,.think-row,.md.streaming,.think-text.streaming,.html-live';
  function sbFx(on) {
    const a = app(), sd = $('#sidebar');
    if (on) { $$(FX_SEL, a).forEach(n => n.classList.add('sp-pause')); sd.classList.add('sp-noblur'); }
    else { $$('.sp-pause', a).forEach(n => n.classList.remove('sp-pause')); sd.classList.remove('sp-noblur'); }
  }
  let sbTimer = 0;
  function setSidebar(open) {
    const a = app(), docked = a.classList.contains('docked');
    a.classList.toggle('sb-open', open);
    if (docked) { a.classList.toggle('sb-closed', !open); store.set('sbDocked', open); }
    if (open) renderSidebar();
    /* 动画期间：主区域只做 transform（合成器），暂停霓虹重绘与主区内持续动画，结束后恢复 */
    sbFx(true); Neon.pause(true); Neon.redraw();
    clearTimeout(sbTimer);
    sbTimer = setTimeout(() => { sbFx(false); Neon.pause(false); }, 700);
    setTimeout(() => haptic(6), 0);            /* 震动放到动画第一帧之后，别抢开场那一帧 */
  }
  let sbSig = '';
  function renderSidebar() {
    const q = ($('#sbSearch').value || '').trim().toLowerCase();
    const list = $('#sbList');
    const convs = state.convs.filter(c => c.messages.length && (!q || c.title.toLowerCase().includes(q) || c.messages.some(m => (m.text || '').toLowerCase().includes(q))));
    const sig = q + '\u0001' + convs.map(c => c.id + '\u0002' + c.title + '\u0002' + c.group).join('\u0003');
    const syncActive = () => $$('.sb-item', list).forEach(n => n.classList.toggle('active', n.dataset.id === state.curId));
    if (sig === sbSig && list.firstElementChild) { syncActive(); return; }   /* 内容没变：只同步选中态，展开侧栏时零重排重绘 */
    sbSig = sig;
    let html = '', lastG = '';
    convs.forEach(c => {
      if (c.group !== lastG) { html += '<div class="sb-group">' + esc(c.group) + '</div>'; lastG = c.group; }
      html += '<div class="sb-item" data-id="' + c.id + '"><span class="t"></span><button class="more" aria-label="更多">' + icon('more') + '</button></div>';
    });
    list.innerHTML = html || '<div class="sb-empty">没有找到对话</div>';
    $$('.sb-item', list).forEach(n => { $('.t', n).textContent = (state.convs.find(c => c.id === n.dataset.id) || {}).title || ''; });
    syncActive();
  }
  function renameConv(id) {
    const c = state.convs.find(x => x.id === id); if (!c) return;
    const item = $('.sb-item[data-id="' + id + '"]'); if (!item) return;
    const t = $('.t', item);
    const inp = document.createElement('input');
    inp.value = c.title;
    inp.style.cssText = 'flex:1 1 auto;min-width:0;height:30px;border-radius:9px;padding:0 8px;background:var(--surface-2);font-size:14.5px;-webkit-user-select:text;user-select:text';
    t.replaceWith(inp); inp.focus(); inp.select();
    const done = ok => {
      if (ok && inp.value.trim()) { c.title = inp.value.trim(); persist(); }
      renderSidebar();
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
    inp.addEventListener('blur', () => done(true), { once: true });
  }
  function deleteConv(id) {
    const idx = state.convs.findIndex(c => c.id === id); if (idx < 0) return;
    const c = state.convs[idx];
    state.convs.splice(idx, 1); persist();
    if (id === state.curId) newChat(true);
    renderSidebar();
    UI.toast('已删除对话', { icon: 'trash', undo: () => { state.convs.splice(idx, 0, c); persist(); renderSidebar(); } });
  }

  /* ---------- 对话数据 ---------- */
  function persist() {
    store.set('convs', state.convs.map(c => ({ id: c.id, title: c.title, group: c.group, updated: c.updated, messages: c.messages.map(m => Object.assign({}, m, { images: (m.images || []).filter(s => typeof s === 'string' && s.length < 3000) })) })));
    Cloud.touch();   /* 登录状态下同步到云端 */
  }
  function cur() { return state.convs.find(c => c.id === state.curId); }
  function groupOf(ts) { const d = (Date.now() - ts) / 86400000; return d < 1 ? '今天' : d < 2 ? '昨天' : d < 8 ? '最近 7 天' : '更早'; }

  function setTitle() { $('#titleText').textContent = MODELS[state.model].short; }
  function setHero(show) {
    const h = $('#hero');
    /* 入场动画挂在 #hero.enter 上：启动收尾时 Splash 不加这个类，改由「以 logo 为中心向两边展开」接管 */
    if (show) { h.classList.remove('hide', 'enter'); void h.offsetWidth; h.classList.add('enter'); }
    else h.classList.add('hide');
  }
  function newChat(silent) {
    if (state.generating) stopGenerate();
    const c = cur();
    if (c && c.messages.length) { c.group = groupOf(c.updated || Date.now()); }
    state.curId = null;
    clearSelection();
    Orb.unmount(true);
    const msgs = $('#msgs');
    const nodes = $$('.msg', msgs);
    if (nodes.length && !silent) {
      nodes.forEach((n, i) => { n.style.animationDelay = Math.min(i * 22, 160) + 'ms'; n.classList.add('out'); });
      setTimeout(() => { msgs.innerHTML = ''; }, 330);
    } else msgs.innerHTML = '';
    setHero(true);
    setTitle();
    if (!silent) { $('#input').focus(); haptic(8); }
    Neon.toIdle();
    renderSidebar();
  }

  /* ---------- 输入栏 ---------- */
  function autoGrow() {
    const i = $('#input'); i.style.height = 'auto'; i.style.height = Math.min(i.scrollHeight, 150) + 'px';
    syncSend();
  }
  function syncSend() {
    const has = $('#input').value.trim().length > 0 || state.attachments.length > 0;
    const b = $('#btnSend');
    b.classList.toggle('ready', has && !state.generating);
    b.classList.toggle('stop', state.generating);
    b.setAttribute('aria-label', state.generating ? '停止生成' : '发送');
  }
  function setMode(m, silent) {
    state.mode = m; store.set('mode', m);
    $('#modeChip').classList.toggle('deep', m === 'deep');
    $$('#segMode button').forEach(b => b.classList.toggle('on', b.dataset.v === m));
    if (!silent) haptic(8);
  }
  function setSearch(v, silent) {
    state.search = !!v; store.set('search', state.search);
    const c = $('#searchChip'); if (!c) return;
    c.classList.toggle('on', state.search); c.setAttribute('aria-pressed', String(state.search));
    if (!silent) haptic(8);
  }
  function setModel(k) {
    state.model = k; store.set('model', k);
    $$('#popModel .model').forEach(b => b.classList.toggle('on', b.dataset.model === k));
    setTitle();
    $('#titleText').animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.16,1,.3,1)' });
  }
  function addFiles(files) {
    const room = 4 - state.attachments.length;
    if (room <= 0) { UI.toast('最多添加 4 张图片', { icon: 'x' }); return; }
    Array.from(files).slice(0, room).forEach(f => {
      if (!f.type || !f.type.startsWith('image/')) { UI.toast('仅支持图片文件', { icon: 'x' }); return; }
      if (f.size > 12 * 1024 * 1024) { UI.toast('图片过大，请压缩后重试', { icon: 'x' }); return; }
      const r = new FileReader();
      r.onload = () => {
        /* 长边压到 1280 以内再上传：发请求更快，云端存储也更省 */
        shrinkImage(r.result, 1280, .82).then(url => {
          const a = { id: uid('img'), url: url, name: f.name };
          state.attachments.push(a);
          const row = $('#attachRow');
          const n = document.createElement('div'); n.className = 'att'; n.dataset.id = a.id;
          n.innerHTML = '<img alt=""><button aria-label="移除">' + icon('x') + '</button>';
          $('img', n).src = a.url;
          row.appendChild(n); syncSend();
        }).catch(() => UI.toast('这张图片无法处理', { icon: 'x' }));
      };
      r.readAsDataURL(f);
    });
  }
  function removeAttachment(id) {
    const n = $('.att[data-id="' + id + '"]');
    state.attachments = state.attachments.filter(a => a.id !== id);
    if (n) { const a = n.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.5)', opacity: 0 }], { duration: 220, easing: 'cubic-bezier(.6,0,.9,.2)' }); a.onfinish = () => n.remove(); }
    syncSend();
  }

  return { setTheme, syncThemeUI, layout, setSidebar, sbFx, renderSidebar, renameConv, deleteConv, persist, cur, groupOf, setTitle, setHero, newChat, autoGrow, syncSend, setMode, setModel, setSearch, addFiles, removeAttachment };
})();
/* 接入的模型：两个都支持快速回答与深度思考；short 固定为「DeepSeek」，避免手机顶栏出现省略号 */
const MODELS = {
  pro: { name: 'DeepSeek V4 Pro', short: 'DeepSeek', tag: 'Pro', id: 'deepseek-v4-pro', vision: false, search: false },
  flash: { name: 'DeepSeek V4.1-Flash', short: 'DeepSeek', tag: 'Flash', id: 'deepseek-flash', vision: true, search: true }
};
