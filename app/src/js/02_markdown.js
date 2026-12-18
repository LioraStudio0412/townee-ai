
/* ============================================================
   04 Markdown 渲染 + 轻量语法高亮
   支持：标题 / 加粗 / 斜体 / 删除线 / 行内代码 / 链接 / 列表（嵌套、任务项）
        引用 / 分割线 / 表格 / 代码块（Python 可运行）/ HTML 实时预览
   ============================================================ */
/* ============================================================
   数学公式：KaTeX 按需懒加载
   - 只有回答里真的出现公式才去加载，普通对话零额外开销
   - 优先用随站点一起发布的 vendor/katex/（同目录，壳里也能带），失败再退到 CDN
   ============================================================ */
const MathX = (() => {
  const VER = '0.19.1';
  const SRC = [
    'vendor/katex/',
    'https://registry.npmmirror.com/katex/' + VER + '/files/dist/',
    'https://cdn.jsdelivr.net/npm/katex@' + VER + '/dist/'
  ];
  const cache = new Map();
  let state = 0, waiting = [];           /* 0 未加载 · 1 加载中 · 2 就绪 */

  function ready() {
    if (state === 2) return;
    state = 2;
    const list = waiting; waiting = [];
    list.forEach(f => { try { f(); } catch (e) { /* 单个回调失败不影响其它 */ } });
  }
  function attempt(i) {
    if (state === 2 || i >= SRC.length) return;
    let base;
    try { base = new URL(SRC[i], document.baseURI).href; } catch (e) { return attempt(i + 1); }
    let cssOk = false, jsOk = false;
    const check = () => { if (cssOk && jsOk) ready(); };
    const timer = setTimeout(() => { if (state !== 2) attempt(i + 1); }, 12000);   /* 慢得离谱就并行试下一个源 */
    const stop = () => clearTimeout(timer);
    const next = () => { stop(); if (state !== 2) attempt(i + 1); };
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = base + 'katex.min.css';
    link.onload = () => { cssOk = true; stop(); check(); };
    link.onerror = next;
    const js = document.createElement('script');
    js.src = base + 'katex.min.js';
    js.onload = () => { if (window.katex && window.katex.renderToString) { jsOk = true; stop(); check(); } else next(); };
    js.onerror = next;
    document.head.appendChild(link); document.head.appendChild(js);
  }
  /* cb：就绪后回调（已就绪则立即执行） */
  function onReady(cb) {
    if (state === 2) { if (cb) cb(); return; }
    if (cb) waiting.push(cb);
    if (state === 0) { state = 1; attempt(0); }
  }
  /* 渲染一段 TeX；KaTeX 还没到就先给源码占位，就绪后由 upgrade() 原地换成排版 */
  function tex(src, display) {
    if (state !== 2) { onReady(); return '<span class="math-raw" data-d="' + (display ? 1 : 0) + '">' + esc(src) + '</span>'; }
    const key = (display ? 'D' : 'I') + src;
    let html = cache.get(key);
    if (html === undefined) {
      try {
        html = window.katex.renderToString(src, { displayMode: !!display, throwOnError: false, strict: false, trust: false, output: 'html' });
      } catch (e) { html = '<span class="math-raw">' + esc(src) + '</span>'; }
      if (cache.size > 600) cache.clear();
      cache.set(key, html);
    }
    return html;
  }
  /* 就绪后把已显示的源码占位原地换掉：不重绘整条消息，代码预览、滚动位置都不会被打断 */
  function upgrade(root) {
    ((root || document).querySelectorAll('.math-raw[data-d]')).forEach(n => { n.outerHTML = tex(n.textContent, n.dataset.d === '1'); });
  }
  return { tex, onReady, upgrade };
})();

const MD = (() => {
  const LANG = { python: 'Python', py: 'Python', html: 'HTML', htm: 'HTML', js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript', json: 'JSON', bash: 'Bash', sh: 'Shell', css: 'CSS', sql: 'SQL' };
  const safeUrl = u => /^(https?:|mailto:|#)/i.test(u) ? u : '#';

  function inline(s) {
    let out = '', last = 0, m;
    const re = /(`+)([\s\S]*?)\1|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|\*([^*\n]+?)\*|~~([\s\S]+?)~~|\[([^\]]+)\]\(([^)\s]+)\)|\[(\d{1,2})\]/g;
    while ((m = re.exec(s))) {
      out += esc(s.slice(last, m.index));
      if (m[1]) out += '<code>' + esc(m[2]) + '</code>';
      else if (m[3] !== undefined) out += '<strong>' + inline(m[3]) + '</strong>';
      else if (m[4] !== undefined) out += '<strong>' + inline(m[4]) + '</strong>';
      else if (m[5] !== undefined) out += '<em>' + inline(m[5]) + '</em>';
      else if (m[6] !== undefined) out += '<del>' + inline(m[6]) + '</del>';
      else if (m[9] !== undefined) out += '<sup class="cite" data-cite="' + m[9] + '">' + m[9] + '</sup>';
      else out += '<a href="' + safeUrl(m[8]) + '" target="_blank" rel="noopener noreferrer">' + inline(m[7]) + '</a>';
      last = re.lastIndex;
    }
    return out + esc(s.slice(last));
  }

  /* ---------- 语法高亮（输入为已转义的 HTML） ---------- */
  const SPAN = (cls, s) => '<span class="' + cls + '">' + s + '</span>';
  function hlPy(s) {
    return s.replace(/(#[^\n]*)|(&quot;&quot;&quot;[\s\S]*?&quot;&quot;&quot;|&#39;&#39;&#39;[\s\S]*?&#39;&#39;&#39;|&quot;(?:[^&\n]|&(?!quot;))*?&quot;|&#39;(?:[^&\n]|&(?!#39;))*?&#39;)|\b(def|class|return|import|from|as|if|elif|else|for|while|in|not|and|or|is|None|True|False|break|continue|pass|lambda|with|try|except|finally|raise|yield|global|nonlocal|assert|del)\b|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)(?=\()/g,
      (m, c, str, kw, num, fn) => c ? SPAN('t-c', c) : str ? SPAN('t-s', str) : kw ? SPAN('t-k', kw) : num ? SPAN('t-n', num) : SPAN('t-f', fn));
  }
  function hlJs(s) {
    return s.replace(/(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(&quot;(?:[^&\n]|&(?!quot;))*?&quot;|&#39;(?:[^&\n]|&(?!#39;))*?&#39;|`[^`\n]*?`)|\b(const|let|var|function|return|if|else|for|while|class|new|this|import|from|export|default|async|await|try|catch|throw|typeof|null|undefined|true|false|switch|case|break|continue|do|in|of|void|static|extends|super)\b|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_$][\w$]*)(?=\()/g,
      (m, c, str, kw, num, fn) => c ? SPAN('t-c', c) : str ? SPAN('t-s', str) : kw ? SPAN('t-k', kw) : num ? SPAN('t-n', num) : SPAN('t-f', fn));
  }
  function hlHtml(s) {
    return s.replace(/(&lt;!--[\s\S]*?--&gt;)|(&lt;\/?[\w:-]+)((?:[^&]|&(?!gt;))*?)(\/?&gt;)/g, (m, cm, tag, attrs, end) => {
      if (cm) return SPAN('t-c', cm);
      attrs = attrs.replace(/([\w:.-]+)(\s*=\s*)(&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)/g, (m2, a, eq, v) => SPAN('t-a', a) + eq + SPAN('t-s', v));
      return SPAN('t-t', tag) + attrs + SPAN('t-t', end);
    });
  }
  function highlight(code, lang) {
    const s = esc(code);
    if (lang === 'python' || lang === 'py') return hlPy(s);
    if (lang === 'html' || lang === 'htm') return hlHtml(s);
    if (['js', 'javascript', 'ts', 'json', 'css', 'bash', 'sh'].includes(lang)) return hlJs(s);
    return s;
  }

  /* ---------- 代码卡片 ---------- */
  function codeCard(lang, code, closed, final) {
    const label = LANG[lang] || (lang ? lang.toUpperCase() : 'TEXT');
    const isPy = lang === 'python' || lang === 'py';
    if (lang === 'html' || lang === 'htm') {
      /* 默认停在「代码」：预览里的页面常引用外部资源，自动加载又慢又容易卡住，点「预览」才现场生成 */
      const live = final && closed;
      return '<div class="code-card html-card' + (live ? ' live' : '') + '" data-lang="html">' +
        '<div class="code-head"><span class="code-dots"><i></i><i></i><i></i></span><span class="code-lang">HTML</span>' +
        '<div class="code-btns"><div class="mini-seg"><button class="cb" data-act="preview">预览</button><button class="cb on" data-act="source">代码</button></div>' +
        '<button class="cb" data-act="copy">' + icon('copy') + '复制</button></div></div>' +
        '<div class="html-view hidden"><div class="html-load"><i></i>正在加载预览…</div><div class="html-live">实时预览</div></div>' +
        '<div class="html-pending hidden"><i></i>正在生成页面…</div>' +
        '<pre><code>' + (final ? highlight(code, 'html') : esc(code)) + '</code></pre></div>';
    }
    return '<div class="code-card" data-lang="' + esc(lang || 'text') + '">' +
      '<div class="code-head"><span class="code-dots"><i></i><i></i><i></i></span><span class="code-lang">' + esc(label) + '</span>' +
      '<div class="code-btns">' + (isPy ? '<button class="cb run" data-act="run">' + icon('play') + '运行</button>' : '') +
      '<button class="cb" data-act="copy">' + icon('copy') + '复制</button></div></div>' +
      '<pre><code>' + (final ? highlight(code, lang) : esc(code)) + '</code></pre>' +
      (isPy ? '<div class="code-out" hidden></div>' : '') + '</div>';
  }

  const splitRow = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(x => x.trim());
  const isSep = l => l.includes('-') && /^[\s|:-]+$/.test(l);
  const isList = l => /^(\s*)([-*+]|\d+[.)])\s+/.test(l);

  function parseList(lines, start) {
    let i = start;
    const base = lines[start].match(/^(\s*)/)[1].length;
    function level(indent) {
      let html = '', type = null;
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!m) break;
        const ind = m[1].replace(/\t/g, '  ').length;
        if (ind < indent) break;
        if (ind > indent) { const sub = level(ind); html = html.replace(/<\/li>$/, sub + '</li>'); continue; }
        const t = /^\d/.test(m[2]) ? 'ol' : 'ul';
        if (type && type !== t) break;
        type = t;
        let body = m[3], pre = '';
        const tk = body.match(/^\[( |x|X)\]\s+(.*)$/);
        if (tk) { pre = '<span class="ck-box' + (tk[1] === ' ' ? '' : ' on') + '"></span>'; body = tk[2]; }
        html += '<li>' + pre + inline(body) + '</li>';
        i++;
      }
      return '<' + type + '>' + html + '</' + type + '>';
    }
    const html = level(base);
    return [html, i];
  }

  /* ---------- 数学公式：先摘出来占位，Markdown 走完再换回排版 ----------
     支持 $$…$$ / \[…\]（块级）与 \(…\) / $…$（行内）；代码块、行内代码里不认公式；
     流式输出时公式还没闭合就保持源码原样，闭合的那一刻再排版 */
  const TOK = i => '\uE000' + i + '\uE001';
  const MATH_RE = /```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`+[^`\n]*`+|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^\n$`]+?\$/g;
  function protect(src, slots) {
    return src.replace(MATH_RE, (m, off, whole) => {
      if (m[0] === '`') return m;                                   /* 代码原样保留 */
      let body, disp = false;
      if (m.startsWith('$$')) { body = m.slice(2, -2); disp = true; }
      else if (m.startsWith('\\[')) { body = m.slice(2, -2); disp = true; }
      else if (m.startsWith('\\(')) { body = m.slice(2, -2); }
      else {                                                         /* 行内 $…$：别把价格、变量名之类误判成公式 */
        const prev = off > 0 ? whole[off - 1] : '';
        const next = whole[off + m.length] || '';
        if (/[\w$\\]/.test(prev) || /\d/.test(next)) return m;
        body = m.slice(1, -1);
        if (/^\s|\s$/.test(body)) return m;
      }
      if (!body.trim()) return m;
      slots.push({ tex: body.trim(), disp });
      return TOK(slots.length - 1);
    });
  }
  function restore(html, slots) {
    if (!slots.length) return html;
    const put = i => { const s = slots[i]; return s ? MathX.tex(s.tex, s.disp) : ''; };
    /* 独占一段的块级公式去掉 <p> 外壳，避免两层外边距叠在一起 */
    return html.replace(/<p>[ \t]*\uE000(\d+)\uE001[ \t]*<\/p>/g, (m, i) => slots[i] && slots[i].disp ? put(+i) : m)
      .replace(/\uE000(\d+)\uE001/g, (m, i) => put(+i));
  }

  function render(src, opts) {
    const slots = [];
    return restore(renderInner(protect(String(src), slots), opts), slots);
  }

  function renderInner(src, opts) {
    const final = !!(opts && opts.final);
    const lines = String(src).replace(/\r\n?/g, '\n').split('\n');
    let html = '', i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }
      const f = line.match(/^\s*(`{3,}|~{3,})\s*([\w+#-]*)\s*$/);
      if (f) {
        const mark = f[1][0], lang = (f[2] || '').toLowerCase();
        const close = new RegExp('^\\s*' + mark + '{3,}\\s*$');
        const body = []; let j = i + 1;
        while (j < lines.length && !close.test(lines[j])) { body.push(lines[j]); j++; }
        const closed = j < lines.length;
        html += codeCard(lang, body.join('\n'), closed, final);
        i = closed ? j + 1 : j; continue;
      }
      const h = line.match(/^(#{1,4})\s+(.*)$/);
      if (h) { const lv = h[1].length; html += '<h' + lv + '>' + inline(h[2]) + '</h' + lv + '>'; i++; continue; }
      if (/^\s*([-*_])\s*\1\s*\1[\s\S]*$/.test(line) && /^[\s\-*_]+$/.test(line)) { html += '<hr>'; i++; continue; }
      if (line.includes('|') && i + 1 < lines.length && isSep(lines[i + 1])) {
        const head = splitRow(line); i += 2; const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(splitRow(lines[i])); i++; }
        html += '<div class="tbl"><table><thead><tr>' + head.map(c => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>' +
          rows.map(r => '<tr>' + head.map((_, k) => '<td>' + inline(r[k] || '') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
        continue;
      }
      if (/^\s*>\s?/.test(line)) {
        const buf = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        html += '<blockquote>' + renderInner(buf.join('\n'), opts) + '</blockquote>'; continue;
      }
      if (isList(line)) { const r = parseList(lines, i); html += r[0]; i = r[1]; continue; }
      const buf = [];
      while (i < lines.length && lines[i].trim() && !/^\s*(`{3,}|~{3,})/.test(lines[i]) && !/^#{1,4}\s/.test(lines[i]) && !/^\s*>\s?/.test(lines[i]) && !isList(lines[i]) &&
        !(lines[i].includes('|') && i + 1 < lines.length && isSep(lines[i + 1]))) { buf.push(lines[i]); i++; }
      html += '<p>' + inline(buf.join('\n')).replace(/\n/g, '<br>') + '</p>';
    }
    return html;
  }
  return { render, inline };
})();
