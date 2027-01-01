const BRAND_SVG = `<svg class="brand-mark" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" stroke="currentColor" stroke-width="1.5"/><rect x="8.2" y="8.2" width="7.6" height="7.6" transform="rotate(45 12 12)" fill="var(--accent)"/></svg>`;

const SEARCH_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function jsonForScript(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function renderHead({ title, description = '', root = '', extraHead = '' }) {
  const descTag = description
    ? `\n  <meta name="description" content="${esc(description)}">`
    : '';
  const themeScript = `<script>(function(){try{var s=localStorage.getItem('ftf-theme');var t=s==='dark'||s==='light'?s:(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme='light';}})();</script>`;
  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">${descTag}
  <title>${esc(title)}</title>
  ${themeScript}
  <link rel="stylesheet" href="${root}assets/site.css">${extraHead ? `\n  ${extraHead}` : ''}
</head>`;
}

function renderHeader({ root = '', active = '' }) {
  const navItems = [
    { key: 'home', label: '首页', href: `${root}index.html` },
    { key: 'posts', label: '文章', href: `${root}posts/index.html` },
    { key: 'wiki', label: 'LLM Wiki', href: `${root}llm-wiki/index.html` },
    { key: 'bot', label: 'Blog Bot', href: `${root}chatbot.html` },
  ];
  const renderNavLink = (item) => {
    const current = item.key === active ? ' aria-current="page"' : '';
    return `<a href="${item.href}"${current}>${item.label}</a>`;
  };

  return `<header class="site-header">
    <div class="site-header-inner">
      <a class="brand" href="${root}index.html" aria-label="Freeze the Flame 首页">
        ${BRAND_SVG}
        <span class="brand-name">Freeze the Flame</span>
      </a>
      <div class="header-right">
        <nav class="site-nav" aria-label="主导航">
          ${navItems.map(renderNavLink).join('\n          ')}
        </nav>
        <div class="header-actions">
          <button type="button" class="search-trigger" data-search-open aria-label="搜索全站文章" title="搜索全站文章 (Ctrl/⌘ + K)">
            ${SEARCH_ICON_SVG}
            <span class="search-trigger-text">搜索</span>
            <kbd class="search-kbd" data-search-kbd>⌘K</kbd>
          </button>
          <button type="button" class="icon-button" data-theme-toggle aria-label="切换深浅色主题" title="切换深浅色主题">
            <svg class="icon-sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"/></svg>
            <svg class="icon-moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"/></svg>
          </button>
          <button type="button" class="icon-button menu-toggle" data-menu-toggle aria-expanded="false" aria-controls="mobileNav" aria-label="打开导航菜单">
            <svg class="icon-menu" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
            <svg class="icon-close" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
          </button>
        </div>
      </div>
    </div>
    <nav class="mobile-nav" id="mobileNav" data-mobile-nav aria-label="移动端导航" hidden>
      ${navItems.map(renderNavLink).join('\n      ')}
    </nav>
  </header>`;
}

function renderSearchDialog({ totalPosts = 187 } = {}) {
  return `<dialog class="search-dialog" data-search-dialog aria-label="全站文章搜索">
    <div class="search-dialog-bar">
      ${SEARCH_ICON_SVG}
      <input type="search" data-search-input placeholder="搜索标题、标签或摘要…" autocomplete="off" aria-label="搜索关键词">
      <button type="button" class="search-dialog-close" data-search-close aria-label="关闭搜索">Esc</button>
    </div>
    <div class="search-dialog-body" data-search-results>
      <p class="search-hint">输入关键词搜索全部 ${totalPosts} 篇文章。</p>
    </div>
    <div class="search-dialog-foot" aria-hidden="true">
      <span><kbd>↑</kbd><kbd>↓</kbd> 切换</span>
      <span><kbd>Enter</kbd> 打开</span>
      <span><kbd>Esc</kbd> 关闭</span>
    </div>
  </dialog>`;
}

function renderFooter({ root = '' }) {
  return `<footer class="site-footer">
    <div class="site-footer-inner">
      <p class="footer-copy">© 2026 Jiawei Shen · Freeze the Flame</p>
      <nav class="footer-nav" aria-label="页脚导航">
        <a href="${root}posts/index.html">文章索引</a>
        <a href="${root}llm-wiki/index.html">LLM Wiki</a>
        <a href="${root}chatbot.html">Blog Bot</a>
        <a href="${root}sitemap.html">网站地图</a>
        <a href="https://github.com/freezetheflame" target="_blank" rel="noopener noreferrer">GitHub</a>
      </nav>
    </div>
  </footer>`;
}

function renderScripts({ root = '', pageScript = '', includeBotWidget = false, totalPosts = 187 }) {
  const scripts = [];
  scripts.push(`<script src="${root}assets/site.js" defer></script>`);
  if (pageScript) scripts.push(`<script src="${root}${pageScript}" defer></script>`);
  if (includeBotWidget) {
    scripts.push(`<script>window.BLOG_BOT_CONFIG={endpoint:"https://blog-deepseek-bot.jwshen2344.workers.dev/chat",title:"Blog Bot"};</script>`);
    scripts.push(`<script src="${root}assets/chatbot-widget.js" defer></script>`);
  }
  return `${renderSearchDialog({ totalPosts })}\n${scripts.join('\n')}`;
}

module.exports = {
  esc,
  jsonForScript,
  renderHead,
  renderHeader,
  renderFooter,
  renderSearchDialog,
  renderScripts,
};
