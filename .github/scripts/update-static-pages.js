const fs = require('fs');
const path = require('path');
const {
  esc,
  renderHead,
  renderHeader,
  renderFooter,
  renderScripts,
} = require('./site-layout.js');
const { collectSortedPosts, tagCounts } = require('./update-posts-index.js');

const BOT_ENDPOINT = 'https://blog-deepseek-bot.jwshen2344.workers.dev/chat';

function renderChatbotPage(totalPosts) {
  const prompts = [
    ['Triton / GPU 优化阅读顺序', '博客里关于 Triton 和 GPU 内核优化有哪些笔记？帮我按入门到进阶列个阅读顺序。'],
    ['AI Agent 与 AI 编程实践', '博客里关于 AI Agent 和 AI 辅助编程有哪些实践总结？'],
    ['Windows / C++ 踩坑记录', '我在 Windows 上配 C++ / 开发环境遇到问题，博客里有哪些相关踩坑记录？'],
    ['推理与 Transformer 入门', '想理解 LLM 推理和 Transformer 原理，博客里有哪些适合入门的笔记？'],
  ];
  const promptButtons = prompts.map(([label, prompt]) =>
    `<button type="button" class="prompt-chip" data-prompt="${esc(prompt)}">${esc(label)}</button>`
  ).join('\n          ');

  return `${renderHead({
    title: 'Blog Bot | Freeze the Flame',
    description: 'Freeze the Flame 博客助手：聊博客里的技术笔记，或询问一般技术问题。',
    root: '',
    extraHead: '<link rel="stylesheet" href="assets/chatbot.css">',
  })}
<body data-root="">
  ${renderHeader({ root: '', active: 'bot' })}

  <main class="bot-page">
    <header class="page-head">
      <h1 class="page-h1">Blog Bot</h1>
      <p class="page-lead">博客里的问答小助手。每天有使用次数限制，建议一次把问题说清楚；示例问题点击后只会填入输入框，确认后再发送。</p>
    </header>

    <section class="chat-panel" aria-label="Blog Bot 对话">
      <div class="chat-status-bar">
        <span id="chat-status" role="status" aria-live="polite">已就绪</span>
        <span id="quota-hint">每日额度由服务端控制</span>
      </div>

      <ol class="message-list" id="message-list" aria-live="polite">
        <li class="message bot"><div class="message-bubble">你好，我是 Blog Bot。可以问我博客里的 AI Infra、Triton、Agent 安全、C++ 与图形学笔记，也可以聊一般技术问题。</div></li>
      </ol>

      <div class="prompt-suggestions" data-prompt-suggestions>
        <p class="prompt-suggestions-label">试试这些方向</p>
        <div class="prompt-list">
          ${promptButtons}
        </div>
      </div>

      <form class="composer" id="chat-form">
        <label class="sr-only" for="chat-input">输入问题</label>
        <textarea id="chat-input" name="message" rows="2" maxlength="1200" placeholder="输入你的问题…（Enter 发送，Shift + Enter 换行）" required></textarea>
        <div class="composer-actions">
          <span class="composer-hint">Enter 发送 · Shift + Enter 换行</span>
          <button type="submit" class="send-btn">发送</button>
        </div>
      </form>
    </section>
  </main>

  ${renderFooter({ root: '' })}
  <script>window.BLOG_BOT_CONFIG={endpoint:${JSON.stringify(BOT_ENDPOINT)},title:"Blog Bot"};</script>
  ${renderScripts({ root: '', pageScript: 'assets/chatbot.js', includeBotWidget: false, totalPosts })}
</body>
</html>`;
}

function renderSitemapPage(posts, sortedTags) {
  const popular = sortedTags.slice(0, 12).map(([tag, count]) =>
    `<li><a href="posts/index.html?tag=${encodeURIComponent(tag)}">${esc(tag)}（${count}）</a></li>`
  ).join('\n          ');

  const years = Array.from(new Set(posts.map((p) => (p.date ? p.date.slice(0, 4) : '未注明日期')))).sort().reverse();
  const yearItems = years.map((y) =>
    `<li><a href="posts/index.html?year=${encodeURIComponent(y)}">${esc(y)} 年文章</a></li>`
  ).join('\n          ');

  const recent = posts.slice(0, 10).map((p) =>
    `<li><a href="${esc(p.path)}">${esc(p.title)}</a></li>`
  ).join('\n          ');

  return `${renderHead({
    title: '网站地图 | Freeze the Flame',
    description: 'Freeze the Flame 网站导航：首页、文章索引、LLM Wiki、Blog Bot、热门标签与近期文章。',
    root: '',
  })}
<body data-root="">
  ${renderHeader({ root: '', active: '' })}

  <main class="simple-page">
    <header class="page-head">
      <h1 class="page-h1">网站地图</h1>
      <p class="page-lead">从这里到达站内的各个栏目、常用标签和近期笔记。</p>
    </header>

    <div class="sitemap-grid">
      <section class="sitemap-block">
        <h2>栏目</h2>
        <ul>
          <li><a href="index.html">首页</a></li>
          <li><a href="posts/index.html">全部文章（${posts.length} 篇）</a></li>
          <li><a href="llm-wiki/index.html">LLM Wiki 知识库</a></li>
          <li><a href="chatbot.html">Blog Bot 问答助手</a></li>
          <li><a href="https://github.com/freezetheflame/freezetheflame.github.io" target="_blank" rel="noopener noreferrer">GitHub 仓库</a></li>
        </ul>
      </section>

      <section class="sitemap-block">
        <h2>常写标签</h2>
        <ul>
          ${popular}
        </ul>
      </section>

      <section class="sitemap-block">
        <h2>按年份浏览</h2>
        <ul>
          ${yearItems}
        </ul>
      </section>

      <section class="sitemap-block">
        <h2>近期文章</h2>
        <ul>
          ${recent}
        </ul>
      </section>
    </div>
  </main>

  ${renderFooter({ root: '' })}
  ${renderScripts({ root: '', includeBotWidget: false, totalPosts: posts.length })}
</body>
</html>`;
}

function renderWikiIndexPage(totalPosts) {
  return `${renderHead({
    title: 'LLM Wiki | Freeze the Flame',
    description: 'Jiawei Shen 维护的 LLM Wiki：AI 辅助软件测试、Agent 工作模式与相关论文阅读笔记。',
    root: '../',
    extraHead: '<link rel="stylesheet" href="./styles.css">',
  })}
<body data-root="../">
  ${renderHeader({ root: '../', active: 'wiki' })}

  <main class="wiki-shell">
    <div class="wiki-mobile-bar">
      <button type="button" class="wiki-nav-toggle" data-nav-toggle aria-expanded="false" aria-controls="wikiSidebar">
        <span data-nav-toggle-label>展开目录与搜索</span>
        <span aria-hidden="true">▾</span>
      </button>
      <a class="wiki-home-shortcut" href="#/${encodeURIComponent('wiki/index.md')}" data-path="wiki/index.md">Wiki 首页</a>
    </div>

    <div class="wiki-layout">
      <aside class="wiki-sidebar" id="wikiSidebar" data-wiki-nav aria-label="Wiki 导航">
        <div class="wiki-side-head">
          <div class="wiki-side-brand">LLM Wiki</div>
          <div class="wiki-side-updated">更新于 <span data-updated></span></div>
        </div>
        <div class="wiki-search">
          <label class="sr-only" for="wikiSearch">搜索 Wiki 页面</label>
          <input id="wikiSearch" data-search type="search" placeholder="搜索标题、标签或正文…" autocomplete="off">
        </div>
        <div class="wiki-search-meta" data-search-meta hidden>
          <span data-search-count></span>
          <button type="button" class="text-button" data-search-clear>清除</button>
        </div>
        <div class="wiki-nav-body" data-nav-body>
          <nav class="wiki-page-list" data-page-list aria-label="Wiki 页面列表"></nav>
          <div class="wiki-tags-block">
            <p class="wiki-tags-label">按标签筛选</p>
            <div class="wiki-tags" data-tag-list></div>
          </div>
        </div>
      </aside>

      <section class="wiki-reader" aria-label="Wiki 正文">
        <header class="wiki-reader-head">
          <h1 class="wiki-reader-title" data-title>LLM Wiki</h1>
          <p class="wiki-reader-meta" data-meta></p>
        </header>
        <article class="prose wiki-content" data-content></article>
      </section>
    </div>
  </main>

  ${renderFooter({ root: '../' })}
  ${renderScripts({ root: '../', includeBotWidget: false, totalPosts })}
  <script type="module" src="./app.js"></script>
</body>
</html>`;
}

function renderTagRedirectPage(fileName, defaultTag, totalPosts) {
  const initialParams = defaultTag ? `?tag=${encodeURIComponent(defaultTag)}` : '';
  return `${renderHead({
    title: '标签已整理到文章中心 | Freeze the Flame',
    description: '旧标签页已合并到文章中心，自动保留原标签筛选条件跳转。',
    root: '../../',
  })}
<body data-root="../../" data-default-tag="${esc(defaultTag)}">
  ${renderHeader({ root: '../../', active: 'posts' })}

  <main class="simple-page">
    <header class="page-head">
      <h1 class="page-h1">标签页已并入文章中心</h1>
      <p class="page-lead">正在跳转到文章中心并保留标签筛选条件。如果没有自动跳转，请<a id="tagRedirectLink" href="../index.html${esc(initialParams)}">点击这里进入文章中心</a>。</p>
    </header>
  </main>

  ${renderFooter({ root: '../../' })}
  ${renderScripts({ root: '../../', includeBotWidget: false, totalPosts })}
  <script>
  (function () {
    var defaultTag = document.body.getAttribute('data-default-tag') || '';
    var params = new URLSearchParams(window.location.search);
    if (!params.get('tag') && defaultTag) params.set('tag', defaultTag);
    var qs = params.toString();
    var target = '../index.html' + (qs ? '?' + qs : '');
    var link = document.getElementById('tagRedirectLink');
    if (link) link.href = target;
    window.location.replace(target);
  })();
  </script>
</body>
</html>`;
}

function main() {
  const posts = collectSortedPosts();
  const sortedTags = tagCounts(posts);
  const total = posts.length;

  fs.writeFileSync('chatbot.html', renderChatbotPage(total));
  fs.writeFileSync('sitemap.html', renderSitemapPage(posts, sortedTags));
  fs.writeFileSync(path.join('llm-wiki', 'index.html'), renderWikiIndexPage(total));

  const tagDir = path.join('posts', 'tags');
  fs.mkdirSync(tagDir, { recursive: true });
  const tagPages = [
    ['index.html', ''],
    ['入门.html', '入门'],
    ['博客.html', '博客'],
    ['教程.html', '教程'],
  ];
  for (const [name, defaultTag] of tagPages) {
    fs.writeFileSync(path.join(tagDir, name), renderTagRedirectPage(name, defaultTag, total));
  }
  console.log('Generated chatbot.html, sitemap.html, llm-wiki/index.html and posts/tags redirect pages.');
}

if (require.main === module) {
  main();
}

module.exports = { main };
