
/* ============================================================
   04 Markdown 渲染 + 轻量语法高亮
   支持：标题 / 加粗 / 斜体 / 删除线 / 行内代码 / 链接 / 列表（嵌套、任务项）
        引用 / 分割线 / 表格 / 代码块（Python 可运行）/ HTML 实时预览
   ============================================================ */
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
  const RESIZE_JS = '<script>try{new ResizeObserver(function(){parent.postMessage({__towneeH:document.documentElement.scrollHeight},\"*\")}).observe(document.documentElement)}catch(e){}<\/script>';
  function codeCard(lang, code, closed, final) {
    const label = LANG[lang] || (lang ? lang.toUpperCase() : 'TEXT');
    const isPy = lang === 'python' || lang === 'py';
    if (lang === 'html' || lang === 'htm') {
      const live = final && closed;
      return '<div class="code-card html-card" data-lang="html">' +
        '<div class="code-head"><span class="code-dots"><i></i><i></i><i></i></span><span class="code-lang">HTML · 实时预览</span>' +
        '<div class="code-btns"><div class="mini-seg"><button class="cb on" data-act="preview">预览</button><button class="cb" data-act="source">代码</button></div>' +
        '<button class="cb" data-act="copy">' + icon('copy') + '复制</button></div></div>' +
        (live ? '<div class="html-view"><iframe sandbox="allow-scripts" scrolling="no" srcdoc="' + esc(code + RESIZE_JS) + '"></iframe><div class="html-live">实时预览</div></div>'
              : '<div class="html-pending"><i></i>正在生成页面…</div>') +
        '<pre class="hidden"><code>' + (final ? highlight(code, 'html') : esc(code)) + '</code></pre></div>';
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

  function render(src, opts) {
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
        html += '<blockquote>' + render(buf.join('\n'), opts) + '</blockquote>'; continue;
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
