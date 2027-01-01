const fs = require('fs');
const path = require('path');
const marked = require('marked');
const hljs = require('highlight.js');
const katex = require('katex');
const {
  parseFrontmatter,
  normalizeTags,
  normalizeDate,
  stripInlineMarkdown,
  firstH1,
  extractPreview,
  estimateReadingMinutes,
  shouldIndex,
  findMarkdownFiles,
} = require('./post-metadata.js');
const { collectSortedPosts } = require('./update-posts-index.js');
const {
  esc,
  renderHead,
  renderHeader,
  renderFooter,
  renderScripts,
} = require('./site-layout.js');

// Render display math ($$...$$) and inline math ($...$) with KaTeX.
// Code segments are parked first so ${...}, $1, $(make) etc. are never touched.
function renderMath(content) {
  const parked = [];
  const park = (m) => `\u0000KATEX${parked.push(m) - 1}\u0000`;
  content = content.replace(/```[\s\S]*?```/g, park);
  content = content.replace(/~~~[\s\S]*?~~~/g, park);
  content = content.replace(/`[^`\n]+`/g, park);

  content = content.replace(/\$\$([\s\S]+?)\$\$/g, (_, formula) => {
    try {
      return katex.renderToString(formula.trim(), {
        displayMode: true,
        throwOnError: false,
        output: 'html',
      });
    } catch (e) {
      return `<div class="katex-error">${esc(formula.trim())}</div>`;
    }
  });
  content = content.replace(/\$(.+?)\$/g, (whole, formula) => {
    if (formula.trim().length === 0) return whole;
    try {
      return katex.renderToString(formula.trim(), {
        displayMode: false,
        throwOnError: false,
        output: 'html',
      });
    } catch (e) {
      return `<span class="katex-error">${esc(formula.trim())}</span>`;
    }
  });

  content = content.replace(/\u0000KATEX(\d+)\u0000/g, (_, i) => parked[Number(i)]);
  return content;
}

marked.setOptions({
  highlight(code, lang) {
    const language = hljs.getLanguage(lang) ? lang : 'plaintext';
    return hljs.highlight(code, { language }).value;
  },
  langPrefix: 'hljs language-',
  headerIds: false,
  mangle: false, // deterministic builds (no random email obfuscation)
});

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function relativeRoot(filePath) {
  const posix = filePath.split(path.sep).join('/');
  const depth = posix.split('/').length - 1;
  return depth === 0 ? '' : '../'.repeat(depth);
}

function enhanceHtml(html) {
  // Keep a single page H1 from the template: drop a leading duplicate H1 and demote body H1s to H2.
  let out = html.replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/, '');
  out = out.replace(/<(\/?)h1(\s[^>]*)?>/g, '<$1h2$2>');
  // Collapse adjacent author <hr>s and drop them right before headings so they don't double with hairlines.
  out = out.replace(/(?:\s*<hr\s*\/?>){2,}/gi, '<hr>');
  out = out.replace(/^(?:\s*<hr\s*\/?>)+/i, '');
  out = out.replace(/(?:<hr\s*\/?>\s*)+(?=<h2\b)/gi, '');

  // Stable, Unicode-safe heading IDs + collect h2/h3 for TOC.
  const slugCounts = new Map();
  const headings = [];
  out = out.replace(/<h([234])([^>]*)>([\s\S]*?)<\/h\1>/g, (full, level, attrs, inner) => {
    const plain = decodeEntities(inner.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    const base = plain.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'section';
    const seen = slugCounts.get(base) || 0;
    slugCounts.set(base, seen + 1);
    const id = seen === 0 ? base : `${base}-${seen}`;
    if (level === '2' || level === '3') {
      headings.push({ level: Number(level), id, text: plain });
    }
    return `<h${level}${attrs} id="${id}">${inner}</h${level}>`;
  });

  // Scrollable table wrappers (CSS gives proper padding, hairlines and wrapping text cells).
  out = out
    .replace(/<table>/g, '<div class="table-wrap"><table>')
    .replace(/<\/table>/g, '</table></div>');

  // Lazy-load images without touching existing attributes.
  out = out.replace(/<img\b(?![^>]*\bloading=)([^>]*)>/g, '<img loading="lazy" decoding="async"$1>');

  // Link-wrapped images → lightbox-enabled figures.
  out = out.replace(/<p>\s*<a\s+[^>]*href="([^"]+)"[^>]*>\s*(<img\b[^>]*>)\s*<\/a>\s*<\/p>/g,
    '<p class="img-wrap"><a class="img-link" href="$1">$2</a></p>');
  // Bare standalone images → wrap in link for lightbox / no-JS fallback.
  out = out.replace(/<p>(<img\b[^>]*>)\s*<\/p>/g, (full, imgTag) => {
    const m = /\bsrc="([^"]*)"/.exec(imgTag) || /\bsrc='([^']*)'/.exec(imgTag);
    const src = m ? m[1] : '';
    if (!src) return full;
    return `<p class="img-wrap"><a class="img-link" href="${src}">${imgTag}</a></p>`;
  });

  return { html: out, headings };
}

function buildToc(headings) {
  let items = headings;
  if (items.length > 45) items = items.filter((h) => h.level === 2);
  if (items.length < 3) return { desktop: '', mobile: '', count: items.length };

  const linkHtml = (item) =>
    `<a class="toc-h${item.level}" href="#${esc(item.id)}">${esc(item.text)}</a>`;
  const listInner = items.map(linkHtml).join('');

  const desktop = `<aside class="article-aside" aria-label="本文目录">
        <nav class="toc">
          <p class="toc-title">本文目录</p>
          <div class="toc-list">${listInner}</div>
        </nav>
      </aside>`;

  const mobile = `<details class="toc-mobile">
          <summary>本文目录（${items.length}）</summary>
          <div class="toc-mobile-body">${listInner}</div>
        </details>`;

  return { desktop, mobile, count: items.length };
}

function tagLinksHtml(tags, root) {
  if (!tags.length) return '';
  return tags.map((t) =>
    `<a class="text-tag-link" href="${root}posts/index.html?tag=${encodeURIComponent(t)}">${esc(t)}</a>`
  ).join('');
}

function createHtmlTemplate(filePath, meta, htmlContent, headings, neighbors, totalPosts) {
  const root = relativeRoot(filePath);
  const { title, date, tags, readingMinutes, preview } = meta;
  const hasMath = htmlContent.includes('class="katex');
  const extraHead = hasMath
    ? `<link rel="stylesheet" href="${root}assets/vendor/katex/katex.min.css">`
    : '';

  const year = date ? date.slice(0, 4) : '';
  const crumbTail = year
    ? `<a href="${root}posts/index.html?year=${esc(year)}">${esc(year)}</a>`
    : '<span>正文</span>';

  const toc = buildToc(headings);

  const metaBits = [];
  if (date) metaBits.push(`<time datetime="${esc(date)}">${esc(date)}</time>`);
  if (readingMinutes) metaBits.push('<span class="dot" aria-hidden="true">·</span>', `<span>约 ${readingMinutes} 分钟阅读</span>`);

  const headerTags = tags.length
    ? `\n        <div class="text-tag-links">${tagLinksHtml(tags, root)}</div>`
    : '';

  const navCards = [];
  if (neighbors.older) {
    navCards.push(`<a class="post-nav-card prev" href="${root}${neighbors.older.path}">
          <span class="post-nav-label">较早一篇</span>
          <span class="post-nav-title">${esc(neighbors.older.title)}</span>
        </a>`);
  }
  if (neighbors.newer) {
    navCards.push(`<a class="post-nav-card next" href="${root}${neighbors.newer.path}">
          <span class="post-nav-label">较新一篇</span>
          <span class="post-nav-title">${esc(neighbors.newer.title)}</span>
        </a>`);
  }

  return `${renderHead({
    title: `${title} | Freeze the Flame`,
    description: preview,
    root,
    extraHead,
  })}
<body data-root="${root}">
  ${renderHeader({ root, active: 'posts' })}

  <main class="article-shell">
    <nav class="article-breadcrumb" aria-label="面包屑">
      <a href="${root}posts/index.html">文章</a>
      <span class="sep" aria-hidden="true">/</span>
      ${crumbTail}
    </nav>

    <div class="article-layout${toc.desktop ? ' has-toc' : ''}">
      <div class="article-main">
        <header class="article-header">
          <h1 class="article-title">${esc(title)}</h1>
          <div class="article-meta">${metaBits.join('')}</div>${headerTags}
        </header>

        ${toc.mobile}

        <article class="prose">
${htmlContent}
        </article>

        <footer class="article-footer">
          ${tags.length ? `<div class="article-footer-tags"><span>标签</span><div class="text-tag-links">${tagLinksHtml(tags, root)}</div></div>` : ''}
          ${navCards.length ? `<nav class="post-nav" aria-label="相邻文章">${navCards.join('\n          ')}</nav>` : ''}
          <p class="article-back"><a href="${root}posts/index.html">← 返回全部文章</a></p>
        </footer>
      </div>
      ${toc.desktop}
    </div>
  </main>

  ${renderFooter({ root })}
  ${renderScripts({ root, includeBotWidget: true, totalPosts })}
</body>
</html>`;
}

function processMarkdownFile(filePath, neighborsByPath = new Map(), totalPosts = 187) {
  const posix = filePath.split(path.sep).join('/');
  const raw = fs.readFileSync(posix, 'utf8');
  const { frontmatter: fm, body } = parseFrontmatter(raw);

  const h1 = firstH1(body);
  const title = stripInlineMarkdown(String(
    (typeof fm.title === 'string' && fm.title.trim()) || h1 || path.basename(posix, '.md')
  ));
  const date = normalizeDate(fm.date, path.dirname(posix));
  const tags = normalizeTags(fm.tags);
  const readingMinutes = estimateReadingMinutes(body);
  const preview = extractPreview(body, fm.description, 150);

  let rendered = marked.parse(renderMath(body));
  const { html: htmlContent, headings } = enhanceHtml(rendered);

  const htmlPath = posix.replace(/\.md$/, '.html');
  const neighbors = neighborsByPath.get(htmlPath) || {};
  const fullHtml = createHtmlTemplate(
    posix,
    { title, date, tags, readingMinutes, preview },
    htmlContent,
    headings,
    neighbors,
    totalPosts
  );
  fs.writeFileSync(posix.replace(/\.md$/, '.html'), fullHtml);
  return htmlPath;
}

function main() {
  const sorted = collectSortedPosts();
  const neighborsByPath = new Map();
  sorted.forEach((p, idx) => {
    neighborsByPath.set(p.path, {
      older: sorted[idx + 1] || null,
      newer: sorted[idx - 1] || null,
    });
  });

  const files = findMarkdownFiles('posts').sort();
  let count = 0;
  for (const f of files) {
    processMarkdownFile(f, neighborsByPath, sorted.length);
    count++;
  }
  require('./update-posts-index.js').main();
  require('./update-static-pages.js').main();
  console.log(`Markdown to HTML conversion completed (${count} files).`);
}

if (require.main === module) {
  main();
}

module.exports = { main, processMarkdownFile, renderMath, enhanceHtml };
