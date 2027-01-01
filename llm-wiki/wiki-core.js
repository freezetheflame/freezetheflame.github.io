const escapeMap = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => escapeMap[char]);
}

function decodeEntities(text) {
  return String(text)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

export function slugify(value) {
  const slug = String(value)
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

function plainInline(text) {
  return String(text)
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .trim();
}

const FENCE_RE = /^\s*(`{3,}|~{3,})(.*)$/;
const HEADING_RE = /^(#{1,4})\s+(.+?)(?:\s+#+\s*)?$/;

export function collectHeadings(markdown, { skipFirstH1 = false } = {}) {
  const lines = String(markdown).replace(/\r\n/g, "\n").split("\n");
  const items = [];
  const counts = new Map();
  let inCode = false;
  let fenceChar = "";
  let skippedFirstH1 = false;

  for (const line of lines) {
    const fence = FENCE_RE.exec(line);
    if (fence) {
      const ch = fence[1][0];
      if (!inCode) { inCode = true; fenceChar = ch; }
      else if (ch === fenceChar) { inCode = false; fenceChar = ""; }
      continue;
    }
    if (inCode) continue;

    const heading = HEADING_RE.exec(line);
    if (!heading) continue;
    let level = heading[1].length;
    if (level === 1) {
      if (skipFirstH1 && !skippedFirstH1) {
        skippedFirstH1 = true;
        continue;
      }
      level = 2;
    }
    const text = plainInline(heading[2]);
    const base = slugify(text);
    const seen = counts.get(base) || 0;
    counts.set(base, seen + 1);
    items.push({ level, text, id: seen === 0 ? base : `${base}-${seen}` });
  }
  return items;
}

export function getTOCItems(markdown, options = {}) {
  return collectHeadings(markdown, options).filter((item) => item.level === 2 || item.level === 3);
}

export function buildTOC(markdown, options = {}) {
  const items = getTOCItems(markdown, options);
  if (items.length < 3) return "";
  const links = items.map((item) =>
    `<a class="toc-h${item.level}" href="#${encodeURIComponent(item.id)}">${escapeHtml(item.text)}</a>`
  ).join("");
  return `<nav class="toc" aria-label="本页目录"><p class="toc-title">本页目录</p><div class="toc-list">${links}</div></nav>`;
}

export function extractWikiLinks(markdown) {
  const links = [];
  const pattern = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match;
  while ((match = pattern.exec(markdown)) !== null) {
    links.push({ href: match[1].trim(), label: (match[2] || match[1]).trim() });
  }
  return links;
}

function normalizeSegments(parts) {
  const out = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

function resolveFromDoc(relPath, currentPath) {
  const clean = relPath.replace(/^\.\//, "");
  if (clean.startsWith("wiki/") || clean.startsWith("agent/") || clean.startsWith("raw/")) {
    return normalizeSegments(clean.split("/"));
  }
  const baseParts = (currentPath || "wiki/index.md").split("/").slice(0, -1);
  return normalizeSegments(baseParts.concat(clean.split("/")));
}

function isSafeResourceUrl(url) {
  const u = String(url).trim();
  if (/^https?:\/\//i.test(u)) return true;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return false;
  if (u.startsWith("//")) return false;
  return /^(\.{1,2}\/|\/|[^\s<>"]+$)/.test(u);
}

function formatEmphasis(text) {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>");
}

function renderInline(value, currentPath = "") {
  let s = escapeHtml(value);
  const tokens = [];
  const park = (html) => {
    tokens.push(html);
    return `\u0000T${tokens.length - 1}\u0000`;
  };

  // Inline code first so emphasis/links inside backticks stay literal.
  s = s.replace(/`([^`\n]+)`/g, (_m, code) => park(`<code>${code}</code>`));

  // Obsidian-style wiki links: [[path|label]]
  s = s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, rawHref, rawLabel) => {
    const targetPath = decodeEntities(rawHref).trim().replace(/^\/+/, "");
    const label = rawLabel ? rawLabel.trim() : targetPath;
    const href = `#/${encodeURIComponent(targetPath)}`;
    return park(`<a href="${escapeHtml(href)}" data-path="${escapeHtml(targetPath)}">${formatEmphasis(label)}</a>`);
  });

  // Images: ![alt](src)
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, alt, rawSrc) => {
    const src = decodeEntities(rawSrc).trim();
    if (!isSafeResourceUrl(src)) return alt;
    const full = /^https?:\/\//i.test(src) ? src : `./${resolveFromDoc(src, currentPath)}`;
    const safeAlt = escapeHtml(decodeEntities(alt));
    return park(`<a class="img-link" href="${escapeHtml(full)}"><img src="${escapeHtml(full)}" alt="${safeAlt}" loading="lazy" decoding="async"></a>`);
  });

  // Standard links: [label](href)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, label, rawHref) => {
    const hrefRaw = decodeEntities(rawHref).trim();
    if (hrefRaw.startsWith("#")) {
      return park(`<a href="${escapeHtml(hrefRaw)}">${formatEmphasis(label)}</a>`);
    }
    if (/^https?:\/\//i.test(hrefRaw)) {
      return park(`<a href="${escapeHtml(hrefRaw)}" target="_blank" rel="noopener noreferrer">${formatEmphasis(label)}</a>`);
    }
    const hashIdx = hrefRaw.indexOf("#");
    const pathOnly = hashIdx === -1 ? hrefRaw : hrefRaw.slice(0, hashIdx);
    if (/\.md$/i.test(pathOnly)) {
      const targetPath = resolveFromDoc(pathOnly, currentPath);
      return park(`<a href="#/${encodeURIComponent(targetPath)}" data-path="${escapeHtml(targetPath)}">${formatEmphasis(label)}</a>`);
    }
    if (isSafeResourceUrl(hrefRaw)) {
      const resolved = /^https?:\/\//i.test(hrefRaw) || hrefRaw.startsWith("/")
        ? hrefRaw
        : `./${resolveFromDoc(pathOnly, currentPath)}`;
      return park(`<a href="${escapeHtml(resolved)}">${formatEmphasis(label)}</a>`);
    }
    return label;
  });

  s = formatEmphasis(s);

  for (let pass = 0; pass < 5 && /\u0000T\d+\u0000/.test(s); pass++) {
    s = s.replace(/\u0000T(\d+)\u0000/g, (_m, i) => tokens[Number(i)] || "");
  }
  return s;
}

export function markdownToHtml(markdown, { toc = false, skipFirstH1 = false, currentPath = "" } = {}) {
  const lines = String(markdown).replace(/\r\n/g, "\n").split("\n");
  const headings = collectHeadings(markdown, { skipFirstH1 });
  let headingIdx = 0;
  let skippedFirstH1 = false;
  const html = [];

  let listType = null;
  let inCode = false;
  let fenceChar = "";
  let inTable = false;
  let inTbody = false;
  let bqLines = null;
  let paragraph = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    html.push(`<p>${paragraph.map((l) => renderInline(l, currentPath)).join(" ")}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (!listType) return;
    html.push(`</${listType}>`);
    listType = null;
  };
  const flushBlockquote = () => {
    if (bqLines === null) return;
    if (bqLines.length) html.push(`<blockquote><p>${bqLines.map((l) => renderInline(l, currentPath)).join(" ")}</p></blockquote>`);
    bqLines = null;
  };
  const closeTable = () => {
    if (!inTable) return;
    if (inTbody) html.push("</tbody>");
    html.push("</table></div>");
    inTable = false;
    inTbody = false;
  };
  const closeBlocks = () => {
    flushParagraph();
    closeList();
    flushBlockquote();
    closeTable();
  };

  const isTableRow = (line) => /^\|.+\|$/.test(line.trim());
  const isTableSep = (line) => /^\|[\s\-:]+(\|[\s\-:]+)*\|?$/.test(line.trim()) && line.includes("-");
  const parseTableCells = (line) =>
    line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());

  const tocHtml = toc ? buildTOC(markdown, { skipFirstH1 }) : "";

  for (const line of lines) {
    const fence = FENCE_RE.exec(line);
    if (fence) {
      const ch = fence[1][0];
      if (!inCode) {
        closeBlocks();
        inCode = true;
        fenceChar = ch;
        const lang = (fence[2].trim().split(/\s+/)[0] || "").replace(/[^A-Za-z0-9_-]/g, "");
        html.push(`<pre><code${lang ? ` class="language-${lang}"` : ""}>`);
      } else if (ch === fenceChar) {
        html.push("</code></pre>");
        inCode = false;
        fenceChar = "";
      } else {
        html.push(`${escapeHtml(line)}\n`);
      }
      continue;
    }

    if (inCode) {
      html.push(`${escapeHtml(line)}\n`);
      continue;
    }

    const bq = /^>\s?(.*)$/.exec(line);
    if (bq) {
      flushParagraph();
      closeList();
      closeTable();
      if (bqLines === null) bqLines = [];
      if (bq[1].trim()) bqLines.push(bq[1].trim());
      continue;
    }
    flushBlockquote();

    if (/^(-{3,}|\*{3,})\s*$/.test(line.trim())) {
      closeBlocks();
      html.push("<hr>");
      continue;
    }

    if (isTableRow(line)) {
      if (!inTable && isTableSep(line)) continue;
      flushParagraph();
      closeList();
      if (!inTable) {
        html.push('<div class="table-wrap"><table>');
        html.push("<thead><tr>");
        for (const cell of parseTableCells(line)) html.push(`<th>${renderInline(cell, currentPath)}</th>`);
        html.push("</tr></thead>");
        inTable = true;
        inTbody = false;
        continue;
      }
      if (isTableSep(line)) {
        if (!inTbody) { html.push("<tbody>"); inTbody = true; }
        continue;
      }
      if (!inTbody) { html.push("<tbody>"); inTbody = true; }
      html.push("<tr>");
      for (const cell of parseTableCells(line)) html.push(`<td>${renderInline(cell, currentPath)}</td>`);
      html.push("</tr>");
      continue;
    }
    closeTable();

    const heading = HEADING_RE.exec(line);
    if (heading) {
      closeBlocks();
      if (heading[1].length === 1 && skipFirstH1 && !skippedFirstH1) {
        skippedFirstH1 = true;
        continue;
      }
      const item = headings[headingIdx++];
      const tag = item ? `h${item.level}` : (heading[1].length === 1 ? "h2" : heading[1]);
      const id = item ? item.id : slugify(plainInline(heading[2]));
      html.push(`<${tag} id="${id}">${renderInline(heading[2].trim(), currentPath)}</${tag}>`);
      continue;
    }

    const ul = /^[-*]\s+(.+)$/.exec(line);
    const ol = /^\d+[.)]\s+(.+)$/.exec(line);
    if (ul || ol) {
      flushParagraph();
      const want = ul ? "ul" : "ol";
      if (listType !== want) {
        closeList();
        html.push(`<${want}>`);
        listType = want;
      }
      html.push(`<li>${renderInline((ul || ol)[1], currentPath)}</li>`);
      continue;
    }

    if (line.trim() === "") {
      closeBlocks();
      continue;
    }

    closeList();
    paragraph.push(line.trim());
  }

  closeBlocks();
  if (inCode) html.push("</code></pre>");

  const body = html.join("\n")
    .replace(/^\s*<hr>\s*/, "")
    .replace(/<hr>\s*(?=<h[23]\b)/g, "");
  return tocHtml ? tocHtml + body : body;
}

export function searchPages(pages, query) {
  const terms = query.toLowerCase().split(/\s+/).map((t) => t.trim()).filter(Boolean);
  if (terms.length === 0) return pages;

  return pages
    .map((page) => {
      const haystack = [
        page.title,
        page.path,
        ...(page.tags || []),
        page.summary || "",
        page.text || "",
      ].join(" ").toLowerCase();
      const score = terms.reduce((total, term) => total + countTerm(haystack, term), 0);
      return { ...page, score };
    })
    .filter((page) => page.score > 0)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

export function readerPages(pages) {
  return pages.filter((page) => page.audience !== "maintenance");
}

export function columnPages(pages, prefix) {
  return readerPages(pages).filter((page) => page.path.startsWith(prefix));
}

function countTerm(haystack, term) {
  let count = 0;
  let index = haystack.indexOf(term);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(term, index + term.length);
  }
  return count;
}
