const fs = require('fs');
const {
  findMarkdownFiles,
  collectPost,
} = require('./post-metadata.js');
const {
  esc,
  jsonForScript,
  renderHead,
  renderHeader,
  renderFooter,
  renderScripts,
} = require('./site-layout.js');

const SEARCH_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;

function tagCounts(posts) {
  const counts = new Map();
  for (const p of posts) {
    for (const t of p.tags) counts.set(t, (counts.get(t) || 0) + 1);
  }
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function compactPosts(posts) {
  return posts.map((p) => ({
    t: p.title,
    d: p.date,
    g: p.tags,
    p: p.preview,
    u: p.path,
    m: p.readingMinutes,
  }));
}

function renderRow(p, root, { hrefPrefix = root } = {}) {
  const dateHtml = p.date
    ? `<time class="post-row-date" datetime="${esc(p.date)}">${esc(p.date)}</time>`
    : '<span class="post-row-date"></span>';
  const previewHtml = p.preview
    ? `\n            <p class="post-row-preview">${esc(p.preview)}</p>`
    : '';
  const tagsHtml = p.tags.length
    ? `\n            <div class="post-row-tags text-tag-links">${p.tags.slice(0, 5).map((t) =>
        `<a class="text-tag-link" href="${root}posts/index.html?tag=${encodeURIComponent(t)}" data-tag="${esc(t)}">${esc(t)}</a>`
      ).join('')}</div>`
    : '';

  return `        <li class="post-row">
          ${dateHtml}
          <div class="post-row-body">
            <h3 class="post-row-title"><a href="${hrefPrefix}${p.path}">${esc(p.title)}</a></h3>${previewHtml}${tagsHtml}
          </div>
          <span class="post-row-arrow" aria-hidden="true">→</span>
        </li>`;
}

function collectSortedPosts() {
  return findMarkdownFiles('posts')
    .map(collectPost)
    .sort((a, b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path));
}

function renderHomepage(posts, sortedTags) {
  const latest = posts.slice(0, 15);
  const rowsHtml = latest.map((p) => renderRow(p, '')).join('\n');
  const popular = sortedTags.filter(([, c]) => c >= 3).slice(0, 12);
  const topicLinks = popular.map(([tag, count]) =>
    `<a href="posts/index.html?tag=${encodeURIComponent(tag)}">${esc(tag)}<span>${count}</span></a>`
  ).join('\n          ');

  return `${renderHead({
    title: 'Freeze the Flame — Jiawei Shen 的技术手记',
    description: 'Jiawei Shen 的个人博客：AI Infra、推理系统、Agent 安全、C++ 与图形学的学习笔记和工程实践。',
    root: '',
  })}
<body data-root="">
  ${renderHeader({ root: '', active: 'home' })}

  <main class="home-shell">
    <section class="masthead">
      <h1 class="masthead-title">Jiawei Shen 的技术手记</h1>
      <p class="masthead-lead">南京大学研究生，关注 AI Infra、推理系统与 Agent 安全，也记录 C++、图形学和系统底层的实验与踩坑。</p>
      <div class="masthead-meta">
        <span>共 ${posts.length} 篇笔记，持续更新</span>
        <a href="llm-wiki/index.html">另维护了一份 LLM 专题 Wiki →</a>
      </div>
    </section>

    <nav class="topic-strip" aria-label="常写主题">
      <span class="topic-label">常写主题</span>
      <div class="topic-links">
          ${topicLinks}
      </div>
    </nav>

    <section class="home-posts" aria-label="文章列表">
      <div class="section-bar">
        <h2>最新文章<span class="section-count" id="visibleCount">共 ${posts.length} 篇</span></h2>
        <div class="inline-search">
          ${SEARCH_ICON}
          <label class="sr-only" for="homeSearch">搜索全部文章</label>
          <input type="search" id="homeSearch" placeholder="搜索全部 ${posts.length} 篇文章…" autocomplete="off">
          <button type="button" class="inline-search-clear" id="homeSearchClear" aria-label="清除搜索" hidden>×</button>
        </div>
      </div>

      <div class="active-filter-bar" id="homeActiveFilters" hidden></div>

      <ul class="post-rows" id="postList" data-home-posts>
${rowsHtml}
      </ul>

      <div class="empty-state" id="homeEmpty" hidden>
        <p>没有找到匹配的文章。</p>
        <a href="posts/index.html">前往文章中心浏览全部文章</a>
      </div>

      <div class="home-list-footer">
        <a id="homeFooterLink" href="posts/index.html">查看全部 ${posts.length} 篇文章 →</a>
      </div>
    </section>
  </main>

  ${renderFooter({ root: '' })}
  <script type="application/json" id="posts-data">${jsonForScript(compactPosts(posts))}</script>
  ${renderScripts({ root: '', pageScript: 'assets/blog-index.js', includeBotWidget: false, totalPosts: posts.length })}
</body>
</html>`;
}

function renderPostsPage(posts, sortedTags) {
  const root = '../';
  const tagOptions = sortedTags.map(([tag, count]) =>
    `<option value="${esc(tag)}">${esc(tag)}（${count}）</option>`
  ).join('');

  const yearCounts = new Map();
  posts.forEach((p) => {
    const y = p.date ? p.date.slice(0, 4) : '未注明日期';
    yearCounts.set(y, (yearCounts.get(y) || 0) + 1);
  });
  const years = Array.from(yearCounts.keys()).sort().reverse();
  const yearOptions = years.map((y) => `<option value="${esc(y)}">${esc(y)}</option>`).join('');

  const groups = new Map();
  for (const p of posts) {
    const y = p.date ? p.date.slice(0, 4) : '未注明日期';
    if (!groups.has(y)) groups.set(y, []);
    groups.get(y).push(p);
  }
  const groupsHtml = Array.from(groups.entries()).map(([year, group]) => {
    const rows = group.map((p) => renderRow(p, root)).join('\n');
    return `      <section class="year-group">
        <h2 class="year-heading">${esc(year)}<span>${group.length} 篇</span></h2>
        <ul class="post-rows">
${rows}
        </ul>
      </section>`;
  }).join('\n');

  const popularBtns = sortedTags.filter(([, c]) => c >= 3).slice(0, 12).map(([tag, count]) =>
    `<button type="button" class="topic-filter-btn" data-tag="${esc(tag)}" aria-pressed="false">${esc(tag)}<span>${count}</span></button>`
  ).join('\n        ');

  return `${renderHead({
    title: '文章 | Freeze the Flame',
    description: `Freeze the Flame 全部 ${posts.length} 篇文章索引，支持关键词、标签与年份筛选。`,
    root,
  })}
<body data-root="${root}">
  ${renderHeader({ root, active: 'posts' })}

  <main class="archive-shell" data-archive-posts>
    <header class="page-head">
      <h1 class="page-h1">文章</h1>
      <p class="page-lead">全部 ${posts.length} 篇笔记，按时间倒序排列。支持关键词、标签与年份筛选，筛选条件会同步到网址，方便直接分享。</p>
    </header>

    <section class="archive-toolbar" aria-label="筛选文章">
      <div class="filter-controls">
        <div class="inline-search">
          ${SEARCH_ICON}
          <label class="sr-only" for="searchInput">搜索文章</label>
          <input type="search" id="searchInput" placeholder="搜索标题、标签或摘要…" autocomplete="off">
          <button type="button" class="inline-search-clear" id="searchClear" aria-label="清除搜索" hidden>×</button>
        </div>
        <div class="select-wrap">
          <label class="sr-only" for="tagSelect">按标签筛选</label>
          <select id="tagSelect">
            <option value="">全部标签（${posts.length}）</option>
            ${tagOptions}
          </select>
        </div>
        <div class="select-wrap">
          <label class="sr-only" for="yearSelect">按年份筛选</label>
          <select id="yearSelect">
            <option value="">全部年份</option>
            ${yearOptions}
          </select>
        </div>
      </div>

      <div class="popular-tags">
        <span class="popular-tags-label">常见主题</span>
        ${popularBtns}
      </div>

      <div class="archive-status">
        <p id="postCount" aria-live="polite">共 ${posts.length} 篇文章</p>
        <div class="active-filter-bar" id="activeFilters" hidden></div>
      </div>
    </section>

    <noscript><p class="page-lead">未启用 JavaScript 时已展示全部文章；关键词搜索与筛选需要启用 JavaScript。</p></noscript>

    <div class="archive-results" id="archiveResults">
${groupsHtml}
    </div>

    <div class="empty-state" id="archiveEmpty" hidden>
      <p>没有找到同时满足这些条件的文章，试试减少关键词或更换标签。</p>
      <button type="button" class="text-button" id="archiveEmptyClear">清除全部筛选</button>
    </div>

    <div class="archive-more" id="archiveMore" hidden>
      <button type="button" class="load-more-btn" id="loadMoreBtn">加载更多</button>
    </div>
  </main>

  ${renderFooter({ root })}
  <script type="application/json" id="posts-data">${jsonForScript(compactPosts(posts))}</script>
  ${renderScripts({ root, pageScript: 'assets/blog-index.js', includeBotWidget: false, totalPosts: posts.length })}
</body>
</html>`;
}

function writeDataJson(posts) {
  const data = posts.map((p) => ({
    title: p.title,
    date: p.date,
    tags: p.tags,
    path: p.path.replace(/^posts\//, ''),
    preview: p.preview,
    readingMinutes: p.readingMinutes,
  }));
  fs.writeFileSync('posts/data.json', JSON.stringify(data));
  return data.length;
}

function main() {
  const posts = collectSortedPosts();
  const sortedTags = tagCounts(posts);
  writeDataJson(posts);
  fs.writeFileSync('posts/index.html', renderPostsPage(posts, sortedTags));
  fs.writeFileSync('index.html', renderHomepage(posts, sortedTags));
  console.log(`Generated posts/data.json, posts/index.html and index.html (${posts.length} posts, ${sortedTags.length} canonical tags).`);
  return posts;
}

if (require.main === module) {
  main();
}

module.exports = { main, collectSortedPosts, tagCounts, compactPosts, renderRow };
