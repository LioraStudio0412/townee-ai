
/* ============================================================
   07 聊天：消息渲染 / 发送动效 / 流式输出 / 长按菜单 / 选择文本
   ============================================================ */
const chat = $('#chat'), msgs = $('#msgs');
/* 流式速度：每秒吐字数（按真实时间推进，渲染再慢也不会拖慢吐字） */
const SPEED = { slow: 60, normal: 140, fast: 320 };

function msgNode(id) { return $('.msg[data-id="' + id + '"]', msgs); }
function findMsg(id) { const c = App.cur(); return c ? c.messages.find(m => m.id === id) : null; }
function pinned() { return chat.scrollHeight - chat.scrollTop - chat.clientHeight < 96; }
function scrollToBottom(smooth) { chat.scrollTo({ top: chat.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }); }
/* 跟随底部：用户一旦手动上滑就停止跟随，滑回底部后恢复 */
let follow = true, lastAuto = 0;
function stick() { if (!follow) return; lastAuto = chat.scrollTop = chat.scrollHeight; }
function withAlpha(color, a) { return color.replace(/rgba?\(([^)]+)\)/, (m, v) => { const p = v.split(',').map(x => x.trim()); return 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',' + a + ')'; }); }

/* ---------- 渲染 ---------- */
function renderUser(m) {
  const n = document.createElement('div');
  n.className = 'msg user'; n.dataset.id = m.id;
  const imgs = (m.images || []).length ? '<div class="imgs' + (m.images.length === 1 ? ' one' : '') + '" style="--n:' + Math.min(m.images.length, 2) + '">' + m.images.map(s => '<img alt="图片">').join('') + '</div>' : '';
  n.innerHTML = '<div class="bubble">' + imgs + (m.text ? '<span class="txt"></span>' : '') + '</div>';
  $$('img', n).forEach((img, i) => { img.src = m.images[i]; });
  if (m.text) $('.txt', n).textContent = m.text;
  return n;
}
function thinkHTML() {
  /* 深度思考：思考圆点就在思考框内、「正在思考中」的左侧 */
  return '<div class="think open thinking"><button class="think-head"><span class="think-orb">' + avatarSVG() + '</span><span class="lbl">正在思考中…</span><span class="think-time"></span>' + icon('chevronDown') + '</button>' +
    '<div class="think-body"><div class="think-inner"><div class="think-text streaming wait"></div></div></div></div>';
}
/* AI 消息：左侧只有一个小圆点标识 + 正文，无气泡、无名称、无模式标签 */
function renderAI(m) {
  const n = document.createElement('div');
  const deep = m.mode === 'deep';
  /* AI 消息：正文通栏，不保留左侧标识列；思考圆点只在思考阶段出现 */
  n.className = 'msg ai'; n.dataset.id = m.id;
  n.innerHTML = '<div class="ai-body">' +
    (deep ? thinkHTML() : '<div class="think-row"><span class="row-orb"></span><span class="st tl"></span></div>') +
    '<div class="md"></div>' +
    '<div class="ai-actions">' +
    '<button class="act" data-act="copy" aria-label="复制">' + icon('copy') + '</button>' +
    '<button class="act" data-act="regen" aria-label="重新生成">' + icon('refresh') + '</button>' +
    '<button class="act" data-act="like" aria-label="有帮助">' + icon('thumbUp') + '</button>' +
    '<button class="act" data-act="dislike" aria-label="没帮助">' + icon('thumbDown') + '</button>' +
    '<button class="act" data-act="speak" aria-label="朗读">' + icon('volume') + '</button>' +
    '<button class="act" data-act="more" aria-label="更多">' + icon('more') + '</button>' +
    '<button class="act" data-act="cost" aria-label="本轮用量">' + icon('coins') + '</button>' +
    '<span class="ai-tag" style="margin-left:auto;padding-right:4px;font-size:11px;color:var(--text-3);white-space:nowrap">内容由 AI 生成</span>' +
    '</div></div>';
  return n;
}
function paintAI(node, m, final) {
  const md = $('.md', node);
  md.__src = m.text || '';
  const html = MD.render(md.__src, { final: final });
  if (md.__html !== html) {
    /* HTML 卡片的「预览 / 代码」选择要跨重绘保留（流式期间每帧都会重画整条消息） */
    const tabs = $$('.html-card', md).map(c => { const on = $('.mini-seg .cb.on', c); return on ? on.dataset.act : 'source'; });
    md.innerHTML = html; md.__html = html;
    if (tabs.length) $$('.html-card', md).forEach((c, i) => { if (tabs[i]) showHtmlTab(c, tabs[i]); });
  }
  md.classList.toggle('streaming', !final);
}
/* KaTeX 到位后，把加载期间显示成源码的公式原地换成排版（不重绘整条消息，预览和滚动都不被打断） */
MathX.onReady(() => { $$('.md').forEach(md => MathX.upgrade(md)); });
/* HTML 卡片：默认看代码；点「预览」才现场生成 iframe，页面引用外部资源时不会一上来就卡住 */
function buildHtmlFrame(card) {
  const view = $('.html-view', card); if (!view || $('iframe', view)) return;
  const fr = document.createElement('iframe'), load = $('.html-load', view);
  fr.setAttribute('sandbox', 'allow-scripts'); fr.setAttribute('scrolling', 'auto');
  fr.setAttribute('srcdoc', $('pre', card).textContent);
  const slow = setTimeout(() => { if (load) load.innerHTML = '<i></i>预览加载较慢：页面可能引用了外部资源，可切回「代码」查看'; }, 8000);
  fr.addEventListener('load', () => { clearTimeout(slow); if (load) load.remove(); });
  view.insertBefore(fr, view.firstChild);
}
function showHtmlTab(card, tab) {
  const view = $('.html-view', card), pre = $('pre', card), pend = $('.html-pending', card);
  const ready = card.classList.contains('live'), isPreview = tab === 'preview';
  $$('.mini-seg .cb', card).forEach(b => b.classList.toggle('on', b.dataset.act === tab));
  if (isPreview && ready) buildHtmlFrame(card);
  view.classList.toggle('hidden', !(isPreview && ready));
  pend.classList.toggle('hidden', !(isPreview && !ready));
  pre.classList.toggle('hidden', isPreview);
}
/* 还原一条已完成的历史消息 */
function restoreAI(n, m) {
  paintAI(n, m, true); n.classList.add('done');
  const think = $('.think', n), row = $('.think-row', n);
  if (row) row.remove();
  if (think) {
    if (m.thinking || (m.thinkBlocks && m.thinkBlocks.length)) {
      const inner = $('.think-inner', think), searched = !!(m.search && m.search.steps && m.search.steps.length);
      if (m.thinkBlocks && m.thinkBlocks.length) {
        /* 还原思考链：文字段落与联网搜索步骤按真实顺序排列 */
        inner.innerHTML = '';
        m.thinkBlocks.forEach(b => {
          if (b.q) { const st = stepEl(b); st.classList.add('static'); inner.appendChild(st); }
          else { const tt = document.createElement('div'); tt.className = 'think-text'; tt.textContent = String(b.t || '').replace(/^\s+/, ''); inner.appendChild(tt); }
        });
      } else if (searched) {
        /* 旧格式：文字段落与联网搜索步骤交替排列 */
        inner.innerHTML = '';
        m.thinking.split('\n').filter(Boolean).forEach((seg, i) => {
          const tt = document.createElement('div'); tt.className = 'think-text'; tt.textContent = seg; inner.appendChild(tt);
          if (m.search.steps[i]) { const st = stepEl(m.search.steps[i]); st.classList.add('static'); inner.appendChild(st); }
        });
      } else { const tt = $('.think-text', think); tt.textContent = m.thinking; tt.classList.remove('streaming'); }
      $('.lbl', think).textContent = searched ? thinkLabel(m.search.steps.length) : '已深度思考';
      if (m.thinkSec) $('.think-time', think).textContent = '用时 ' + m.thinkSec + ' 秒';
    } else think.remove();
  }
  renderSources(n, m);
  if (m.stopped) addStopped(n);
  $$('.act', n).forEach(b => b.classList.toggle('on', (b.dataset.act === 'like' && m.liked === 1) || (b.dataset.act === 'dislike' && m.liked === -1)));
}
function addStopped(node) {
  if ($('.stopped', node)) return;
  const s = document.createElement('div'); s.className = 'stopped';
  s.innerHTML = icon('stopCircle') + '已停止生成';
  $('.ai-body', node).insertBefore(s, $('.ai-actions', node));
}
/* ---------- 联网搜索 / 网页抓取：思考链里的步骤 ---------- */
function shortUrl(u) { return String(u || '').replace(/^https?:\/\//, '').replace(/\/$/, '').slice(0, 46); }
function stepName(step) { return step.kind === 'read' ? '阅读链接' : step.kind === 'open' ? '打开网页' : step.kind === 'find' ? '页内查找' : '搜索'; }
function thinkLabel(n) { return n ? '已深度思考 · 联网检索 ' + n + ' 步' : '已深度思考'; }
function stepStat(step) {
  if (step.kind === 'read' || step.kind === 'open') return '已抓取';
  if (step.kind === 'find') return '已查找';
  return step.sources && step.sources.length ? '找到 ' + step.sources.length + ' 条结果' : '已搜索';
}
function stepEl(step) {
  const el = document.createElement('div'); el.className = 'tstep done';
  el.innerHTML = '<div class="ts-head"><span class="ts-ico">' + icon('globe') + '</span><span class="ts-q"></span><span class="ts-st"></span></div><div class="ts-srcs"></div>';
  $('.ts-q', el).textContent = stepName(step) + '「' + (step.kind && step.kind !== 'search' ? shortUrl(step.q) : step.q) + '」';
  $('.ts-st', el).textContent = stepStat(step);
  (step.sources || []).forEach((s, i) => {
    const p = document.createElement('div'); p.className = 'ts-src'; p.style.setProperty('--i', i);
    p.innerHTML = '<i class="fav"></i><b></b>';
    const f = $('.fav', p); f.style.background = s.color || '#8A8F9C'; f.textContent = (s.site || '?').charAt(0);
    $('b', p).textContent = s.title;
    $('.ts-srcs', el).appendChild(p);
  });
  return el;
}
async function searchStep(inner, step) {
  const el = stepEl(step);
  el.classList.remove('done'); $('.ts-st', el).textContent = step.kind === 'search' || !step.kind ? '搜索中…' : '抓取中…';
  inner.appendChild(el); stick();
  await sleep(600);
  if (state.abort) return;
  el.classList.add('done'); $('.ts-st', el).textContent = stepStat(step); stick();
  await sleep(640);
}
/* 回答下方的来源条 */
function renderSources(node, m) {
  if (!node || !m.search || !m.search.sources || !m.search.sources.length) return;
  const body = $('.ai-body', node); let box = $('.srcs', node);
  if (!box) { box = document.createElement('div'); box.className = 'srcs'; body.insertBefore(box, $('.ai-actions', node)); }
  const src = m.search.sources;
  box.innerHTML = '<button class="srcs-btn" data-act="srcs"><span class="srcs-av">' +
    src.slice(0, 4).map(s => '<i class="fav" style="background:' + (s.color || '#8A8F9C') + '">' + esc((s.site || '?').charAt(0)) + '</i>').join('') +
    '</span><span>已搜索 ' + src.length + ' 个网页</span>' + icon('chevronRight') + '</button>';
}

/* ---------- 朗读：DeepSeek 语音合成（服务端），失败时退回系统语音 ---------- */
let speakingId = null, speakTimer = 0, speakAudio = null, speakDemo = false;
function markSpeak(node, on) {
  if (!node) return;
  const b = $('.act[data-act="speak"]', node); if (!b) return;
  b.classList.toggle('on', on);
  b.innerHTML = on ? '<span class="eq"><i></i><i></i><i></i></span>' : icon('volume');
}
function stopSpeak() {
  if (window.speechSynthesis) { try { speechSynthesis.cancel(); } catch (e) {} }
  if (speakAudio) { try { speakAudio.pause(); speakAudio.removeAttribute('src'); } catch (e) {} speakAudio = null; }
  clearTimeout(speakTimer); speakDemo = false;
  if (speakingId) { markSpeak(msgNode(speakingId), false); speakingId = null; }
}
async function speak(id) {
  const m = findMsg(id), node = msgNode(id); if (!m || !node) return;
  if (speakingId === id) { stopSpeak(); return; }
  stopSpeak();
  const text = (m.text || '').replace(/[#*`|>\_~\[\]()]/g, ' ').replace(/\n+/g, '，').replace(/\s+/g, ' ').trim();
  if (!text) { UI.toast('这条回答还没有内容', { icon: 'x' }); return; }
  const done = () => { if (speakingId === id) { speakingId = null; clearTimeout(speakTimer); speakDemo = false; markSpeak(node, false); } };
  /* 服务端朗读不可用（未登录 / 网络 / 额度）时退回系统语音 */
  const demo = () => {
    if (speakingId !== id || speakDemo) return;
    speakDemo = true;
    const synth = window.speechSynthesis;
    if (!synth) { UI.toast('当前设备不支持语音朗读', { icon: 'x' }); done(); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN'; u.rate = 1.04;
    u.onend = done; u.onerror = done;
    try { synth.speak(u); } catch (e) { done(); }
  };
  speakingId = id; markSpeak(node, true);
  if (!SB.uid()) { demo(); return; }
  try {
    const r = await SB.fn('tts', { text: text.slice(0, 10000), voice: 'stella' }, { raw: true });
    if (speakingId !== id) return;                       /* 期间已切换或停止 */
    const blob = await r.blob();
    if (speakingId !== id) return;
    const url = URL.createObjectURL(blob), a = new Audio(url);
    speakAudio = a;
    a.onended = () => { URL.revokeObjectURL(url); if (speakAudio === a) speakAudio = null; done(); };
    a.onerror = () => { URL.revokeObjectURL(url); if (speakAudio === a) speakAudio = null; demo(); };
    await a.play();
  } catch (e) { if (speakingId === id) demo(); }
}

/* 快速模式：思考圆点右侧滚动显示模型正在做的事 */
function setStatus(el, text) {
  if (!el) return;
  el.textContent = text;
  el.animate([{ opacity: 0, transform: 'translateY(10px)', filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'blur(0px)' }], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' });
}
/* 霓虹升降时下方 UI 的「波动」：输入胶囊回弹 + 彩色光带沿升降方向扫过 + 顶栏轻微起伏 */
function waveComposer(dir) {
  const box = $('#composerBox'); if (!box) return;
  const up = dir === 'up', base = getComputedStyle(box).boxShadow;
  const kf = up
    ? [{ transform: 'translateY(0) scale(1)', boxShadow: base },
       { transform: 'translateY(10px) scale(.972)', boxShadow: base + ', 0 0 0 9px rgba(112,63,168,.16)', offset: .2 },
       { transform: 'translateY(-6px) scale(1.014)', boxShadow: base + ', 0 0 0 18px rgba(112,63,168,0)', offset: .5 },
       { transform: 'translateY(3px) scale(.997)', boxShadow: base, offset: .76 },
       { transform: 'translateY(0) scale(1)', boxShadow: base }]
    : [{ transform: 'translateY(0) scale(1)', boxShadow: base },
       { transform: 'translateY(-8px) scale(1.016)', boxShadow: base + ', 0 0 0 9px rgba(56,193,226,.18)', offset: .2 },
       { transform: 'translateY(5px) scale(.988)', boxShadow: base + ', 0 0 0 18px rgba(56,193,226,0)', offset: .5 },
       { transform: 'translateY(-2px) scale(1.003)', boxShadow: base, offset: .76 },
       { transform: 'translateY(0) scale(1)', boxShadow: base }];
  box.animate(kf, { duration: up ? 780 : 880, easing: 'cubic-bezier(.3,0,.3,1)' });
  const sh = $('#composerSheen');
  if (sh) { sh.classList.remove('up', 'down'); void sh.offsetWidth; sh.classList.add(up ? 'up' : 'down'); }
  const d = up ? -5 : 5;
  $$('#topbar > *').forEach((n, i) => {
    n.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(' + d + 'px)', offset: .36 }, { transform: 'translateY(0)' }],
      { duration: 640, delay: 70 + i * 45, easing: 'cubic-bezier(.3,0,.3,1)' });
  });
}
function deriveTitle(t) { return (t || '图片对话').replace(/\s+/g, ' ').slice(0, 18); }

/* ---------- 发送动效 ---------- */
function launchFx() {
  const b = $('#btnSend'), r = b.getBoundingClientRect(), main = $('#main'), m = main.getBoundingClientRect(), sc = m.width / main.offsetWidth;
  const ring = document.createElement('div'); ring.className = 'send-ring';
  ring.style.cssText = 'left:' + (r.left - m.left) / sc + 'px;top:' + (r.top - m.top) / sc + 'px;width:' + r.width / sc + 'px;height:' + r.height / sc + 'px';
  main.appendChild(ring);
  ring.animate([{ opacity: .85, transform: 'scale(.6)' }, { opacity: 0, transform: 'scale(2.5)' }], { duration: 640, easing: 'cubic-bezier(.16,1,.3,1)' }).onfinish = () => ring.remove();
  b.animate([{ transform: 'scale(.78)' }, { transform: 'scale(1.14)', offset: .45 }, { transform: 'scale(1)' }], { duration: 480, easing: 'cubic-bezier(.22,1.4,.36,1)' });
  waveComposer('up');                             /* 霓虹上升：输入栏被「推」一下 */
}
/* 输入框里的文字原地淡出：文字「离开」输入框 */
function ghostInput() {
  const input = $('#input'), text = input.value;
  if (!text) return;
  const main = $('#main'), mr = main.getBoundingClientRect(), sc = mr.width / (main.offsetWidth || 1);
  const r = input.getBoundingClientRect();
  const g = document.createElement('div'); g.className = 'input-ghost'; g.textContent = text;
  g.style.left = (r.left - mr.left) / sc + 'px'; g.style.top = (r.top - mr.top) / sc + 'px';
  g.style.width = r.width / sc + 'px'; g.style.height = r.height / sc + 'px';
  main.appendChild(g);
  g.animate([{ opacity: 1, transform: 'none', filter: 'blur(0px)' }, { opacity: 0, transform: 'translateY(-12px) scale(.94)', filter: 'blur(6px)' }],
    { duration: 240, easing: 'cubic-bezier(.4,0,.9,.4)' }).onfinish = () => g.remove();
}
/* 新消息不在视野内时，先把列表平滑推到底部，保证气泡落点可见 */
function scrollToBottomTween(ms) {
  return new Promise(res => {
    const from = chat.scrollTop, to = chat.scrollHeight - chat.clientHeight;
    if (to - from < 4) { res(); return; }
    const t0 = performance.now();
    (function step(now) {
      const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      lastAuto = chat.scrollTop = from + (to - from) * e;
      if (k < 1) requestAnimationFrame(step); else res();
    })(t0);
  });
}
/* 气泡从输入框位置升起：整块缩放 + 位移，文字不重排、不裁切；霓虹中心逐帧跟随 */
function fly(bubble) {
  return new Promise(res => {
    const main = $('#main'), mr = main.getBoundingClientRect(), sc = mr.width / (main.offsetWidth || 1);
    const to = bubble.getBoundingClientRect(), cs = getComputedStyle(bubble), tr = $('#input').getBoundingClientRect();
    const f = document.createElement('div'); f.className = 'flyer'; f.innerHTML = bubble.innerHTML;
    const end = { left: (to.left - mr.left) / sc, top: (to.top - mr.top) / sc, width: to.width / sc, height: to.height / sc };
    f.style.left = end.left + 'px'; f.style.top = end.top + 'px'; f.style.width = end.width + 'px'; f.style.height = end.height + 'px';
    f.style.padding = cs.padding; f.style.borderRadius = cs.borderRadius; f.style.backgroundColor = cs.backgroundColor;
    main.appendChild(f);
    const dx = ((tr.left + tr.width / 2) - mr.left) / sc - (end.left + end.width / 2);
    const dy = ((tr.top + tr.height / 2) - mr.top) / sc - (end.top + end.height / 2);
    let following = true;
    (function track() {
      if (!following) return;
      const r = f.getBoundingClientRect();
      if (r.height) Neon.set(clamp(1 - (r.top + r.height / 2 - mr.top) / mr.height, .04, .92), .17, 1.15, { stiff: 170, damp: 21 });
      requestAnimationFrame(track);
    })();
    const a = f.animate([
      { transform: 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(.8)', opacity: 0, boxShadow: '0 0 0 0 rgba(112,63,168,0)' },
      { transform: 'translate(' + (dx * .82).toFixed(1) + 'px,' + (dy * .78).toFixed(1) + 'px) scale(.9)', opacity: 1, boxShadow: '0 18px 46px 4px rgba(112,63,168,.30), 0 0 0 1px rgba(56,193,226,.22)', offset: .34 },
      { transform: 'none', opacity: 1, boxShadow: '0 1px 2px rgba(0,0,0,.04)' }
    ], { duration: 660, easing: 'cubic-bezier(.3,.7,.2,1.06)', fill: 'forwards' });
    const done = () => { following = false; f.remove(); res(); };
    a.onfinish = done; a.oncancel = done;
  });
}

async function send() {
  if (state.generating) return;
  if (guestGuard()) return;
  const input = $('#input'), text = input.value.trim(), images = state.attachments.map(a => a.url);
  if (!text && !images.length) return;
  let conv = App.cur();
  /* 没有当前对话时，优先复用已有的空对话，避免重复新建 */
  if (!conv) conv = state.convs.find(c => !c.messages.length) || null;
  if (!conv) { conv = { id: uid('c'), title: deriveTitle(text || '图片对话'), group: '今天', updated: Date.now(), messages: [] }; state.convs.unshift(conv); }
  state.curId = conv.id;
  stopSpeak();
  const m = { id: uid('m'), role: 'user', text: text, images: images, time: Date.now() };
  conv.messages.push(m); conv.updated = Date.now();
  ghostInput();
  input.value = ''; state.attachments = []; $('#attachRow').innerHTML = ''; App.autoGrow();
  haptic(12); launchFx();
  const first = conv.messages.length === 1;
  if (first) { App.setHero(false); App.setTitle(); }
  const node = renderUser(m); node.classList.add('pending'); msgs.appendChild(node);
  await nextFrame(); await nextFrame();
  Sfx.play();                                         /* 气泡刚发出、涟漪正在升起的这一刻就响，不等动画播完 */
  follow = true;
  if (!pinned()) await scrollToBottomTween(260);
  await fly($('.bubble', node));
  node.classList.remove('pending'); node.classList.add('landing');
  setTimeout(() => node.classList.remove('landing'), 600);
  Neon.toUpper({ stiff: 64, damp: 15 });
  /* 模式与模型一律取当前选择；Pro 不支持图片，带图时该条自动改用 Flash */
  let model = state.model;
  if (images.length && !MODELS[model].vision) { model = 'flash'; UI.toast('V4 Pro 不支持图片，本条改用 V4.1-Flash', { icon: 'image' }); }
  if (state.search && !MODELS[model].search) { model = 'flash'; UI.toast('V4 Pro 不支持联网搜索，本条改用 V4.1-Flash', { icon: 'globe' }); }
  const ai = { id: uid('m'), role: 'ai', text: '', thinking: '', mode: state.mode, model: model, search: state.search, prompt: text, images: images, variant: 0, time: Date.now() };
  conv.messages.push(ai);
  generate(conv, ai);
}

/* ---------- 流式生成 ---------- */
async function streamText(full, onUpdate, o) {
  o = o || {};
  const cps = o.cps || SPEED[state.speed] || SPEED.normal, len = full.length;
  let n = 0, last = performance.now();
  while (n < len) {
    if (state.abort) break;
    await sleep(16);
    const now = performance.now(), dt = Math.min(.25, (now - last) / 1000); last = now;
    n = Math.min(len, n + Math.max(1, Math.round(cps * dt * (0.7 + Math.random() * 0.6))));
    onUpdate(full.slice(0, n));
    const ch = full[n - 1];
    if (o.pause && (ch === '。' || ch === '\n')) await sleep(o.pause);
  }
  return n >= len;
}
/* ---------- 流式逐字显现 ----------
   模型输出再快，也按人眼跟得上的速度一个字一个字放出来：每秒 70 字起步，积压多时最多加速到 150 字/秒，绝不整段瞬现；
   重绘按 46ms 节流（每帧都重排整篇 Markdown 会把手机拖垮）。advance 收字、paint 画到界面上、gate 为真时先按住不放 */
const CPS_MIN = 70, CPS_MAX = 150, PAINT_GAP = 46;
const revealCps = (backlog, cap) => Math.max(CPS_MIN, Math.min(cap || CPS_MAX, CPS_MIN + backlog / 9));
function makeReveal(advance, paint, gateFn, capFn) {
  let pend = '', raf = 0, last = 0, lastPaint = 0, wait = null, done = false, dirty = false;
  const queue = () => { if (raf || done) return; if (!last) last = performance.now(); raf = requestAnimationFrame(tick); };
  function tick(now) {
    raf = 0; if (done) return;
    now = now || performance.now();
    const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
    if (pend && (!gateFn || gateFn())) {
      const n = Math.min(pend.length, Math.max(1, Math.round(revealCps(pend.length, capFn ? capFn() : 0) * dt)));
      advance(pend.slice(0, n)); pend = pend.slice(n); dirty = true;
    }
    if (dirty && (now - lastPaint >= PAINT_GAP || !pend)) { lastPaint = now; dirty = false; paint(); }
    if (pend) queue(); else if (wait) { const f = wait; wait = null; f(); }
  }
  return {
    push: t => { pend += t; queue(); },
    flush: () => { if (pend) { advance(pend); pend = ''; } if (raf) { cancelAnimationFrame(raf); raf = 0; } if (dirty) { dirty = false; paint(); } if (wait) { const f = wait; wait = null; f(); } },
    idle: () => new Promise(res => { if (!pend) res(); else { wait = res; queue(); } }),
    stop: () => { done = true; if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  };
}
/* ---------- 真实模型流式输出（服务端代理 DeepSeek，密钥不在前端） ---------- */
const SYSTEM_PROMPT = '你是 Townee AI，一个简洁、友好、擅长写代码与整理信息的 AI 助手。回答用 Markdown 排版，代码块标注语言；不确定的地方直接说不确定。';
/* 组装上下文：最近 20 条；图片只带最近 3 条用户消息（更早的只留文字，省流量） */
function buildMsgs(conv, m, o) {
  o = o || {};
  const idx = conv.messages.findIndex(x => x.id === m.id);
  let list = conv.messages.slice(0, idx < 0 ? conv.messages.length : idx);
  if (o.includeSelf && (m.text || '').trim()) list = list.concat([{ role: 'ai', text: m.text, images: [] }]);
  list = list.filter(x => x.role === 'user' || (x.role === 'ai' && (x.text || '').trim())).slice(-20);
  let imgLeft = 3;
  const out = list.map(x => {
    let imgs = [];
    if (x.role === 'user' && imgLeft > 0) { imgs = (x.images || []).filter(s => typeof s === 'string' && s); if (imgs.length) imgLeft--; }
    return { role: x.role === 'ai' ? 'ai' : 'user', content: x.text || '', images: imgs };
  });
  if (o.extra) out.push(o.extra);
  return [{ role: 'system', content: SYSTEM_PROMPT }].concat(out);
}
function hostColor(h) { let x = 0; for (let i = 0; i < h.length; i++) x = (x * 31 + h.charCodeAt(i)) % 360; return 'hsl(' + x + ',62%,52%)'; }
/* 解析 SSE：正文 / 思考 / 服务端联网搜索 / 引用 / 用量 */
async function streamAI(conv, m, o) {
  const res = await SB.fn('chat', { messages: buildMsgs(conv, m, o), mode: m.mode === 'deep' ? 'deep' : 'fast', search: !!o.search, model: m.model, stream: true }, { raw: true, signal: o.signal });
  if (!res || !res.body || typeof res.body.getReader !== 'function') throw new Error(SB.errMsg(res, '服务暂时不可用（' + ((res && res.status) || '网络') + '）'));
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = '';
  const line = l => {
    if (l.indexOf('data:') !== 0) return;
    const s = l.slice(5).trim();
    if (!s || s === '[DONE]') return;
    let d; try { d = JSON.parse(s); } catch (e) { return; }
    const ch = (d.choices || [])[0], dl = (ch && ch.delta) || {};
    if (dl.reasoning_content) o.onThink(dl.reasoning_content);
    if (dl.server_tool_calls) o.onTool(dl.server_tool_calls);
    if (dl.content) o.onText(dl.content);
    if (dl.annotations) o.onCite(dl.annotations);
    if (d.usage) o.onUsage(d.usage);
  };
  for (;;) {
    const r = await reader.read();
    if (r.done) break;
    buf += dec.decode(r.value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
  }
  if (buf) line(buf);
}
async function generate(conv, m, node) {
  state.generating = true; state.abort = false; App.syncSend();
  node = node || renderAI(m);
  if (!node.isConnected) msgs.appendChild(node);
  stopSpeak();
  const wantSearch = !!m.search;          /* 先记下要不要联网，生成过程中 m.search 会被清空重写 */
  m.text = ''; m.thinking = ''; m.stopped = false; m.model = m.model || state.model; m.thinkSec = 0; m.search = null; m.usage = null; m.thinkBlocks = [];
  const think = $('.think', node), row = $('.think-row', node), deep = m.mode === 'deep' && !!think;
  follow = true; stick();
  const t0 = performance.now(), ctl = new AbortController(); state.ctl = ctl;
  const blocks = m.thinkBlocks, steps = [], srcs = [];
  const inner = deep ? $('.think-inner', think) : null, st = row ? $('.st', row) : null;
  let thinkTimer = 0, seg = null, segText = '', gotText = false, gate = null, thinkDone = false, rowOut = false;

  /* 思考链、正文各一条逐字队列：思考框收尾（gate）期间正文先按住，收完再接着放 */
  let hurry = false;      /* 思考收尾时提速放完，别让正文久等 */
  const thinkRev = makeReveal(c => { segText += c; }, () => { if (seg) { seg.classList.remove('wait'); seg.textContent = segText; } followThink(); stick(); }, null, () => hurry ? 320 : 0);
  const textRev = makeReveal(c => { m.text += c; }, () => { paintAI(node, m, false); stick(); }, () => !gate);
  const closeSeg = () => { if (!seg) return; thinkRev.flush(); seg.classList.remove('streaming', 'wait'); blocks.push({ t: segText }); seg = null; segText = ''; };
  /* 思考框内部跟随：内容变长时自动滚到最新一行；用户手动上滑看前面内容时让出滚动，滑回底部后恢复 */
  let thinkFollow = true, lastThinkAuto = 0;
  const followThink = () => { if (inner && thinkFollow) lastThinkAuto = inner.scrollTop = inner.scrollHeight; };
  if (inner) {
    inner.addEventListener('scroll', () => { if (Math.abs(inner.scrollTop - lastThinkAuto) > 2) thinkFollow = inner.scrollHeight - inner.scrollTop - inner.clientHeight < 40; }, { passive: true });
    inner.addEventListener('touchmove', () => { thinkFollow = false; }, { passive: true });
  }
  const onThink = t => {
    m.thinking += t;
    if (!deep) return;
    if (!seg) {
      /* 第一段直接用思考框里预留的那一行（不然会多出一行空白）；开头空行也去掉 */
      let first = inner.querySelector(':scope > .think-text.streaming');
      if (first && first.textContent) first = null;        /* 只复用还没写过字的占位行 */
      seg = first || document.createElement('div');
      if (!first) { seg.className = 'think-text streaming'; inner.appendChild(seg); }
      seg.classList.add('wait');
      t = t.replace(/^\s+/, '');
    }
    if (!t) return;
    thinkRev.push(t.replace(/\n{3,}/g, '\n\n'));
  };
  /* 思考结束：圆点原地减速停住、换成静态圆点，思考框收起 */
  const endThink = async () => {
    if (!deep || thinkDone) return;
    thinkDone = true; clearInterval(thinkTimer);
    /* 思考链还没逐字放完就先放完（最多再等 3 秒），不把剩下的一整段「啪」地倒出来 */
    hurry = true;
    await Promise.race([thinkRev.idle(), sleep(5000)]);
    closeSeg();
    const blank = inner && inner.querySelector(':scope > .think-text'); if (blank && !blank.textContent) blank.remove();
    const sec = Math.max(1, Math.round((performance.now() - t0) / 1000));
    m.thinkSec = sec;
    think.classList.remove('thinking');
    $('.lbl', think).textContent = state.abort ? '思考已中断' : thinkLabel(steps.length);
    $('.think-time', think).textContent = '用时 ' + sec + ' 秒';
    await Orb.settle(520);
    if (!state.abort) { think.classList.remove('open'); await sleep(340); }
  };
  const outRow = () => { if (row && !rowOut) { rowOut = true; row.classList.add('out'); Orb.settle(260); } };

  if (deep) {
    Orb.mount($('.think-orb', think));
    const tm = $('.think-time', think);
    thinkTimer = setInterval(() => { tm.textContent = Math.max(1, Math.round((performance.now() - t0) / 1000)) + ' 秒'; }, 250);
  } else if (row) {
    Orb.mount($('.row-orb', row));
    setStatus(st, (m.images && m.images.length) ? '识别图片' : '解析指令');
  }

  try {
    await streamAI(conv, m, {
      signal: ctl.signal,
      search: wantSearch,
      onThink: onThink,
      onTool(calls) {
        (calls || []).forEach(c => {
          if (c.reasoning_content) { closeSeg(); onThink(c.reasoning_content); closeSeg(); }
          ((c.calls || [])).forEach(call => {
            const a = call.action || call.input || {}, kind = String(a.action || a.type || call.kind || '');
            const add = step => {
              steps.push(step); blocks.push(step);
              if (deep) { closeSeg(); searchStep(inner, step); followThink(); stick(); }
              else if (st && !rowOut) setStatus(st, step.kind === 'search' || !step.kind ? '联网搜索中…' : '正在抓取网页…');
            };
            const qs = a.queries || [];
            if (qs.length) { qs.forEach(q => add({ q: q, kind: 'search', sources: [] })); return; }
            if (kind === 'read_link' || call.type === 'deepseek_read_url' || call.name === 'deepseek_read_url') { if (a.url) add({ q: a.url, kind: 'read', url: a.url, sources: [] }); return; }
            if (kind === 'open_page') { if (a.url) add({ q: a.url, kind: 'open', url: a.url, sources: [] }); return; }
            if (kind === 'find_in_page') { if (a.url) add({ q: a.url, kind: 'find', url: a.url, pattern: a.pattern || '', sources: [] }); return; }
          });
        });
      },
      onCite(list) {
        (list || []).forEach(a => {
          const c = a.url_citation || a; if (!c || !c.url) return;
          const url = String(c.url).replace(/#\d+$/, '');
          if (srcs.some(s => s.url === url)) return;
          let host = ''; try { host = new URL(url).hostname.replace(/^www\./, ''); } catch (e) {}
          const parts = host.split('.');
          srcs.push({ url: url, title: String(c.title || host || '网页').replace(/\s*#\d+$/, ''), site: parts.length >= 2 ? parts[parts.length - 2] : (host || '网页'), host: host, color: hostColor(host), snippet: '' });
        });
      },
      onText(t) {
        textRev.push(t);
        if (!gotText) {
          gotText = true;
          if (deep) gate = endThink().then(() => { gate = null; });
          else outRow();
        }
      },
      onUsage(u) { m.usage = u; }
    });
  } catch (e) {
    textRev.flush();
    if (!state.abort) {
      const msg = String((e && e.message) || e) || '生成失败';
      UI.toast(msg, { icon: 'x' });
      if (!m.text) m.text = '生成失败：' + msg;
    }
  }
  if (state.abort) textRev.flush();       /* 手动停止：剩下的字直接放完，不再慢慢放 */
  if (gate) { try { await gate; } catch (e) {} }
  await textRev.idle();
  await endThink();
  outRow();
  textRev.stop(); thinkRev.stop();        /* 收尾：停掉还在排队的重绘，交给最终渲染 */
  if (steps.length || srcs.length) m.search = { steps: steps, sources: srcs };
  if (state.abort) m.stopped = true;
  finishGeneration(conv, m, node, t0);
}
function finishGeneration(conv, m, node, t0) {
  paintAI(node, m, true);
  node.classList.add('done');
  renderSources(node, m);
  Orb.unmount();
  if (state.abort) { m.stopped = true; addStopped(node); }
  m.dur = '用时 ' + ((performance.now() - t0) / 1000).toFixed(1) + ' 秒';
  state.generating = false; state.abort = false; state.ctl = null; App.syncSend();
  conv.updated = Date.now(); conv.group = App.groupOf(conv.updated);
  App.persist(); App.renderSidebar();
  Neon.toIdle({ stiff: 300, damp: 34 });           /* 回复完成：霓虹快速下沉 */
  waveComposer('down');                           /* 输入栏随霓虹回落轻轻一沉 */
  setTimeout(() => { if (!pinned()) $('#scrollBtn').classList.add('show'); }, 60);
}
function stopGenerate() {
  if (!state.generating || state.abort) return;
  state.abort = true;
  if (state.ctl) { try { state.ctl.abort(); } catch (e) {} }
  haptic(10);
}

/* ---------- 重新生成 / 继续生成 ---------- */
function regenerate(id) {
  if (state.generating) { UI.toast('正在生成中，请先停止'); return; }
  const c = App.cur(); if (!c) return;
  const idx = c.messages.findIndex(m => m.id === id); if (idx < 0) return;
  const old = c.messages[idx], imgs = old.images || [];
  /* 重新生成：模式 / 模型 / 联网搜索一律跟随当前选择，不沿用旧消息的设置 */
  let model = state.model;
  if (imgs.length && !MODELS[model].vision) model = 'flash';
  const m = Object.assign({}, old, { id: uid('m'), text: '', thinking: '', stopped: false, liked: 0, mode: state.mode, model: model, search: state.search, variant: (old.variant || 0) + 1, time: Date.now() });
  c.messages[idx] = m;
  const oldNode = msgNode(id), node = renderAI(m);
  if (oldNode) { Orb.unmount(true); oldNode.replaceWith(node); }
  else {
    /* 旧节点缺失时插回原来的位置，绝不追加到末尾、也绝不新建对话 */
    const next = c.messages[idx + 1], nextNode = next ? msgNode(next.id) : null;
    if (nextNode) nextNode.parentNode.insertBefore(node, nextNode); else msgs.appendChild(node);
  }
  follow = true;
  Neon.toUpper({ stiff: 64, damp: 15 }); waveComposer('up');
  generate(c, m, node);
}
async function continueGenerate(id) {
  if (state.generating) { UI.toast('正在生成中，请先停止'); return; }
  const c = App.cur(), m = findMsg(id); if (!c || !m) return;
  const node = msgNode(id); if (!node) return;
  state.generating = true; state.abort = false; App.syncSend();
  node.classList.remove('done');
  Neon.toUpper({ stiff: 64, damp: 15 }); waveComposer('up');
  const t0 = performance.now(), ctl = new AbortController(); state.ctl = ctl;
  follow = true;
  const cRev = makeReveal(c => { m.text += c; }, () => { paintAI(node, m, false); stick(); });
  try {
    await streamAI(c, m, {
      signal: ctl.signal,
      includeSelf: true,
      extra: { role: 'user', content: '请接着上面的回答继续往下写，不要重复已经写过的内容。', images: [] },
      onThink() {}, onTool() {}, onCite() {},
      onUsage(u) { m.usage = u; },
      onText(t) { cRev.push(t); }
    });
  } catch (e) {
    cRev.flush();
    if (!state.abort) UI.toast(String((e && e.message) || e) || '生成失败', { icon: 'x' });
  }
  if (state.abort) cRev.flush(); else await cRev.idle();
  cRev.stop();
  finishGeneration(c, m, node, t0);
}

/* ---------- 编辑 / 删除 ---------- */
function editMessage(id) {
  const m = findMsg(id), node = msgNode(id); if (!m || !node) return;
  const bubble = $('.bubble', node); if (!bubble) return;
  const box = document.createElement('div'); box.className = 'edit-box';
  box.innerHTML = '<textarea></textarea><div class="edit-btns"><button class="pill ghost" data-a="cancel">取消</button><button class="pill pri" data-a="ok">完成</button></div>';
  const ta = $('textarea', box); ta.value = m.text || '';
  bubble.style.display = 'none'; node.appendChild(box);
  const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 220) + 'px'; };
  grow(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  ta.addEventListener('input', grow);
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) box.querySelector('[data-a="ok"]').click(); if (e.key === 'Escape') box.querySelector('[data-a="cancel"]').click(); });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'cancel') { box.remove(); bubble.style.display = ''; return; }
    const v = ta.value.trim(); if (!v) { UI.toast('内容不能为空', { icon: 'x' }); return; }
    m.text = v; m.time = Date.now();
    const fresh = renderUser(m); node.replaceWith(fresh);
    /* 移除该消息之后的全部回复，并重新回答 */
    const c = App.cur(), idx = c.messages.findIndex(x => x.id === id);
    const removed = c.messages.splice(idx + 1);
    removed.forEach(x => { const n = msgNode(x.id); if (n) { n.classList.add('out'); setTimeout(() => n.remove(), 320); } });
    Orb.unmount(true);
    App.persist(); haptic(8);
    const imgs = m.images || []; let model = state.model;
    if (imgs.length && !MODELS[model].vision) model = 'flash';
    const ai = { id: uid('m'), role: 'ai', text: '', thinking: '', mode: state.mode, model: model, search: state.search, prompt: v, images: m.images, variant: 0, time: Date.now() };
    c.messages.push(ai);
    setTimeout(() => { Neon.toUpper({ stiff: 64, damp: 15 }); waveComposer('up'); generate(c, ai); }, 340);
  });
}
function deleteMessage(id) {
  const c = App.cur(), node = msgNode(id); if (!c || !node) return;
  const idx = c.messages.findIndex(m => m.id === id); if (idx < 0) return;
  const m = c.messages[idx];
  if (Orb.host && node.contains(Orb.host)) Orb.unmount(true);
  c.messages.splice(idx, 1); App.persist();
  node.classList.add('out');
  setTimeout(() => { node.remove(); if (!c.messages.length) { App.setHero(true); } }, 320);
  UI.toast('已删除', { icon: 'trash', undo: () => {
    c.messages.splice(idx, 0, m); App.persist();
    let n;
    if (m.role === 'user') n = renderUser(m);
    else { n = renderAI(m); restoreAI(n, m); }
    const ref = msgs.children[idx];
    if (ref) msgs.insertBefore(n, ref); else msgs.appendChild(n);
    if (c.messages.length) App.setHero(false);
  } });
}

/* ---------- 长按菜单 ---------- */
const lp = { t: 0, x: 0, y: 0, fired: false };
function openCtx(id, x, y) {
  const m = findMsg(id); if (!m) return;
  const isUser = m.role === 'user', ctx = $('#ctx');
  const quick = isUser ? [['copy', '复制', 'copy'], ['select', '选择文本', 'textSelect'], ['edit', '编辑', 'edit']]
    : [['copy', '复制', 'copy'], ['select', '选择文本', 'textSelect'], ['regen', '重新生成', 'refresh']];
  ctx.dataset.id = id;
  ctx.innerHTML = '<div class="ctx-head">' + icon(isUser ? 'edit' : 'sparkle') + '<b></b></div>' +
    '<div class="ctx-quick">' + quick.map((q, i) => '<button data-act="' + q[0] + '" style="--i:' + i + '">' + icon(q[2]) + '<span>' + q[1] + '</span></button>').join('') + '</div>' +
    (isUser ? '<button class="pop-item" data-act="quote" style="--i:3">' + icon('branch') + '<span>引用并追问</span></button>'
      : '<button class="pop-item" data-act="continue" style="--i:3">' + icon('play') + '<span>继续生成</span></button><button class="pop-item" data-act="read" style="--i:4">' + icon('volume') + '<span>朗读</span></button>') +
    '<div class="pop-sep" style="--i:5"></div><button class="pop-item danger" data-act="delete" style="--i:6">' + icon('trash') + '<span>删除</span></button>';
  $('.ctx-head b', ctx).textContent = isUser ? (m.text || '图片').slice(0, 22) : 'Townee 的回答';
  UI.openPop(ctx, { x: x, y: y, gap: 16 });
}
function ctxAct(act, id) {
  const m = findMsg(id); if (!m) return;
  if (act === 'copy') UI.copyText(m.text || '');
  else if (act === 'select') enterSelection(id);
  else if (act === 'edit') editMessage(id);
  else if (act === 'regen') regenerate(id);
  else if (act === 'continue') continueGenerate(id);
  else if (act === 'delete') deleteMessage(id);
  else if (act === 'quote') {
    const i = $('#input'); i.value = '> ' + (m.text || '').replace(/\n/g, ' ').slice(0, 60) + '\n\n'; App.autoGrow(); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  } else if (act === 'read') speak(id);
}
function bindLongPress(root) {
  const cancel = () => { clearTimeout(lp.t); lp.t = 0; $$('.msg.pressing', msgs).forEach(n => n.classList.remove('pressing')); };
  root.addEventListener('pointerdown', e => {
    if (e.button) return;
    const msg = e.target.closest('.msg'); if (!msg) return;
    if (e.target.closest('button, a, .code-card, .think-head, textarea, input, .imgs')) return;
    lp.x = e.clientX; lp.y = e.clientY; lp.fired = false;
    msg.classList.add('pressing');
    clearTimeout(lp.t);
    lp.t = setTimeout(() => { lp.t = 0; lp.fired = true; msg.classList.remove('pressing'); haptic(14); openCtx(msg.dataset.id, lp.x, lp.y); }, 460);
  });
  root.addEventListener('pointermove', e => { if (lp.t && (Math.abs(e.clientX - lp.x) > 10 || Math.abs(e.clientY - lp.y) > 10)) cancel(); }, { passive: true });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => root.addEventListener(ev, cancel, true));
  root.addEventListener('contextmenu', e => {
    const msg = e.target.closest('.msg');
    if (msg && !e.target.closest('.code-card')) { e.preventDefault(); cancel(); openCtx(msg.dataset.id, e.clientX, e.clientY); }
  });
}

/* ---------- 选择文本模式 ---------- */
function updateSelInfo() {
  const t = String(getSelection() || '');
  $('#selInfo').textContent = t ? '已选择 ' + t.length + ' 字' : '拖动调整选区';
  $('#selCopy').disabled = !t;
}
function enterSelection(id) {
  const node = msgNode(id); if (!node) return;
  clearSelection();
  state.selecting = id;
  $('#app').classList.add('selecting'); $('#selBar').classList.add('show');
  node.classList.add('selectable');
  const target = $('.bubble .txt', node) || $('.md', node) || node;
  try { const r = document.createRange(); r.selectNodeContents(target); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {}
  updateSelInfo();
}
function clearSelection() {
  if (state.selecting) { const n = msgNode(state.selecting); if (n) n.classList.remove('selectable'); }
  state.selecting = null;
  try { getSelection().removeAllRanges(); } catch (e) {}
  $('#app').classList.remove('selecting'); $('#selBar').classList.remove('show');
}

/* ---------- 消息内交互：图片 / 代码卡片 / 思考折叠 / 操作栏 ---------- */
function codeAct(btn) {
  const card = btn.closest('.code-card'); if (!card) return;
  const act = btn.dataset.act, pre = $('pre', card);
  if (act === 'copy') {
    UI.copyText(pre.textContent);
    const old = btn.innerHTML; btn.innerHTML = icon('check') + '已复制';
    setTimeout(() => { btn.innerHTML = old; }, 1200);
  } else if (act === 'run') {
    const out = $('.code-out', card); if (!out) return;
    out.hidden = false;
    out.innerHTML = '<b>提示</b><span>在线运行即将上线，可以先复制到本地运行。</span>';
    out.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)' });
  } else if (act === 'preview' || act === 'source') {
    showHtmlTab(card, act);
  }
}
function aiAct(btn) {
  const node = btn.closest('.msg'); if (!node) return;
  const id = node.dataset.id, m = findMsg(id), act = btn.dataset.act;
  if (!m) return;
  if (act === 'copy') { UI.copyText(m.text || ''); const old = btn.innerHTML; btn.innerHTML = icon('check'); setTimeout(() => { btn.innerHTML = old; }, 1200); }
  else if (act === 'regen') regenerate(id);
  else if (act === 'like' || act === 'dislike') {
    const v = act === 'like' ? 1 : -1;
    m.liked = m.liked === v ? 0 : v;
    $$('.act', node).forEach(b => b.classList.toggle('on', (b.dataset.act === 'like' && m.liked === 1) || (b.dataset.act === 'dislike' && m.liked === -1)));
    haptic(8);
    if (m.liked) UI.toast('感谢反馈', { icon: m.liked === 1 ? 'thumbUp' : 'thumbDown' });
    App.persist();
  } else if (act === 'more') { const r = btn.getBoundingClientRect(); openCtx(id, r.left + r.width / 2, r.top); }
  else if (act === 'cost') openUsage(id);
  else if (act === 'speak') speak(id);
  else if (act === 'srcs') { if (m.search && m.search.sources) UI.openSources(m.search.sources); }
}

/* ---------- 本轮用量（演示数据：按本地字数估算 token） ---------- */
function estTokens(t) {
  t = t || ''; let n = 0;
  for (const ch of t) n += ch.charCodeAt(0) > 0x2E80 ? 0.7 : 0.25;
  return Math.max(1, Math.round(n));
}
/* DeepSeek 官方定价（元 / 百万 tokens，空闲时段；高峰时段为其 2 倍） */
const PRICE = {
  pro: { in: 4.5, out: 13.5, hit: 0.15, ctx: 1000000 },
  flash: { in: 1, out: 4, hit: 0.02, ctx: 1000000 }
};
/* 高峰时段：北京时间工作日 9:00–12:00、14:00–18:00（法定节假日除外，此处未接入节假日表） */
function isPeak() {
  const d = new Date(Date.now() + 28800000), wd = d.getUTCDay(), h = d.getUTCHours() + d.getUTCMinutes() / 60;
  return wd >= 1 && wd <= 5 && ((h >= 9 && h < 12) || (h >= 14 && h < 18));
}
function usageOf(conv, m) {
  const p = PRICE[m.model] || PRICE.pro, idx = conv.messages.findIndex(x => x.id === m.id), k = isPeak() ? 2 : 1, u = m.usage;
  let inTok, outTok, hitTok = 0, ctxTok;
  if (u && u.prompt_tokens) {
    /* 服务端返回的真实用量 */
    inTok = u.prompt_tokens; outTok = u.completion_tokens || 0;
    hitTok = u.prompt_cache_hit_tokens || (u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) || 0;
    ctxTok = inTok + outTok;
  } else {
    /* 没有真实用量时按本地字数估算 */
    const imgTok = x => (x.images ? x.images.length * 1200 : 0);
    ctxTok = 0;
    conv.messages.slice(0, idx + 1).forEach(x => { ctxTok += x.role === 'user' ? estTokens(x.text) + imgTok(x) : estTokens(x.text) + estTokens(x.thinking); });
    inTok = estTokens(m.prompt) + imgTok(m); outTok = estTokens(m.text) + estTokens(m.thinking);
  }
  const inCost = ((inTok - hitTok) * p.in + hitTok * p.hit) / 1e6 * k, outCost = outTok / 1e6 * p.out * k, pct = ctxTok / p.ctx * 100;
  return { model: (MODELS[m.model] || MODELS.pro).name, peak: k === 2, inPrice: p.in * k, outPrice: p.out * k, hit: p.hit * k, inTok, outTok, inCost, outCost, total: inCost + outCost,
    search: !!m.search,
    ctxTok, ctxMax: p.ctx, ctxPct: pct < 0.01 ? '<0.01' : pct < 1 ? pct.toFixed(2) : pct < 10 ? pct.toFixed(1) : String(Math.round(pct)) };
}
function openUsage(id) { const c = App.cur(), m = findMsg(id); if (c && m) UI.openUsage(usageOf(c, m)); }

/* ============================================================
   个人中心：资料卡 / 霓虹会员卡（翻转看用量）/ 关于 / 文档 / 头像
   ============================================================ */
let passFlipped = false;
function meId() { let id = store.get('meId', ''); if (!id) { id = Math.random().toString(36).slice(2, 8).toUpperCase(); store.set('meId', id); } return id; }
function meUser() { const name = (store.get('meName', '') || ME_DEFAULT.name).trim() || ME_DEFAULT.name; return { name: name, initial: name.charAt(0), plan: ME_DEFAULT.plan, id: meId() }; }
function mePlan() { return 'free'; }   /* 套餐暂未接后端：统一 Free 版 */
function meAvatar() { return store.get('meAvatar', '') || ''; }
function avatarHTML() { const a = meAvatar(); return a ? '<img src="' + SB.av(a) + '" alt="" data-av>' : esc(meUser().initial); }
function syncMeUser() {
  const u = meUser(), b = $('.sb-user .n b'), a = $('.sb-user .avatar-me'), p = $('.sb-user .n span');
  const guest = !Auth.isIn();
  if (b) b.textContent = guest ? '未登录' : u.name;
  if (a) { a.setAttribute('data-fb', guest ? icon('user') : esc(u.initial)); a.innerHTML = guest ? icon('user') : avatarHTML(); }
  if (p) p.textContent = guest ? '访客模式 · 点击登录' : 'Free 版';
}
function msgTok(m) {
  const u = m.usage;
  if (u && u.prompt_tokens) return (u.prompt_tokens || 0) + (u.completion_tokens || 0);
  return m.role === 'user' ? estTokens(m.text) + (m.images ? m.images.length * 1200 : 0) : estTokens(m.text) + estTokens(m.thinking);
}
function msgCost(m, k) {
  const p = PRICE[m.model] || PRICE.pro, u = m.usage;
  if (u && u.prompt_tokens) {
    const hit = u.prompt_cache_hit_tokens || 0;
    return (((u.prompt_tokens - hit) * p.in + hit * p.hit) / 1e6 + (u.completion_tokens || 0) / 1e6 * p.out) * k;
  }
  return (estTokens(m.prompt) / 1e6 * p.in + (estTokens(m.text) + estTokens(m.thinking)) / 1e6 * p.out) * k;
}
function meStats() {
  const now = Date.now(), day = 86400000, k = isPeak() ? 2 : 1, days = [], byModel = { pro: 0, flash: 0 };
  const key = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  for (let i = 6; i >= 0; i--) { const d = new Date(now - i * day); days.push({ key: key(d), label: (d.getMonth() + 1) + '/' + d.getDate(), tok: 0 }); }
  let tok = 0, cost = 0, msgs = 0;
  state.convs.forEach(c => (c.messages || []).forEach(m => {
    msgs++;
    const tk = msgTok(m);
    tok += tk;
    const row = days.find(x => x.key === key(new Date(m.time || c.updated || now))); if (row) row.tok += tk;
    if (m.role === 'ai') {
      const mk = m.model === 'flash' ? 'flash' : 'pro';
      byModel[mk] += tk;
      cost += msgCost(m, k);
    }
  }));
  return { tok: tok, cost: cost, convs: state.convs.length, msgs: msgs, days: days, byModel: byModel, peak: k === 2 };
}
function renderMe() {
  const s = meStats(), u = meUser(), box = $('#meScroll'); if (!box) return;
  const guest = !Auth.isIn();
  const max = Math.max(1, ...s.days.map(d => d.tok)), sum = Math.max(1, s.byModel.pro + s.byModel.flash), pPro = Math.round(s.byModel.pro / sum * 100);
  box.innerHTML =
    '<section class="me-card me-profile">' +
      '<button class="me-av" data-me="avatar" aria-label="更换头像"><span class="avatar-me lg" data-fb="' + esc(meUser().initial) + '">' + avatarHTML() + '</span><span class="cam">' + icon('camera') + '</span></button>' +
      '<div class="me-id"><b id="meName">' + esc(guest ? '未登录' : u.name) + '</b><span class="me-plan">' + (guest ? '访客模式' : 'Free 版') + '</span><em>' + (guest ? '登录后同步云端数据' : 'ID ' + u.id) + '</em></div>' +
      '<button class="me-edit" data-me="edit">编辑</button>' +
    '</section>' +
    /* 会员卡：只有 Free 版；点一下翻到背面看用量（背面不再有 Pro 演示开关） */
    '<div class="pass-wrap"><div class="pass' + (passFlipped ? ' flipped' : '') + '" id="pass" role="button" tabindex="0" aria-label="会员卡，点击翻转查看用量">' +
      '<div class="pass-inner">' +
        '<div class="pass-face front">' +
          '<div class="pass-top"><span class="pass-brand">TOWNEE PASS</span><span class="pass-badge">FREE</span></div>' +
          '<div class="pass-name">Free 版</div>' +
          '<div class="pass-sub">V4.1-Flash · 快速 / 深度思考 / 联网搜索</div>' +
          '<div class="pass-foot"><span>累计已用 ' + UI.fmtInt(s.tok) + ' tokens</span><span class="pass-flip">' + icon('refresh') + '点击翻转看用量</span></div>' +
        '</div>' +
        '<div class="pass-face back">' +
          '<div class="pass-top"><span class="pass-back-title">用量概览 · ' + (s.peak ? '高峰' : '空闲') + '时段计价</span></div>' +
          '<div class="pass-stats"><div><b>' + UI.fmtInt(s.tok) + '</b><span>tokens</span></div><div><b>¥' + s.cost.toFixed(3) + '</b><span>花费</span></div><div><b>' + s.convs + '</b><span>对话</span></div><div><b>' + s.msgs + '</b><span>消息</span></div></div>' +
          '<div class="pass-chart">' + s.days.map(d => '<i class="' + (d.tok && d.tok === max ? 'top' : '') + '" style="--h:' + Math.max(8, Math.round(d.tok / max * 100)) + '%"></i>').join('') + '</div>' +
          '<div class="pass-foot"><span>V4 Pro ' + pPro + '% · V4.1-Flash ' + (100 - pPro) + '%</span><span class="pass-flip">' + icon('refresh') + '翻回正面</span></div>' +
        '</div>' +
      '</div>' +
    '</div></div>' +
    '<section class="me-list me-in" style="--i:2">' +
      (guest ? '<button class="me-row" data-me="login">' + icon('user') + '<span>登录 / 注册</span><em>邮箱登录</em></button>' : '') +
      '<button class="me-row" data-me="export">' + icon('download') + '<span>导出聊天记录</span><em>Markdown / JSON / TXT</em></button>' +
      '<div class="me-row" data-me="theme">' + icon(state.theme === 'dark' ? 'moon' : 'sun') + '<span>外观</span><div class="seg3" id="meTheme"><button data-v="light"' + (state.theme === 'light' ? ' class="on"' : '') + '>浅色</button><button data-v="dark"' + (state.theme === 'dark' ? ' class="on"' : '') + '>深色</button></div></div>' +
      '<button class="me-row" data-me="clear">' + icon('trash') + '<span>清空全部对话</span><em>' + s.convs + ' 个</em></button>' +
    '</section>' +
    '<section class="me-list me-in" style="--i:3">' +
      (guest ? '' : '<button class="me-row" data-me="acct">' + icon('shield') + '<span>账户中心</span><em>密码 · 换绑 · 注销</em></button>') +
      '<button class="me-row" data-me="about">' + icon('info') + '<span>关于 TowneeAI</span><em>版本、协议与帮助</em></button>' +
      (guest ? '' : '<button class="me-row danger" data-me="logout">' + icon('logout') + '<span>退出登录</span></button>') +
    '</section>' +
    '<div class="me-note">' + (guest ? '当前为访客模式，仅可浏览；登录后可同步云端数据' : '数据来自你的账号，已同步到云端') + '</div>';
}
let meMoveTimer = 0;
function meMoving(ms) { const me = $('#me'); me.classList.add('me-moving'); clearTimeout(meMoveTimer); meMoveTimer = setTimeout(() => me.classList.remove('me-moving'), ms || 680); }
function openMe() { renderMe(); const me = $('#me'); me.classList.add('open'); me.setAttribute('aria-hidden', 'false'); meMoving(680); Neon.pause(true); setTimeout(() => haptic(8), 0); }
function closeMe() {
  closeDoc(); closeAva();
  const me = $('#me'); if (!me.classList.contains('open')) return;
  me.classList.remove('open', 'pushed'); me.setAttribute('aria-hidden', 'true'); meMoving(620); Neon.pause(false); Neon.redraw(); setTimeout(() => haptic(6), 0);
}
function renameMe() {
  const b = $('#meName'); if (!b || b.querySelector('input')) return;
  const u = meUser(), inp = document.createElement('input');
  inp.value = u.name; inp.maxLength = 16; b.textContent = ''; b.appendChild(inp); inp.focus(); inp.select();
  let closed = false;
  const finish = save => {
    if (closed) return; closed = true;
    const v = inp.value.trim();
    if (save && v && v !== u.name) { store.set('meName', v); syncMeUser(); UI.toast('昵称已更新', { icon: 'check' }); }
    renderMe();
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
  inp.addEventListener('blur', () => finish(true));
}
function clearAllConvs() {
  const backup = state.convs.slice();
  if (!backup.length) { UI.toast('没有可清空的对话', { icon: 'x' }); return; }
  stopSpeak();
  state.convs = []; state.curId = null;
  App.persist(); App.renderSidebar(); App.newChat(true);
  renderMe();
  UI.toast('已清空全部对话', { icon: 'trash', undo: () => { state.convs = backup; App.persist(); App.renderSidebar(); renderMe(); } });
}
/* 会员卡随手势轻微倾斜（仅鼠标） */
function bindPassTilt() {
  const sc = $('#meScroll'); if (!sc) return;
  const set = (p, x, y) => { p.style.setProperty('--rx', (y * -9).toFixed(2) + 'deg'); p.style.setProperty('--ry', (x * 11).toFixed(2) + 'deg'); };
  sc.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const p = e.target.closest('#pass'); if (!p) return; const r = p.getBoundingClientRect(); set(p, (e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5); });
  const reset = e => { const p = e.target.closest && e.target.closest('#pass'); if (p) { p.style.setProperty('--rx', '0deg'); p.style.setProperty('--ry', '0deg'); } };
  sc.addEventListener('pointerleave', reset); sc.addEventListener('pointercancel', reset); sc.addEventListener('pointerup', reset);
}
/* ---------- 关于页 ---------- */
function openAbout() { const a = $('#about'); a.classList.add('open'); a.setAttribute('aria-hidden', 'false'); $('#me').classList.add('pushed'); haptic(8); }
function closeAbout() {
  closeDoc();
  const a = $('#about'); if (!a.classList.contains('open')) return;
  a.classList.remove('open'); a.setAttribute('aria-hidden', 'true'); $('#me').classList.remove('pushed'); Neon.redraw(); haptic(6);
}
function openDoc(key) {
  const d = DOCS[key]; if (!d) return;
  $('#docTitle').textContent = d.title; $('#docBody').innerHTML = d.html; $('#docBody').scrollTop = 0;
  $('#doc').classList.add('open'); $('#docScrim').classList.add('show'); haptic(6);
}
function closeDoc() { $('#doc').classList.remove('open'); $('#docScrim').classList.remove('show'); }
/* 文档面板只允许从顶部把手下拉关闭，避免和正文滚动打架 */
function bindDocDrag() {
  const sh = $('#doc'); let sy = 0, dy = 0, on = false;
  sh.addEventListener('pointerdown', e => { if (!e.target.closest('.sheet-grab, .doc-head')) return; on = true; sy = e.clientY; dy = 0; sh.style.transition = 'none'; });
  window.addEventListener('pointermove', e => { if (!on) return; dy = Math.max(0, e.clientY - sy); sh.style.transform = 'translateY(' + dy + 'px)'; });
  const end = () => { if (!on) return; on = false; sh.style.transition = ''; sh.style.transform = ''; if (dy > 90) closeDoc(); };
  window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
}
/* 检查更新：重新拉一次页面，看构建版本号有没有变；变了就整页刷新（网页版永远是最新版） */
async function checkUpdate(btn) {
  const ic = $('svg', btn); if (!ic || ic.classList.contains('spin')) return;
  ic.classList.add('spin');
  try {
    const r = await fetch(location.pathname + '?v=' + Date.now(), { cache: 'no-store' });
    const t = await r.text(), m = t.match(/"version"\s*:\s*"([^"]+)"/), remote = m ? m[1] : '';
    if (remote && remote !== APP_VERSION) {
      UI.toast('发现新版本 ' + remote + '，正在更新…', { icon: 'download' });
      setTimeout(() => location.reload(), 800);
      return;
    }
    UI.toast('当前已是最新版本 ' + $('#abVer').textContent, { icon: 'check' });
  } catch (e) { UI.toast('检查失败，请稍后再试', { icon: 'x' }); }
  setTimeout(() => ic.classList.remove('spin'), 700);
}
/* ---------- 头像 ---------- */
function openAva() { $('#ava').classList.add('open'); $('#avaScrim').classList.add('show'); haptic(6); }
function closeAva() { $('#ava').classList.remove('open'); $('#avaScrim').classList.remove('show'); }
function pickAvatar(file) {
  if (!file) return;
  if (!/^image\//.test(file.type)) { UI.toast('请选择图片文件', { icon: 'x' }); return; }
  const fr = new FileReader();
  fr.onload = () => {
    const img = new Image();
    img.onload = () => {
      const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
      const m = Math.min(img.width, img.height);
      try { c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S); } catch (e) { UI.toast('这张图片无法处理', { icon: 'x' }); return; }
      const url = c.toDataURL('image/jpeg', .86);
      store.set('meAvatar', url);
      if (meAvatar() !== url) { UI.toast('图片太大，本机存储空间不足', { icon: 'x' }); return; }
      syncMeUser(); renderMe(); closeAva(); UI.toast('头像已更新', { icon: 'check' });
    };
    img.onerror = () => UI.toast('图片读取失败', { icon: 'x' });
    img.src = fr.result;
  };
  fr.onerror = () => UI.toast('图片读取失败', { icon: 'x' });
  fr.readAsDataURL(file);
}
function resetAvatar() { store.set('meAvatar', ''); syncMeUser(); renderMe(); closeAva(); UI.toast('已恢复默认头像', { icon: 'check' }); }
/* 个人中心页右滑返回 */
function bindMeSwipe() {
  const me = $('#me'); let s = null;
  me.addEventListener('touchstart', e => { s = null; if (e.touches.length !== 1) return; const t = e.touches[0]; s = { x0: t.clientX, y0: t.clientY, last: t.clientX, t0: performance.now(), decided: false, on: false }; }, { passive: true });
  me.addEventListener('touchmove', e => {
    if (!s) return;
    const t = e.touches[0], dx = t.clientX - s.x0, dy = t.clientY - s.y0; s.last = t.clientX;
    if (!s.decided) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.decided = true;
      if (dx > 0 && Math.abs(dx) > Math.abs(dy) && !e.target.closest('.me-chart, .seg3, input')) { s.on = true; me.style.transition = 'none'; } else { s = null; return; }
    }
    if (s.on) { me.style.transform = 'translateX(' + Math.max(0, dx) + 'px)'; if (e.cancelable) e.preventDefault(); }
  }, { passive: false });
  const end = () => {
    if (!s) return; const g = s; s = null; if (!g.on) return;
    me.style.transition = ''; me.style.transform = '';
    const dx = g.last - g.x0, v = dx / Math.max(1, performance.now() - g.t0) * 1000;
    if (dx > 90 || v > 500) closeMe();
  };
  me.addEventListener('touchend', end, { passive: true });
  me.addEventListener('touchcancel', end, { passive: true });
}

/* ---------- 导出聊天记录 ---------- */
const expState = { scope: 'cur', fmt: 'md', last: null };
function buildExport(scope, fmt) {
  const list = scope === 'all' ? state.convs.slice() : (App.cur() ? [App.cur()] : []);
  const now = new Date(), pad = n => String(n).padStart(2, '0');
  const stamp = now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes());
  const time = t => { const d = new Date(t || now); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  if (!list.length) return { text: '', name: '', count: 0 };
  if (fmt === 'json') {
    const data = { app: 'Townee AI', exportedAt: time(now), conversations: list.map(c => ({ id: c.id, title: c.title, updated: time(c.updated), messages: (c.messages || []).map(m => ({
      role: m.role, time: time(m.time), text: m.text || '',
      thinking: m.thinking || undefined, mode: m.mode, model: m.model && MODELS[m.model] ? MODELS[m.model].name : undefined,
      images: m.images && m.images.length ? m.images : undefined,
      sources: m.search && m.search.sources ? m.search.sources.map(x => ({ title: x.title, site: x.site, host: x.host })) : undefined
    })) })) };
    return { text: JSON.stringify(data, null, 2), name: 'Townee-聊天记录-' + stamp + '.json', count: list.length };
  }
  const md = fmt === 'md', lines = [];
  list.forEach((c, i) => {
    if (md) lines.push('# ' + (c.title || '未命名对话'), '', '> 导出时间：' + time(now) + ' · Townee AI', '');
    else lines.push('【' + (c.title || '未命名对话') + '】', '');
    (c.messages || []).forEach(m => {
      const who = m.role === 'user' ? '我' : (m.model && MODELS[m.model] ? MODELS[m.model].name : 'AI');
      if (md) {
        lines.push('### ' + who + '　`' + time(m.time) + '`', '');
        if (m.thinking) lines.push('> 思考过程：' + m.thinking.replace(/\n/g, ' '), '');
        lines.push(m.text || '', '');
        if (m.search && m.search.sources) { lines.push('来源：'); m.search.sources.forEach((x, j) => lines.push((j + 1) + '. ' + x.title + '（' + x.site + '）')); lines.push(''); }
      } else {
        lines.push(who + '（' + time(m.time) + '）');
        if (m.thinking) lines.push('[思考] ' + m.thinking.replace(/\n/g, ' '));
        lines.push(m.text || '', '');
      }
    });
    if (i < list.length - 1) lines.push(md ? '\n---\n' : '\n────────\n');
  });
  return { text: lines.join('\n'), name: 'Townee-聊天记录-' + stamp + (md ? '.md' : '.txt'), count: list.length };
}
function downloadText(name, text, mime) {
  try {
    const blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' }), url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    return true;
  } catch (e) { return false; }
}
function refreshExport() {
  const r = buildExport(expState.scope, expState.fmt);
  $$('#expScope button').forEach(b => b.classList.toggle('on', b.dataset.v === expState.scope));
  $$('#expFmt button').forEach(b => b.classList.toggle('on', b.dataset.v === expState.fmt));
  $('#expPre').textContent = r.text ? r.text.slice(0, 900) + (r.text.length > 900 ? '\n……' : '') : (expState.scope === 'cur' ? '当前没有打开的对话，可切换为「全部对话」' : '还没有任何对话');
  $('#expInfo').textContent = r.count ? r.count + ' 个对话 · ' + UI.fmtInt(r.text.length) + ' 字 · ' + r.name : '';
  $('#expDownload').disabled = !r.count; $('#expCopy').disabled = !r.count;
  expState.last = r;
}
function openExport() { refreshExport(); $('#exp').classList.add('open'); $('#expScrim').classList.add('show'); haptic(6); }
function closeExport() { $('#exp').classList.remove('open'); $('#expScrim').classList.remove('show'); }
function bindMsgEvents() {
  msgs.addEventListener('click', e => {
    const img = e.target.closest('.bubble .imgs img');
    if (img) { UI.viewImage(img.src, img); return; }
    const cb = e.target.closest('.cb'); if (cb) { codeAct(cb); return; }
    const th = e.target.closest('.think-head'); if (th) { th.parentElement.classList.toggle('open'); haptic(6); return; }
    const cite = e.target.closest('.cite');
    if (cite) { const msg = cite.closest('.msg'), m = msg ? findMsg(msg.dataset.id) : null; if (m && m.search && m.search.sources) UI.openSources(m.search.sources, +cite.dataset.cite); return; }
    const sb = e.target.closest('.srcs-btn'); if (sb) { aiAct(sb); return; }
    const act = e.target.closest('.act'); if (act) { aiAct(act); return; }
  });
  bindLongPress(msgs);
  $('#ctx').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; const id = $('#ctx').dataset.id; UI.closePop(); ctxAct(b.dataset.act, id); });
  let scrollQ = false;
  chat.addEventListener('scroll', () => {
    if (scrollQ) return; scrollQ = true;                 /* 滚动事件很密：每帧只算一次，避免强制同步布局 */
    requestAnimationFrame(() => {
      scrollQ = false;
      if (Math.abs(chat.scrollTop - lastAuto) > 2) follow = pinned();
      $('#scrollBtn').classList.toggle('show', !pinned() && chat.scrollHeight > chat.clientHeight + 160);
    });
  }, { passive: true });
  chat.addEventListener('wheel', () => { follow = false; }, { passive: true });
  chat.addEventListener('touchmove', () => { follow = false; }, { passive: true });
  document.addEventListener('selectionchange', () => { if (state.selecting) updateSelInfo(); });
}

/* ---------- 打开历史对话 ---------- */
function openConv(id) {
  stopSpeak();
  const c = state.convs.find(x => x.id === id); if (!c) return;
  if (state.generating) stopGenerate();
  clearSelection(); Orb.unmount(true);
  state.curId = id;
  msgs.innerHTML = '';
  c.messages.forEach(m => {
    if (m.role === 'user') { msgs.appendChild(renderUser(m)); return; }
    const n = renderAI(m); restoreAI(n, m);
    msgs.appendChild(n);
  });
  $$('.msg', msgs).forEach((n, i) => { n.style.animationDelay = Math.min(i * 28, 220) + 'ms'; });
  App.setHero(false); App.setTitle(); Neon.toIdle();
  follow = true; stick();
  if (innerWidth < 1024) App.setSidebar(false);
  haptic(6);
}
