
/* ============================================================
   08 演示回复引擎（本地模拟流式输出）
   接入真实模型时：把 Mock.pick() 换成你的接口即可，其余动效与渲染无需改动
   ============================================================ */
const Mock = (() => {
  const LOGIN_HTML = [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<style>',
    '  *{box-sizing:border-box}',
    '  body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,"PingFang SC",sans-serif;',
    '    background:linear-gradient(135deg,#e6f7fc,#f1eaff 55%,#ffeef4);overflow:hidden}',
    '  .blob{position:fixed;width:260px;height:260px;border-radius:50%;filter:blur(60px);opacity:.55;animation:float 8s ease-in-out infinite}',
    '  .b1{background:#38C1E2;top:-70px;left:-70px}',
    '  .b2{background:#D0438D;bottom:-90px;right:-70px;animation-delay:-4s}',
    '  .card{position:relative;width:min(300px,86vw);padding:30px 26px;border-radius:28px;background:rgba(255,255,255,.74);',
    '    -webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);box-shadow:0 24px 60px -16px rgba(112,63,168,.35);',
    '    animation:rise .9s cubic-bezier(.16,1,.3,1) both}',
    '  h2{margin:0 0 4px;font-size:22px}',
    '  p{margin:0 0 22px;font-size:13px;color:#667}',
    '  label{display:block;font-size:12px;color:#667;margin:0 0 6px 4px}',
    '  input{width:100%;height:46px;margin-bottom:14px;padding:0 16px;border-radius:16px;border:1.5px solid #e3e6ee;background:#fff;font-size:15px;outline:0;',
    '    transition:border-color .25s,box-shadow .25s}',
    '  input:focus{border-color:#703FA8;box-shadow:0 0 0 4px rgba(112,63,168,.14)}',
    '  button{width:100%;height:48px;border:0;border-radius:16px;color:#fff;font-size:16px;font-weight:600;cursor:pointer;',
    '    background:linear-gradient(100deg,#38C1E2,#703FA8,#D0438D,#E6A249);background-size:220% 100%;animation:flow 5s ease infinite;transition:transform .3s}',
    '  button:active{transform:scale(.96)}',
    '  .foot{margin-top:16px;text-align:center;font-size:12px;color:#889}',
    '  .foot a{color:#703FA8;text-decoration:none}',
    '  @keyframes rise{from{opacity:0;transform:translateY(26px) scale(.96)}to{opacity:1;transform:none}}',
    '  @keyframes flow{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}',
    '  @keyframes float{0%,100%{transform:translate(0,0)}50%{transform:translate(24px,18px)}}',
    '</style>',
    '</head>',
    '<body>',
    '  <div class="blob b1"></div><div class="blob b2"></div>',
    '  <div class="card">',
    '    <h2>欢迎回来</h2>',
    '    <p>登录你的 Townee 账号</p>',
    '    <label>邮箱</label>',
    '    <input type="email" placeholder="you@townee.ai">',
    '    <label>密码</label>',
    '    <input type="password" placeholder="••••••••">',
    '    <button>登 录</button>',
    '    <div class="foot">还没有账号？<a href="javascript:void(0)">立即注册</a></div>',
    '  </div>',
    '  <script>document.querySelector("button").onclick=function(){var b=this;b.textContent="登录中…";setTimeout(function(){b.textContent="欢迎回来 ✓"},900)}<\/script>',
    '</body>',
    '</html>'
  ].join('\n');

  const GUESS_PY = [
    'import random',
    '',
    'def guess_number():',
    '    answer = random.randint(1, 100)',
    '    print("我想好了一个 1~100 之间的数")',
    '',
    '    for i in range(1, 8):',
    '        n = int(input(f"第 {i} 次猜："))',
    '        if n > answer:',
    '            print("太大了")',
    '        elif n < answer:',
    '            print("太小了")',
    '        else:',
    '            print(f"恭喜你，第 {i} 次就猜对了！")',
    '            return',
    '    print("机会用完了，答案是", answer)',
    '',
    'guess_number()'
  ].join('\n');

  const FIB_PY = [
    'def fib(n):',
    '    """返回前 n 个斐波那契数"""',
    '    a, b, out = 0, 1, []',
    '    for _ in range(n):',
    '        out.append(a)',
    '        a, b = b, a + b',
    '    return out',
    '',
    'print(fib(10))'
  ].join('\n');

  const R = {};
  R.html = {
    thinking: '用户想要一个「带动画的登录页」，并且希望能直接预览。\n先确定视觉基调：玻璃拟态卡片 + 品牌渐变，和 Townee 的圆角风格保持一致。\n动画分三层：背景光斑漂浮、卡片上浮入场、按钮流光。\n再补一个按钮点击反馈，让预览可交互。\n最后给出设计说明和参数表。',
    answer: [
      '这里为你做了一个**带入场动画的登录页**，下方可以直接实时预览，也可以切到「代码」查看源码。',
      '',
      '```html',
      LOGIN_HTML,
      '```',
      '',
      '### 设计说明',
      '',
      '- **玻璃拟态卡片**：半透明 + 背景模糊，圆角 `28px`',
      '- **入场动画**：卡片从下方 `26px` 上浮并淡入，回弹缓动',
      '- **流光按钮**：品牌渐变在按钮上缓慢流动，按下有缩放反馈',
      '- **背景光斑**：两团模糊色块缓慢漂浮，避免页面呆板',
      '',
      '| 元素 | 动画 | 时长 |',
      '| --- | --- | --- |',
      '| 卡片 | 上浮 + 淡入 | 0.9s |',
      '| 按钮 | 渐变流光 | 5s 循环 |',
      '| 光斑 | 漂浮位移 | 8s 循环 |',
      '',
      '需要我把它改成**深色模式**，或者加上「验证码登录」吗？'
    ].join('\n')
  };
  R.python = {
    thinking: '需求是「猜数字小游戏」，重点是代码能直接跑、规则清晰。\n用 random.randint 生成答案，循环 7 次给机会。\n每次比较后给出「太大了 / 太小了」的提示。\n再附上难度表和二分查找的小技巧。',
    answer: [
      '这是一个可以直接运行的**猜数字小游戏**，点击代码卡片右上角的「运行」查看输出。',
      '',
      '```python',
      GUESS_PY,
      '```',
      '',
      '### 玩法规则',
      '',
      '1. 系统随机生成 `1~100` 的整数',
      '2. 每次输入后提示 **太大了** 或 **太小了**',
      '3. 最多 7 次机会，猜中会告诉你用了几次',
      '',
      '| 难度 | 范围 | 次数上限 |',
      '| --- | --- | --- |',
      '| 简单 | 1 ~ 50 | 10 |',
      '| 普通 | 1 ~ 100 | 7 |',
      '| 困难 | 1 ~ 1000 | 10 |',
      '',
      '> 小技巧：用**二分查找**，最多 7 次一定能猜中。'
    ].join('\n')
  };
  R.table = {
    thinking: '用户要一份「一周学习计划表」，需要能直接照着执行。\n按周一到周日排布，每天拆成 3 个时段，避免堆砌任务。\n把最重要的任务加粗，并在表后补充执行原则。',
    answer: [
      '为你整理了一份**一周学习计划表**，兼顾新知识、复习与休息：',
      '',
      '| 星期 | 上午（90 分钟） | 下午（90 分钟） | 晚上（60 分钟） |',
      '| --- | --- | --- | --- |',
      '| 周一 | **数学 · 新章节** | 英语阅读 2 篇 | 错题整理 |',
      '| 周二 | 语文 · 阅读理解 | **物理 · 专题突破** | 单词听写 |',
      '| 周三 | **数学 · 刷题** | 化学 · 知识点梳理 | 自由阅读 |',
      '| 周四 | 英语 · 语法与写作 | **物理 · 实验题** | 错题整理 |',
      '| 周五 | **本周小测** | 语文 · 古诗文背诵 | 运动 / 放松 |',
      '| 周六 | 薄弱科目专项 | 兴趣拓展 | 复盘本周 |',
      '| 周日 | **下周预习** | 整理笔记 | 休息 |',
      '',
      '### 执行原则',
      '',
      '- **先难后易**：把最费脑的任务放在上午',
      '- **番茄钟**：每 25 分钟专注 + 5 分钟休息',
      '- **周日晚复盘**：只做三件事——本周学会了什么、哪里还卡着、下周先做什么',
      '',
      '> 计划是骨架，不是枷锁。哪天没完成，**顺延而不是放弃**。'
    ].join('\n')
  };
  R.explain = {
    thinking: '要「最通俗」地解释注意力机制，不能一上来就丢公式。\n先用「在图书馆找资料」的比喻建立直觉。\n再说明它解决了 RNN 的长距离依赖问题。\n最后用一张对比表收束，附一个公式帮助想深入的人。',
    answer: [
      '### 一句话版本',
      '',
      '**注意力机制 = 让模型自己决定「此刻该重点看哪里」。**',
      '',
      '想象你在图书馆写论文：桌上有几十本书，你不会一页页全读，而是**根据正在写的那句话**，把目光投向最相关的几本。注意力机制做的就是这件事。',
      '',
      '### 它是怎么工作的',
      '',
      '1. 每个词先变成一个向量（可以理解成「语义坐标」）',
      '2. 当前词向所有词发出「提问」，计算**相关度分数**',
      '3. 分数高的词权重更大，加权求和后得到新的表示',
      '',
      '| 对比 | RNN（循环网络） | Transformer（注意力） |',
      '| --- | --- | --- |',
      '| 处理方式 | 一个词一个词地读 | **所有词同时看** |',
      '| 长距离依赖 | 容易遗忘 | 直接建立联系 |',
      '| 训练速度 | 慢，难以并行 | **快，可并行** |',
      '',
      '如果想看公式，最核心的一行是：',
      '',
      '> `Attention(Q, K, V) = softmax(QKᵀ / √d) · V`',
      '',
      '其中 `Q` 是提问，`K` 是索引，`V` 是内容。**点积越大，说明越相关。**',
      '',
      '要不要我再用一个具体的句子，演示一遍注意力权重是怎么分布的？'
    ].join('\n')
  };
  R.hello = {
    thinking: '用户在打招呼。\n保持简短，介绍能做的事，并给出可点击的方向。',
    answer: [
      '你好，我是 **Townee**。',
      '',
      '我可以帮你**写代码**、**做表格**、**解释概念**、**生成可预览的 HTML 页面**。在输入框下方可以随时切换「快速」与「深度思考」两种模式。',
      '',
      '想聊点什么？'
    ].join('\n')
  };
  R.image = {
    thinking: '用户发来了图片，但当前是演示环境，没有接入真实的视觉模型。\n如实说明，并给出可继续的方向。',
    answer: [
      '我收到了你发来的 **图片**。',
      '',
      '> 当前为演示环境，图片不会被真实识别。接入视觉模型后，这里会输出对画面内容的描述、OCR 文字提取或改图建议。',
      '',
      '你可以先试试这些能力：',
      '',
      '- 让我写一段 **Python** 并直接运行',
      '- 让我生成一个 **HTML** 页面并实时预览',
      '- 让我整理一张 **表格**'
    ].join('\n')
  };
  R.showcase = {
    thinking: '这是一条通用请求，需要把 Townee 的输出能力完整展示一遍。\n结构上先给结论，再展开细节。\n覆盖加粗、列表、表格、代码块与引用，避免堆砌。',
    answer: [
      '### 结论先行',
      '',
      '这件事可以拆成**三步**：先明确目标，再搭最小可用版本，最后迭代打磨。下面把每一步说清楚，并附上可直接运行的示例。',
      '',
      '#### 1. 明确目标',
      '',
      '- 写下**一句话目标**，删掉所有形容词',
      '- 列出「必须做」和「可以以后做」两张清单',
      '- 给必须做的事排一个**优先级**',
      '',
      '#### 2. 搭最小可用版本',
      '',
      '| 阶段 | 目标 | 产出 |',
      '| --- | --- | --- |',
      '| 第一天 | 能跑通 | 一个可演示的原型 |',
      '| 第一周 | 能用 | 覆盖核心流程 |',
      '| 第一月 | 好用 | 细节与动效打磨 |',
      '',
      '#### 3. 迭代打磨',
      '',
      '```python',
      FIB_PY,
      '```',
      '',
      '> 迭代的关键不是做得更多，而是**每次只改一个变量**，这样才知道是哪一步带来了提升。',
      '',
      '告诉我你的具体目标，我可以把上面的框架落成一份**可执行的计划**。'
    ].join('\n')
  };

  const RUNS = [
    { k: 'guess_number', out: ['欢迎来到猜数字游戏！', '第 1 次猜：50 → 太大了', '第 2 次猜：25 → 太小了', '第 3 次猜：37 → 太小了', '第 4 次猜：43 → 恭喜你，猜对了！'] },
    { k: 'fib(', out: ['[0, 1, 1, 2, 3, 5, 8, 13, 21, 34]'] }
  ];

  /* ---------- 联网搜索（演示数据：站名与标题均为示意） ---------- */
  const SITES = [['百度百科', 'baike.baidu.com', '#4E6EF2'], ['知乎', 'zhihu.com', '#1772F6'], ['维基百科', 'zh.wikipedia.org', '#54595D'], ['新浪科技', 'tech.sina.com.cn', '#D43C39'],
    ['36氪', '36kr.com', '#1F6FEB'], ['少数派', 'sspai.com', '#D93025'], ['人民网', 'people.com.cn', '#C8322B'], ['中国新闻网', 'chinanews.com.cn', '#1E5AA8']];
  function search(prompt) {
    const clean = (prompt || '').replace(/[？?！!。，,、\s]+/g, ' ').trim();
    const topic = clean.slice(0, 14) || '这个问题';
    const suf = /怎么|如何|教程|入门/.test(clean) ? ['教程', '步骤'] : /最新|新闻|现在|今年|202\d/.test(clean) ? ['最新消息', '进展'] : /为什么|是什么|什么是|原理|解释/.test(clean) ? ['是什么', '原理'] : ['详解', '最新进展'];
    const tpl = [(t, k) => t + '：一篇看懂', (t, k) => t + ' 怎么用？详细' + (k === '教程' ? '教程' : '指南'), (t, k) => t + ' 常见问题与注意事项', (t, k) => t + ' 最新整理（2026）', (t, k) => '关于「' + t + '」的几点补充'];
    const steps = suf.map((k, i) => ({
      q: topic + ' ' + k,
      sources: [0, 1, 2].map(j => { const st = SITES[(i * 3 + j) % SITES.length]; return { title: tpl[(i * 2 + j) % tpl.length](topic, k), site: st[0], host: st[1], color: st[2], snippet: '演示条目：围绕「' + topic + ' ' + k + '」的概要说明。接入 DeepSeek 联网搜索后，这里显示真实网页的摘要。' }; })
    }));
    const sources = [];
    steps.forEach(st => st.sources.forEach(x => { if (!sources.some(y => y.title === x.title)) sources.push(x); }));
    return { steps: steps, sources: sources.slice(0, 5) };
  }
  function searchReply(prompt, variant) {
    const s = search(prompt);
    const answer = [(variant > 0 ? '好的，换一个角度整理：' : '根据联网检索到的 ' + s.sources.length + ' 个网页，整理如下：'), '',
      ...s.sources.map((x, i) => (i + 1) + '. **' + x.title + '**：' + x.site + ' 的条目给出了较完整的说明，可以作为切入点 [' + (i + 1) + ']'),
      '', '> 以上内容来自公开网页（演示数据），具体以原文为准。'].join('\n');
    const thinking = ['用户问的是「' + (prompt || '').slice(0, 18) + '」，需要先联网核实最新信息。',
      '第一轮结果以百科和社区讨论为主，再补一轮更具体的资料。',
      '对比几篇内容后可以确定核心结论，整理时保留来源标记。'].join('\n');
    return { thinking: thinking, answer: answer, search: s };
  }
  function pick(prompt, images, mode, variant, searchOn) {
    if (searchOn && !(images && images.length)) return searchReply(prompt, variant);
    const p = (prompt || '').toLowerCase();
    let r;
    if (images && images.length) r = R.image;
    else if (/html|网页|页面|登录页|login/.test(p)) r = R.html;
    else if (/python|代码|猜数字|游戏|脚本|\bpy\b/.test(p)) r = R.python;
    else if (/表格|计划|日程|安排|对比|清单/.test(p)) r = R.table;
    else if (/注意力|机制|解释|原理|为什么|什么是|通俗/.test(p)) r = R.explain;
    else if (/^(你好|嗨|hi|hello|在吗|你是谁)/.test(p)) r = R.hello;
    else r = R.showcase;
    if (variant > 0) {
      return { thinking: '用户希望换一个角度重新回答。\n保留核心结论，但调整切入点与结构。\n这次先给一个更直观的类比，再回到细节。', answer: '好的，换一个角度：\n\n' + r.answer };
    }
    return r;
  }
  function runOutput(code) {
    const r = RUNS.find(x => code.includes(x.k));
    return r ? r.out : ['（演示环境未接入真实解释器，仅展示预设输出）'];
  }
  function cont() {
    return ['', '', '---', '', '**再补充几点：**', '', '1. 上面的方案可以先做**最小可用版本**，再逐步迭代', '2. 如果需要，我可以把它拆成可执行的任务清单', '3. 告诉我你的使用场景（手机 / 电脑 / 平板），我再针对性优化', '', '> 需要我继续展开哪一部分？'].join('\n');
  }
  return { pick, search, runOutput, continue: cont, R };
})();
