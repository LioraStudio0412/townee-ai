/* ============================================================
   Townee AI · 二期 UI 与动效框架
   01 基础工具 / 图标 / 状态
   ============================================================ */
const LOGO_COLOR = '__LOGO_COLOR__';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let _uid = 0;
const uid = p => (p || 'id') + '_' + Date.now().toString(36) + '_' + (++_uid) + Math.random().toString(36).slice(2, 6);
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* 手机稳帧模式：触屏设备默认关掉毛玻璃、常驻动画等高开销效果（真机闪屏 / 掉帧的主因）。
   网址加 ?fx=1 可强制全开，?lite=1 可强制精简。 */
const LITE = (() => {
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('fx') === '1') return false;
    if (q.get('lite') === '1') return true;
    return !!(window.matchMedia && matchMedia('(hover:none),(pointer:coarse)').matches);
  } catch (e) { return false; }
})();
if (LITE) document.documentElement.classList.add('lite');

const store = {
  get(k, d) { try { const v = localStorage.getItem('townee.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) {
    try { localStorage.setItem('townee.' + k, JSON.stringify(v)); } catch (e) {}
    /* 偏好设置改动后同步到云端（防抖） */
    if (typeof Cloud !== 'undefined' && Cloud.PREFS.indexOf(k) >= 0) Cloud.touchPrefs();
  }
};

/* DeepSeek 鲸鱼图标：明色模式用黑色版，暗色模式用白色版 */
const DS_ICON = { light: '__DS_ICON_LIGHT__', dark: '__DS_ICON_DARK__' };
function dsIcon() { return '<span class="ds-ico"><img class="ds-light" src="' + DS_ICON.light + '" alt=""><img class="ds-dark" src="' + DS_ICON.dark + '" alt=""></span>'; }
/* 当前用户（演示：存在本机） */
const ME_DEFAULT = { name: '落漓', plan: 'Townee Pro 会员' };

const state = {
  theme: store.get('theme', 'light'),
  mode: store.get('mode', 'fast'),
  model: store.get('model', 'flash'),
  search: store.get('search', false),
  speed: store.get('speed', 'normal'),
  haptic: store.get('haptic', true),
  generating: false,
  abort: false,
  attachments: [],
  convs: [],
  curId: null,
  selecting: null
};
function haptic(ms) { if (state.haptic && navigator.vibrate) { try { navigator.vibrate(ms || 8); } catch (e) {} } }

/* ---------- 发送音效 ----------
   开机就把音频解码成缓冲（Web Audio），触发时直接起播；不走 <audio> 的加载 / 解码管线，所以不会迟滞或卡顿 */
const Sfx = (() => {
  const SRC = '__SFX_SEND__';
  let ctx = null, buf = null, state = 0;          /* 0 未准备 · 1 准备中 · 2 就绪 · 3 不可用 */
  function prepare() {
    if (state !== 0) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || SRC.indexOf('data:') !== 0) { state = 3; return; }
    state = 1;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
      const bin = atob(SRC.slice(SRC.indexOf(',') + 1)), ab = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) ab[i] = bin.charCodeAt(i);
      const ok = b => { buf = b; state = 2; }, bad = () => { state = 3; };
      const p = ctx.decodeAudioData(ab.buffer, ok, bad);
      if (p && p.catch) p.catch(bad);
    } catch (e) { state = 3; }
  }
  /* 浏览器要求先在用户手势里「解锁」音频：第一次触摸 / 点击 / 按键时调用 */
  function unlock() {
    prepare();
    if (ctx && ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  }
  function play() {
    if (state === 0) prepare();
    if (!buf) return;
    const go = () => { try { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); s.start(0); } catch (e) { /* 播放失败不影响发送 */ } };
    try {
      if (ctx.state === 'running') { go(); return; }
      /* 还没解锁就先恢复；恢复太慢（比如浏览器暂时不让出声）就放弃这一次，别把声音攒到之后才响 */
      const t0 = performance.now(), p = ctx.resume();
      if (p && p.then) p.then(() => { if (performance.now() - t0 < 400) go(); }, () => {});
    } catch (e) { /* 播放失败不影响发送 */ }
  }
  return { prepare, unlock, play };
})();

/* ---------- 图标 ---------- */
const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrowUp: '<path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/>',
  stop: '<rect x="6.8" y="6.8" width="10.4" height="10.4" rx="3" fill="currentColor" stroke="none"/>',
  mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  image: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M3.8 16l4.6-4.6 4.4 4.4 2.7-2.7 4.7 4.7"/><circle cx="8.6" cy="8.6" r="1.5"/>',
  camera: '<path d="M4 8.2h3.2L8.8 6h6.4l1.6 2.2H20a1.4 1.4 0 0 1 1.4 1.4v8a2 2 0 0 1-2 2H4.6a2 2 0 0 1-2-2v-8A1.4 1.4 0 0 1 4 8.2z"/><circle cx="12" cy="13.2" r="3.3"/>',
  folder: '<path d="M3.5 7.2A2.2 2.2 0 0 1 5.7 5h3.6l2 2.2h7a2.2 2.2 0 0 1 2.2 2.2v7.4a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2z"/>',
  zap: '<path d="M13 2.5L4.8 13.6h6.4L10 21.5l8.8-11.4h-6.6z"/>',
  bulb: '<path d="M9.2 17.8h5.6M10.3 21h3.4M12 3.2a6 6 0 0 0-3.9 10.5c.7.7 1.1 1.5 1.1 2.5h5.6c0-1 .4-1.8 1.1-2.5A6 6 0 0 0 12 3.2z"/>',
  copy: '<rect x="8.8" y="8.8" width="11.2" height="11.2" rx="3"/><path d="M5 15.2h-.6A1.4 1.4 0 0 1 3 13.8V4.4A1.4 1.4 0 0 1 4.4 3h9.4A1.4 1.4 0 0 1 15.2 4.4V5"/>',
  check: '<path d="M5 12.6l4.4 4.4L19 7.4"/>',
  refresh: '<path d="M20 11.5a8 8 0 1 0-2.2 6.2M20 5v6.2h-6.2"/>',
  thumbUp: '<path d="M7.2 11v9.2H4.6a1.2 1.2 0 0 1-1.2-1.2v-6.8a1.2 1.2 0 0 1 1.2-1.2zM7.2 11l4.4-7.3a2 2 0 0 1 3.5 1.5L14.2 9h4.7a2 2 0 0 1 2 2.4l-1.4 7a2 2 0 0 1-2 1.6H7.2"/>',
  thumbDown: '<path d="M16.8 13V3.8h2.6a1.2 1.2 0 0 1 1.2 1.2v6.8a1.2 1.2 0 0 1-1.2 1.2zM16.8 13l-4.4 7.3a2 2 0 0 1-3.5-1.5l.9-3.8H5.1a2 2 0 0 1-2-2.4l1.4-7a2 2 0 0 1 2-1.6h10.3"/>',
  more: '<circle cx="5.2" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="18.8" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  trash: '<path d="M4 7h16M9 7V5.2a1.2 1.2 0 0 1 1.2-1.2h3.6A1.2 1.2 0 0 1 15 5.2V7M6.2 7l.9 12a2 2 0 0 0 2 1.8h5.8a2 2 0 0 0 2-1.8l.9-12M10 11v6M14 11v6"/>',
  edit: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17zM14.5 6.5l3 3"/>',
  textSelect: '<path d="M8 4.2h8M8 19.8h8M12 4.2v15.6M10.2 4.2h3.6M10.2 19.8h3.6"/>',
  chevronDown: '<path d="M6 9.2l6 6 6-6"/>',
  chevronRight: '<path d="M9.2 6l6 6-6 6"/>',
  chevronLeft: '<path d="M14.8 6l-6 6 6 6"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/>',
  user: '<circle cx="12" cy="8.2" r="3.8"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/>',
  logout: '<path d="M14.5 5H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h7.5M17 8.5l3.5 3.5-3.5 3.5M10 12h10"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.2"/>',
  shield: '<path d="M12 3.5l7 2.6v5.4c0 4.2-2.9 7.5-7 9-4.1-1.5-7-4.8-7-9V6.1z"/><path d="M9.2 12.2l2 2 3.6-3.8"/>',
  sliders: '<path d="M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20"/><circle cx="15" cy="7.5" r="2.3"/><circle cx="9" cy="16.5" r="2.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.4A8.4 8.4 0 1 1 9.6 4a6.9 6.9 0 0 0 10.4 10.4z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  x: '<path d="M6.2 6.2l11.6 11.6M17.8 6.2L6.2 17.8"/>',
  newChat: '<path d="M12 4.2H6.4a2.2 2.2 0 0 0-2.2 2.2v11.2a2.2 2.2 0 0 0 2.2 2.2h11.2a2.2 2.2 0 0 0 2.2-2.2V12M18.3 3.7a1.9 1.9 0 0 1 2.7 2.7l-9 9-3.5.8.8-3.5z"/>',
  sparkle: '<path d="M11 3.2l1.9 5.3 5.3 1.9-5.3 1.9L11 17.6l-1.9-5.3-5.3-1.9 5.3-1.9zM18.6 15.6l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="3.2"/><path d="M3.5 10h17M9.2 10v9.5M15 10v9.5"/>',
  code: '<path d="M8.4 7.6L4 12l4.4 4.4M15.6 7.6L20 12l-4.4 4.4M13.4 5l-2.8 14"/>',
  play: '<path d="M8 5.6v12.8l10.6-6.4z" fill="currentColor" stroke="none"/>',
  github: '<path fill="currentColor" stroke="none" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>',
  globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.5 2.6 3.8 5.5 3.8 8.6s-1.3 6-3.8 8.6c-2.5-2.6-3.8-5.5-3.8-8.6s1.3-6 3.8-8.6z"/>',
  share: '<path d="M12 15.2V4M8 7.8l4-4 4 4M5 12.8v5a2.2 2.2 0 0 0 2.2 2.2h9.6a2.2 2.2 0 0 0 2.2-2.2v-5"/>',
  volume: '<path d="M4 10v4h3.2l4.8 4V6l-4.8 4zM16 9.2a4 4 0 0 1 0 5.6M18.6 6.6a8 8 0 0 1 0 10.8"/>',
  branch: '<path d="M7 8.5h10M7 12.5h6M5.2 4.2h13.6a2 2 0 0 1 2 2v9.6a2 2 0 0 1-2 2H9.4L5.2 21v-3.2a2 2 0 0 1-2-2V6.2a2 2 0 0 1 2-2z"/>',
  panelLeft: '<rect x="3.5" y="4.5" width="17" height="15" rx="3.4"/><path d="M9.2 4.5v15"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.2V12l3.2 2"/>',
  stopCircle: '<circle cx="12" cy="12" r="8.6"/><rect x="9" y="9" width="6" height="6" rx="1.6" fill="currentColor" stroke="none"/>',
  coins: '<ellipse cx="12" cy="6.6" rx="7" ry="3"/><path d="M5 6.6v5.2c0 1.7 3.1 3 7 3s7-1.3 7-3V6.6M5 11.8V17c0 1.7 3.1 3 7 3s7-1.3 7-3v-5.2"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="M4.2 7.6l7.8 5.4 7.8-5.4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="3"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeOff: '<path d="M4 4l16 16M9.6 6.2A9.6 9.6 0 0 1 12 5.8c6 0 9.5 6.2 9.5 6.2a17.4 17.4 0 0 1-3 3.8M6.6 7.9A16.8 16.8 0 0 0 2.5 12S6 18.2 12 18.2c1.5 0 2.9-.4 4.1-1.1"/>'
};
function icon(name, size) {
  const p = ICONS[name] || '';
  const s = ' width="' + (size || 20) + '" height="' + (size || 20) + '"';
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + s + '>' + p + '</svg>';
}
function hydrateIcons(root) {
  $$('i[data-icon]', root || document).forEach(n => {
    const nm = n.getAttribute('data-icon');
    n.innerHTML = icon(nm);
    const svg = n.firstChild;
    if (svg && !svg.getAttribute('width')) { svg.setAttribute('width', '20'); svg.setAttribute('height', '20'); }
    n.removeAttribute('data-icon');
    n.setAttribute('data-ic', nm);
  });
}
/* AI 标识：静态流体圆点（回复完成后显示） */
function avatarSVG() {
  let c = '';
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    c += '<circle cx="' + (15 + Math.cos(a) * 11.5).toFixed(2) + '" cy="' + (15 + Math.sin(a) * 11.5).toFixed(2) + '" r="2.45"/>';
  }
  return '<svg viewBox="0 0 30 30" aria-hidden="true"><g filter="url(#goo)" fill="currentColor">' + c + '<circle cx="15" cy="15" r="1.7"/></g></svg>';
}

/* ============================================================
   02 彩色霓虹层（WebGL，整屏低频柔光，无条带）
   idle：贴着输入栏下半部均匀流动
   发送：跟随气泡上升 → 铺满大半个上半屏
   结束：快速下沉回输入栏
   ============================================================ */
const Neon = (() => {
  const VS = 'attribute vec2 aPos; void main(){ gl_Position=vec4(aPos,0.0,1.0); }';
  const FS = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform float uCenter; uniform float uSpread; uniform float uGain; uniform float uAlpha; uniform float uSoft;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x), u.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<3;i++){ s+=a*noise(p); p=p*2.03+vec2(11.7,5.3); a*=0.5; } return s; }
vec3 pal(float t){
  /* 8 色，非光谱顺序（相邻色相差别大），渐变时不会排成彩虹序列 */
  t=fract(t)*8.0;
  float f=fract(t); f=f*f*(3.0-2.0*f);
  vec3 c0=vec3(0.30,0.74,0.90), c1=vec3(0.84,0.38,0.66), c2=vec3(0.99,0.80,0.46), c3=vec3(0.42,0.52,0.96),
       c4=vec3(0.97,0.52,0.54), c5=vec3(0.32,0.80,0.72), c6=vec3(0.62,0.46,0.94), c7=vec3(0.99,0.68,0.38);
  if(t<1.0) return mix(c0,c1,f);
  if(t<2.0) return mix(c1,c2,f);
  if(t<3.0) return mix(c2,c3,f);
  if(t<4.0) return mix(c3,c4,f);
  if(t<5.0) return mix(c4,c5,f);
  if(t<6.0) return mix(c5,c6,f);
  if(t<7.0) return mix(c6,c7,f);
  return mix(c7,c0,f);
}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; float asp=uRes.x/uRes.y;
  vec2 p=vec2(uv.x*asp, uv.y);
  float t=uTime*1.2;
  /* 低频域扭曲：整片色雾缓慢流动，不产生横向条纹 */
  float w1=fbm(p*0.70+vec2(t*0.045,-t*0.030));
  float w2=fbm(p*0.70+vec2(-t*0.035,t*0.040)+7.3);
  float n=fbm(p*0.90+vec2(w1,w2)*1.1+vec2(t*0.05,0.0));
  /* 单一平滑光瓣：中心 uCenter，宽度 uSpread */
  float dy=(uv.y-uCenter)/max(uSpread,1e-3);
  float d2=dy+(w1-0.5)*0.85;
  float m=mix(exp(-dy*dy), exp(-d2*d2), 0.6);
  /* 色相只由各向同性的低频噪声决定（与 x 无关），两层反向缓慢流动，再用很宽的软掩码揉在一起 */
  float h1=w1*1.05+n*0.45+t*0.045;
  float h2=w2*1.05-n*0.40-t*0.038+0.5;
  float mask=smoothstep(0.28,0.72,fbm(p*0.80+vec2(-t*0.03,t*0.035)+3.1));
  vec3 col=mix(pal(h1),pal(h2),mask);
  /* 整体降饱和：浅色更粉雾，深色只留一点点白，避免塑料感 */
  col=mix(col,vec3(1.0),uSoft);
  float a=(1.0-exp(-m*uGain*1.2))*uAlpha;
  a*=0.84+0.16*smoothstep(0.30,0.72,n);
  gl_FragColor=vec4(col*a,a);
}`;
  let cv, gl, prog, ok = false, U = {};
  const cur = { c: .06, s: .11, g: 1 }, tgt = { c: .06, s: .11, g: 1 }, vel = { c: 0, s: 0, g: 0 };
  const idle = { c: .06, s: .11 };
  let stiff = 90, damp = 17, phase = 0, last = 0, alpha = .80, soft = .14, lastDraw = 0, paused = false;

  function setup() {
    try { gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }); } catch (e) { gl = null; }
    if (!gl) return false;
    const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error('[GL] shader error: ' + gl.getShaderInfoLog(o));
      return o; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error('[Neon] link failed: ' + gl.getProgramInfoLog(prog)); return false; }
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ['uRes', 'uTime', 'uCenter', 'uSpread', 'uGain', 'uAlpha', 'uSoft'].forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
    return true;
  }
  function init() {
    cv = $('#neon');
    const app = document.getElementById('app');
    if (!setup()) { app.classList.add('no-gl'); return; }
    ok = true;
    resize();
    if (window.ResizeObserver) new ResizeObserver(() => { resize(); measure(); }).observe($('#main'));
    window.addEventListener('resize', () => { resize(); measure(); });
    /* 手机上切后台 / 内存紧张会丢上下文：恢复后重建资源；迟迟不恢复就退到 CSS 静态光晕 */
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; setTimeout(() => { if (!ok) app.classList.add('no-gl'); }, 1500); });
    cv.addEventListener('webglcontextrestored', () => { if (setup()) { app.classList.remove('no-gl'); ok = true; resize(); draw(); } });
    requestAnimationFrame(frame);
  }
  /* 柔光本身是低频场：用 0.6 倍 CSS 分辨率渲染再放大，手机上也流畅（精简模式再降一档） */
  function resize() {
    if (!ok) return;
    const r = $('#main').getBoundingClientRect();
    const k = LITE ? 0.45 : 0.6;
    const w = Math.max(2, Math.round(r.width * k)), h = Math.max(2, Math.round(r.height * k));
    if (cv.width !== w) cv.width = w;
    if (cv.height !== h) cv.height = h;
    gl.viewport(0, 0, w, h);
    draw();   /* 改尺寸会清空画布：立刻补一帧，避免露白 */
  }
  /* idle 位置：输入栏的下半部分 */
  function measure() {
    const m = $('#main').getBoundingClientRect(), b = $('#composerBox').getBoundingClientRect();
    if (!m.height || !b.height) return;
    idle.c = clamp(1 - (b.top + b.height * 0.62 - m.top) / m.height, .02, .3);
    idle.s = .11;
  }
  function set(c, s, g, o) {
    tgt.c = c; tgt.s = s; if (g != null) tgt.g = g;
    stiff = (o && o.stiff) || 90; damp = (o && o.damp) || 17;
  }
  function toIdle(o) { set(idle.c, idle.s, 1, o); $('#app').classList.remove('neon-up'); }
  function toUpper(o) { set(.66, .3, .8, o); $('#app').classList.add('neon-up'); }
  function snapIdle() { measure(); cur.c = tgt.c = idle.c; cur.s = tgt.s = idle.s; cur.g = tgt.g = 1; vel.c = vel.s = vel.g = 0; }
  function theme(t) { const d = t === 'dark'; alpha = d ? 1 : .80; soft = d ? .06 : .14; }
  let idleDrawn = false;
  function frame(now) {
    const dt = Math.min(.033, (now - last) / 1000 || .016); last = now; phase += dt;
    for (const k in cur) { const a = stiff * (tgt[k] - cur[k]) - damp * vel[k]; vel[k] += a * dt; cur[k] += vel[k] * dt; }
    /* 静止流动时降到约 30fps，省电；升降过渡期间保持满帧 */
    const settled = Math.abs(tgt.c - cur.c) < .002 && Math.abs(tgt.s - cur.s) < .002 && Math.abs(tgt.g - cur.g) < .01 &&
      Math.abs(vel.c) < .02 && Math.abs(vel.s) < .02;
    if (ok && !paused) {
      if (!settled) { lastDraw = now; idleDrawn = false; draw(); }
      else if (LITE) { if (!idleDrawn) { idleDrawn = true; draw(); } }   /* 精简模式：静止后只留一帧，不常驻重绘 */
      else if (now - lastDraw >= 30) { lastDraw = now; draw(); }
    }
    requestAnimationFrame(frame);
  }
  function draw() {
    gl.useProgram(prog);
    gl.uniform2f(U.uRes, cv.width, cv.height);
    gl.uniform1f(U.uTime, phase);
    gl.uniform1f(U.uCenter, cur.c);
    gl.uniform1f(U.uSpread, Math.max(.004, cur.s));
    gl.uniform1f(U.uGain, cur.g);
    gl.uniform1f(U.uAlpha, alpha);
    gl.uniform1f(U.uSoft, soft);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /* 暂停期间强制重绘一帧（明暗切换时让画布立刻换成新配色） */
  function redraw() { if (ok) draw(); }
  function pause(v) { paused = !!v; }
  return { init, measure, set, toIdle, toUpper, snapIdle, theme, pause, redraw, idle, cur };
})();

/* ============================================================
   03 流体圆点思考动画（WebGL，随明暗主题取色）
   画布固定挂在「正在生成的那条消息」的左侧标识位：
   整条消息生命周期内不移动、不跟随时钟追踪，生成结束原地淡出
   ============================================================ */
const Orb = (() => {
  const VS = 'attribute vec2 aPos; void main(){ gl_Position=vec4(aPos,0.0,1.0); }';
  const FS = `
precision highp float;
uniform vec2 iResolution; uniform float iTime;
uniform float uSpeed; uniform float uScale;
const float TAU = 6.28318530718;
const int   N   = 6;
const float SMOOTH_K = 0.08;
const float ABERR = 0.005;
const vec3  SPECTRAL = vec3(0.0, 0.5, 1.0) * ABERR;
const float HUE_SPEED = 0.06;
const float COLOR_K   = 0.5;
const float SAT       = 0.01;
const float HUE_SPAN  = 0.667;
const float MERGE_PERIOD = 6.0;
const float T_MOVE   = 1.25;
const float STAGGER  = 0.33;
const float HOLD     = 0.0;
const float W = 4.6;
const float L = 3.2;
const float PIERCE  = 0.12;
const float RECOIL  = 0.035;
const float REC_LAG = 0.11;
const float GATHER_PERIOD = 12.0;
const float GATHER_START  = 9.2;
const float GATHER_HOLD   = 0.8;
const float GATHER_R      = 0.008;
const float GATHER_DIM    = 0.85;
const float GATHER_IN     = 1.8;
const float GATHER_IN_L   = 7.5;
const float BURST_W = 6.5;
const float BURST_L = 4.0;
const float CHARGE_T     = 0.30;
const float CHARGE_SHRK  = 0.18;
const float CHARGE_GLOW  = 0.35;
const float FLASH_GAIN   = 1.2;
const float FLASH_DECAY  = 7.0;
float hash11(float n){ return fract(sin(n*127.1 + 311.7)*43758.5453); }
float settleWL(float tau, float w, float l){ if(tau <= 0.0) return 0.0; return 1.0 - exp(-l*tau)*cos(w*tau); }
float settle(float tau){ return settleWL(tau, W, L); }
float settleCrit(float tau, float l){ if(tau <= 0.0) return 0.0; return 1.0 - exp(-l*tau)*(1.0 + l*tau); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h*h*k*0.25; }
vec3 hue2rgb(float h){ h = fract(h); float r = clamp(abs(h*6.0 - 3.0) - 1.0, 0.0, 1.0); float g = clamp(2.0 - abs(h*6.0 - 2.0), 0.0, 1.0); float b = clamp(1.0 - abs(h*6.0 - 3.0), 0.0, 1.0); return vec3(r, g, b); }
float dotR(float fi, float seed, float t){ return 0.036 + 0.010*sin(t*1.3 + seed*TAU) + 0.005*sin(t*2.4 + fi*1.3); }
float dotSD(vec2 p, vec2 pos, float r, float t, float fi, float shapeDamp){
    vec2 d = p - pos;
    float sq = 0.075 * (0.5 + 0.5*sin(t*0.9 + fi*2.0)) * shapeDamp;
    float ca = cos(t*0.35 + fi), sa = sin(t*0.35 + fi);
    d = mat2(ca,-sa,sa,ca) * d;
    d *= vec2(1.0+sq, 1.0-sq);
    return length(d) - r;
}
float sceneDist(vec2 p, float t){
    float k  = floor(t/MERGE_PERIOD);
    float u  = fract(t/MERGE_PERIOD);
    float te = u * MERGE_PERIOD;
    float tg = mod(t, GATHER_PERIOD);
    float g  = settleCrit((tg - GATHER_START) * GATHER_IN, GATHER_IN_L) - settleWL(tg - GATHER_START - GATHER_HOLD, BURST_W, BURST_L);
    float gC = clamp(g, 0.0, 1.0);
    float tb     = tg - (GATHER_START + GATHER_HOLD);
    float charge = smoothstep(-CHARGE_T, 0.0, min(tb, 0.0)) * gC;
    float flash  = tb > 0.0 ? exp(-tb * FLASH_DECAY) : 0.0;
    float gBright = mix(1.0, GATHER_DIM, gC) * (1.0 + CHARGE_GLOW*charge + FLASH_GAIN*flash);
    vec3  total3 = vec3(1e5);
    vec3  cAcc   = vec3(0.0);
    float wAcc   = 1e-6;
    for(int i=0; i<N; i++){
        float fi   = float(i);
        float seed = hash11(fi);
        float ang = fi/float(N)*TAU + t*0.35;
        vec2 dir  = vec2(cos(ang), sin(ang));
        float R = 0.17 + 0.010*sin(t*1.0) + 0.007*sin(t*1.3 + seed*TAU);
        float pairId   = mod(fi, 3.0);
        float moverLow = mod(k + pairId, 2.0);
        float isMover  = (fi < 2.5) ? step(moverLow, 0.5) : step(0.5, moverLow);
        float goStart  = pairId * STAGGER;
        float retStart = 3.0*STAGGER + HOLD + pairId * STAGGER;
        float m   = (settle(te - goStart) - settle(te - retStart)) * isMover;
        float rec = (settle(te - goStart - REC_LAG) - settle(te - retStart - REC_LAG)) * (1.0 - isMover);
        float rSelf = dotR(fi, seed, t);
        rSelf = mix(rSelf, 0.036, gC);
        rSelf *= 1.0 - CHARGE_SHRK * charge;
        float fj    = mod(fi + 3.0, 6.0);
        float rPart = dotR(fj, hash11(fj), t);
        float deep   = -(R + RECOIL) - PIERCE * rPart;
        float radial = mix(R, deep, m) + RECOIL * rec;
        radial = mix(radial, GATHER_R, g);
        vec2  pos    = radial * dir;
        float sdR = dotSD(p - SPECTRAL.r*dir, pos, rSelf, t, fi, 1.0 - gC);
        float sdG = dotSD(p - SPECTRAL.g*dir, pos, rSelf, t, fi, 1.0 - gC);
        float sdB = dotSD(p - SPECTRAL.b*dir, pos, rSelf, t, fi, 1.0 - gC);
        total3 = vec3( smin(total3.r, sdR, SMOOTH_K), smin(total3.g, sdG, SMOOTH_K), smin(total3.b, sdB, SMOOTH_K) );
        float hue = fract(fi/float(N) + t*HUE_SPEED) * HUE_SPAN;
        vec3 dotCol = mix(vec3(1.0), hue2rgb(hue), SAT);
        float w = exp(-sdG * COLOR_K);
        cAcc += w * dotCol;
        wAcc += w;
    }
    return total3.g;
}
uniform vec3 uColor;
void mainImage(out vec4 fragColor, in vec2 fragCoord){
    vec2 res = iResolution.xy;
    vec2 p = (2.0*fragCoord - res) / min(res.x, res.y);
    float t = iTime * uSpeed;
    p /= 1.0 + 0.03*sin(t*1.0);
    p /= uScale;
    float d  = sceneDist(p, t);
    float px = 2.0 / min(res.x, res.y);
    float cov = clamp(0.5 - d / max(px, 1e-6), 0.0, 1.0);
    fragColor = vec4(uColor * cov, cov);
}
void main(){ mainImage(gl_FragColor, gl_FragCoord.xy); }
`;
  const SIZE = 96;
  let cv, gl, prog, ok = false, U = {}, time = 0, lastNow = 0, speed = 1, color = [0, 0, 0], host = null, outTimer = 0;

  function init() {
    cv = document.createElement('canvas');
    cv.className = 'orb-canvas'; cv.width = SIZE; cv.height = SIZE; cv.setAttribute('aria-hidden', 'true');
    try { gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }); } catch (e) { gl = null; }
    if (!gl) return;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error('[GL] shader error: ' + gl.getShaderInfoLog(o));
      return o; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error('[Orb] link failed: ' + gl.getProgramInfoLog(prog)); return; }
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ['iResolution', 'iTime', 'uSpeed', 'uScale', 'uColor'].forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
    gl.viewport(0, 0, SIZE, SIZE);
    gl.uniform1f(U.uSpeed, 1);
    gl.uniform1f(U.uScale, 3.4);
    gl.uniform2f(U.iResolution, SIZE, SIZE);
    ok = true;
    requestAnimationFrame(frame);
  }
  function theme(t) { color = t === 'dark' ? [1, 1, 1] : [0, 0, 0]; }
  /* 挂到某条消息的标识位；同一条消息内只挂一次，不产生任何位移 */
  function mount(mark) {
    if (!mark) return;
    clearTimeout(outTimer);
    if (host === mark) { cv.classList.remove('out'); cv.classList.add('in'); return; }
    if (host) host.classList.remove('orb-live');
    host = mark;
    host.classList.add('orb-live');
    mark.appendChild(cv);
    cv.classList.remove('out', 'in'); void cv.offsetWidth; cv.classList.add('in');
  }
  /* 思考结束：圆点减速到停，然后原地淡出、换回静态圆点（不产生位移） */
  function settle(ms) {
    return new Promise(res => {
      if (!host) { res(); return; }
      const from = speed, t0 = performance.now();
      (function step(now) {
        const k = Math.min(1, (now - t0) / ms);
        speed = from * (1 - k) * (1 - k);
        if (k < 1) { requestAnimationFrame(step); return; }
        speed = 1; unmount(); res();
      })(t0);
    });
  }
  /* 原地淡出后摘除；instant 用于消息节点被整体移除时 */
  function unmount(instant) {
    if (!host) return;
    const h = host; host = null;
    h.classList.remove('orb-live');
    clearTimeout(outTimer);
    const drop = () => { if (!host && cv.parentNode === h) h.removeChild(cv); };
    if (instant || !h.isConnected) { drop(); return; }
    cv.classList.remove('in'); cv.classList.add('out');
    outTimer = setTimeout(drop, 320);
  }
  function frame(now) {
    const dt = Math.min(.05, (now - lastNow) / 1000 || .016); lastNow = now;
    time += dt * speed;
    if (host && ok) {
      gl.useProgram(prog);
      gl.uniform1f(U.iTime, time);
      gl.uniform1f(U.uSpeed, 1);
      gl.uniform3f(U.uColor, color[0], color[1], color[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    requestAnimationFrame(frame);
  }
  return { init, mount, unmount, settle, theme, get host() { return host; } };
})();
