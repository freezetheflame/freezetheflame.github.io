import {
  columnPages,
  escapeHtml,
  getTOCItems,
  markdownToHtml,
  readerPages,
  searchPages,
} from "./wiki-core.js";
import { wikiManifest } from "./wiki-data.js";

const HOME_PATH = "wiki/index.md";
const HOME_LABEL = "LLM Wiki";

const state = {
  pages: wikiManifest.pages,
  readerPages: readerPages(wikiManifest.pages),
  loaded: new Map(),
  currentPath: HOME_PATH,
};

const pageList = document.querySelector("[data-page-list]");
const tagList = document.querySelector("[data-tag-list]");
const searchInput = document.querySelector("[data-search]");
const searchMeta = document.querySelector("[data-search-meta]");
const searchCount = document.querySelector("[data-search-count]");
const searchClear = document.querySelector("[data-search-clear]");
const content = document.querySelector("[data-content]");
const title = document.querySelector("[data-title]");
const meta = document.querySelector("[data-meta]");
const updatedEl = document.querySelector("[data-updated]");
const wikiNav = document.querySelector("[data-wiki-nav]");
const navToggle = document.querySelector("[data-nav-toggle]");
const navToggleLabel = document.querySelector("[data-nav-toggle-label]");

const tagButtons = new Map();

const NAV_SECTIONS = [
  { label: "Home", match: (p) => p.path === "wiki/index.md" || p.path === "wiki/overview.md" || p.path === "wiki/log.md" },
  { label: "Concepts", prefix: "wiki/concepts/" },
  { label: "AI SE Testing", prefix: "wiki/columns/ai-se-testing/" },
  { label: "Agent Work Patterns", prefix: "wiki/columns/agent-work-patterns/" },
  { label: "Vibe Code Maintenance", prefix: "wiki/columns/vibe-code-maintenance/" },
  { label: "Sources", prefix: "wiki/sources/" },
  { label: "Workflows", prefix: "wiki/workflows/" },
];

function getSectionForPage(page) {
  for (const sec of NAV_SECTIONS) {
    if (sec.match) { if (sec.match(page)) return sec.label; }
    else if (sec.prefix && page.path.startsWith(sec.prefix)) return sec.label;
  }
  return null;
}

function setMobileNav(open) {
  if (!wikiNav || !navToggle) return;
  wikiNav.dataset.open = open ? "true" : "false";
  navToggle.setAttribute("aria-expanded", String(open));
  if (navToggleLabel) navToggleLabel.textContent = open ? "收起目录与搜索" : "展开目录与搜索";
}

async function init() {
  if (updatedEl) updatedEl.textContent = wikiManifest.updated;
  renderTags();
  renderPageList(state.readerPages);

  searchInput.addEventListener("input", handleSearch);
  if (searchClear) {
    searchClear.addEventListener("click", () => {
      searchInput.value = "";
      handleSearch();
      searchInput.focus();
    });
  }
  if (navToggle) {
    navToggle.addEventListener("click", () => setMobileNav(wikiNav.dataset.open !== "true"));
  }
  window.addEventListener("resize", () => {
    if (window.innerWidth > 960) setMobileNav(false);
  });

  window.addEventListener("hashchange", route);
  document.addEventListener("click", (event) => {
    if (event.target.closest("a[data-path]") && window.innerWidth <= 960) setMobileNav(false);
  });

  await route();
  prefetchReaderPages();
}

async function route() {
  const raw = location.hash.startsWith("#/") ? location.hash.slice(2) : "";
  let path = HOME_PATH;
  if (raw) {
    try { path = decodeURIComponent(raw); } catch (_) { path = raw; }
  }
  const changed = path !== state.currentPath || !state.renderedOnce;
  state.currentPath = path;
  await renderPage(path);
  state.renderedOnce = true;
  if (changed) {
    const htmlEl = document.documentElement;
    const prevBehavior = htmlEl.style.scrollBehavior;
    htmlEl.style.scrollBehavior = "auto";
    window.scrollTo(0, 0);
    htmlEl.style.scrollBehavior = prevBehavior;
  }
  renderPageList(searchPages(state.readerPages, searchInput.value));
  scrollActiveLinkIntoView();
}

async function renderPage(path) {
  const page = state.pages.find((item) => item.path === path);
  let markdown;
  try {
    markdown = await loadMarkdown(path);
  } catch (error) {
    title.textContent = "无法加载该页面";
    meta.textContent = path;
    content.innerHTML = `<p class="wiki-error">暂时无法读取 <code>${escapeHtml(path)}</code>。请从左侧目录选择其他页面，或返回 <a href="#/${encodeURIComponent(HOME_PATH)}" data-path="${HOME_PATH}">Wiki 首页</a>。</p>`;
    document.title = "页面未找到 | LLM Wiki | Freeze the Flame";
    return;
  }
  if (path !== state.currentPath) return;

  let displayTitle;
  if (page) {
    displayTitle = path === HOME_PATH ? HOME_LABEL : page.title;
    meta.textContent = `${page.path}${page.tags.length ? "  ·  " + page.tags.map((t) => `#${t}`).join(" ") : ""}`;
  } else {
    const h1 = /^#\s+(.+)$/m.exec(markdown);
    displayTitle = h1 ? h1[1].trim() : path.split("/").pop().replace(/\.md$/, "");
    meta.textContent = path;
  }
  title.textContent = displayTitle;
  document.title = `${displayTitle} | LLM Wiki | Freeze the Flame`;

  if (path === HOME_PATH) {
    content.innerHTML = renderHome();
  } else {
    const useTOC = !path.startsWith("agent/");
    const tocHtml = useTOC ? renderTOCDisclosure(markdown) : "";
    const crumb = buildBreadcrumb(page, path);
    content.innerHTML = crumb + tocHtml + markdownToHtml(markdown, {
      skipFirstH1: true,
      currentPath: path,
    });
  }

  content.querySelectorAll("a[href^='#']").forEach((link) => {
    const href = link.getAttribute("href") || "";
    if (href.startsWith("#/")) return;
    link.addEventListener("click", (event) => {
      event.preventDefault();
      let id = href.slice(1);
      try { id = decodeURIComponent(id); } catch (_) {}
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        content.querySelectorAll(".wiki-toc-body a").forEach((a) => a.classList.toggle("is-active", a === link));
      }
    });
  });

  if (window.FTFEnhanceCodeBlocks) window.FTFEnhanceCodeBlocks(content);
}

function renderTOCDisclosure(markdown) {
  const items = getTOCItems(markdown, { skipFirstH1: true });
  if (items.length < 3) return "";
  const openAttr = window.matchMedia("(min-width: 961px)").matches ? " open" : "";
  const links = items.map((item) =>
    `<a class="${item.level === 2 ? "toc-h2" : "toc-h3"}" href="#${encodeURIComponent(item.id)}">${escapeHtml(item.text)}</a>`
  ).join("");
  return `<details class="wiki-toc"${openAttr}><summary>本页目录<span>${items.length} 节</span></summary><nav class="wiki-toc-body" aria-label="本页目录">${links}</nav></details>`;
}

async function loadMarkdown(path) {
  if (state.loaded.has(path)) return state.loaded.get(path);
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`./${encodedPath}`);
  if (!response.ok) throw new Error(`Unable to load ${path}`);
  const text = await response.text();
  state.loaded.set(path, text);
  const page = state.pages.find((item) => item.path === path);
  if (page) page.text = text;
  return text;
}

function prefetchReaderPages() {
  const queue = state.readerPages.slice();
  let done = 0;
  async function worker() {
    while (queue.length) {
      const page = queue.shift();
      if (page.text) continue;
      try { await loadMarkdown(page.path); } catch (_) {}
      done += 1;
      if (done % 4 === 0 && searchInput.value.trim()) handleSearch();
    }
  }
  const runners = Array.from({ length: 4 }, () => worker());
  Promise.all(runners).then(() => {
    if (searchInput.value.trim()) handleSearch();
  });
}

function renderHome() {
  const aiTestingPages = columnPages(state.pages, "wiki/columns/ai-se-testing/")
    .filter((page) => page.path !== "wiki/columns/ai-se-testing/index.md");
  const agentPatternPages = columnPages(state.pages, "wiki/columns/agent-work-patterns/")
    .filter((page) => page.path !== "wiki/columns/agent-work-patterns/index.md");
  const vibeCodePages = columnPages(state.pages, "wiki/columns/vibe-code-maintenance/")
    .filter((page) => page.path !== "wiki/columns/vibe-code-maintenance/index.md");
  const sourcePages = state.readerPages.filter((page) => page.tags.includes("source"));
  const corePages = [
    ["wiki/overview.md", "Overview", "整份 Wiki 的当前综合视图与演进方向。"],
    ["wiki/concepts/memory-harness.md", "Memory Harness", "任务级记忆如何服务测试与 Agent。"],
    ["wiki/concepts/compilation-over-retrieval.md", "Compilation Over Retrieval", "为什么把资料编译成长期知识而不是只做检索。"],
    ["wiki/workflows/query.md", "Query Workflow", "如何基于 Wiki 回答问题并沉淀结论。"],
    ["wiki/workflows/ingest.md", "Ingest Workflow", "新资料入库与交叉引用更新流程。"],
    ["wiki/log.md", "Log", "历次资料收录、整理与维护记录。"],
  ].map(([path, titleText, summary]) => {
    const manifestPage = state.pages.find((p) => p.path === path);
    return { path, title: manifestPage ? manifestPage.title : titleText, summary };
  });

  const roadmap = [
    ["Research Radar", "追踪一手论文、基准测试、项目报告与技术动向。"],
    ["Testing Agent Design", "设计能读懂仓库、运行测试并保留项目记忆的 Agent 循环。"],
    ["Prototype Experiments", "用执行通过率、覆盖率、变异信号与回归价值衡量生成测试。"],
    ["Long-Running CI Loop", "从一次性修复走向 CI 感知的长期维护与失败记忆。"],
  ];
  const tracks = [
    "Verified test generation", "Agentic regression loop", "Benchmark lifecycle",
    "GUI/E2E testing agents", "Fuzzing and security testing", "Project memory for testing",
    "Vibe code maintenance",
  ];

  return `
    <div class="home-dashboard">
      <section class="focus-panel">
        <p class="eyebrow">Current focus</p>
        <h2>AI-assisted automated software engineering testing</h2>
        <p>先建立研究雷达，再把它变成实用的测试 Agent：能在真实仓库中生成、运行、评估并沉淀有效的测试。当前主线是 benchmark-first 的 RepoMemoryBench 与后续 RepoMemoryTest。</p>
        <div class="wiki-action-links">
          ${homeLink("wiki/columns/ai-se-testing/index.md", "进入 AI SE Testing 专栏 →")}
          ${homeLink("wiki/columns/ai-se-testing/reading-list.md", "阅读清单 →")}
          ${homeLink("wiki/columns/agent-work-patterns/index.md", "Agent 工作模式 →")}
        </div>
      </section>

      <section class="dashboard-section">
        <p class="eyebrow">Roadmap</p>
        <div class="roadmap-steps">
          ${roadmap.map(([name, summary], i) => `
            <div class="roadmap-step">
              <span class="roadmap-num">0${i + 1}</span>
              <div><h3>${name}</h3><p>${summary}</p></div>
            </div>`).join("")}
        </div>
      </section>

      <section class="dashboard-section">
        <div class="section-heading"><p class="eyebrow">Column</p><h2>AI SE Testing</h2></div>
        <div class="link-grid">${aiTestingPages.map(pageCard).join("")}</div>
      </section>

      <section class="dashboard-section">
        <div class="section-heading"><p class="eyebrow">Column</p><h2>Agent Work Patterns</h2></div>
        <div class="link-grid">${agentPatternPages.map(pageCard).join("")}</div>
      </section>

      <section class="dashboard-section">
        <div class="section-heading"><p class="eyebrow">Column</p><h2>Vibe Code Maintenance</h2></div>
        <div class="link-grid">${vibeCodePages.map(pageCard).join("")}</div>
      </section>

      <section class="dashboard-section">
        <div class="section-heading"><p class="eyebrow">Core pages &amp; workflows</p><h2>常用入口</h2></div>
        <div class="link-grid">${corePages.map(pageCard).join("")}</div>
      </section>

      <section class="dashboard-section">
        <div class="section-heading"><p class="eyebrow">Open tracks</p><h2>Research lanes</h2></div>
        <ul class="wiki-track-list">${tracks.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>
      </section>

      <section class="dashboard-section">
        <div class="section-heading"><p class="eyebrow">Sources</p><h2>Reference pages</h2></div>
        <div class="link-grid">${sourcePages.map(pageCard).join("")}</div>
      </section>
    </div>
  `;
}

function homeLink(path, label) {
  return `<a href="#/${encodeURIComponent(path)}" data-path="${escapeHtml(path)}">${escapeHtml(label)}</a>`;
}

function pageCard(page) {
  return `<a class="dashboard-card" href="#/${encodeURIComponent(page.path)}" data-path="${escapeHtml(page.path)}"><strong>${escapeHtml(page.title)}</strong><span>${escapeHtml(page.summary || "")}</span></a>`;
}

function handleSearch() {
  renderPageList(searchPages(state.readerPages, searchInput.value));
}

function renderPageList(pages) {
  pageList.innerHTML = "";
  const query = searchInput.value.trim();
  if (searchMeta && searchCount) {
    searchMeta.hidden = query.length === 0;
    searchCount.textContent = query ? `匹配 ${pages.length} 页` : "";
  }
  tagButtons.forEach((btn, tag) => {
    btn.setAttribute("aria-pressed", String(query === tag));
  });

  if (query) {
    pages.forEach((page) => pageList.append(buildPageLink(page)));
    return;
  }

  const grouped = new Map();
  const ungrouped = [];
  for (const page of pages) {
    const section = getSectionForPage(page);
    if (section) {
      if (!grouped.has(section)) grouped.set(section, []);
      grouped.get(section).push(page);
    } else {
      ungrouped.push(page);
    }
  }
  const orderedLabels = [
    ...NAV_SECTIONS.map((sec) => sec.label).filter((label) => grouped.has(label)),
    ...[...grouped.keys()].filter((label) => !NAV_SECTIONS.some((sec) => sec.label === label)),
  ];
  for (const label of orderedLabels) {
    const header = document.createElement("div");
    header.className = "nav-section";
    header.textContent = label;
    pageList.append(header);
    for (const page of grouped.get(label)) pageList.append(buildPageLink(page));
  }
  for (const page of ungrouped) pageList.append(buildPageLink(page));
}

function scrollActiveLinkIntoView() {
  const active = pageList.querySelector(".page-link.active");
  if (active) active.scrollIntoView({ block: "nearest" });
}

function buildPageLink(page) {
  const link = document.createElement("a");
  link.href = `#/${encodeURIComponent(page.path)}`;
  const isActive = page.path === state.currentPath;
  link.className = isActive ? "page-link active" : "page-link";
  if (isActive) link.setAttribute("aria-current", "page");

  const titleSpan = document.createElement("span");
  titleSpan.textContent = page.title;
  link.appendChild(titleSpan);

  if (page.summary) {
    const small = document.createElement("small");
    small.textContent = page.summary;
    link.appendChild(small);
  }
  return link;
}

function renderTags() {
  const tags = [...new Set(state.readerPages.flatMap((p) => p.tags))].sort();
  tagList.innerHTML = "";
  tagButtons.clear();
  tags.forEach((tag) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "wiki-tag-btn";
    button.textContent = tag;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      searchInput.value = tag;
      handleSearch();
    });
    tagButtons.set(tag, button);
    tagList.append(button);
  });
}

function buildBreadcrumb(page, currentPath) {
  const parts = [`<a href="#/${encodeURIComponent(HOME_PATH)}" data-path="${HOME_PATH}">Wiki Index</a>`];
  const rel = (page ? page.path : currentPath).replace(/^wiki\//, "");
  const pathParts = rel.split("/");
  pathParts.pop();

  let accumulated = "wiki";
  for (const part of pathParts) {
    accumulated += "/" + part;
    const indexPage = state.pages.find((p) => p.path === `${accumulated}/index.md`);
    if (indexPage && indexPage.path !== currentPath) {
      parts.push(`<a href="#/${encodeURIComponent(indexPage.path)}" data-path="${escapeHtml(indexPage.path)}">${escapeHtml(indexPage.title)}</a>`);
    } else {
      const label = part.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      parts.push(`<span>${escapeHtml(label)}</span>`);
    }
  }
  return `<nav class="wiki-breadcrumb" aria-label="面包屑">${parts.join('<span class="sep" aria-hidden="true">/</span>')}</nav>`;
}

init().catch((error) => {
  content.innerHTML = `<p class="wiki-error">Wiki 初始化失败：${escapeHtml(error.message)}。请确认页面通过 HTTP 服务访问，且 llm-wiki/wiki-data.js 可以读取。</p>`;
});
