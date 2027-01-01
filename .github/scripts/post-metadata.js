const fs = require('fs');
const path = require('path');
const YAML = require('yaml');
const marked = require('marked');

// Explicit brand/language casing for known tags; other case-collisions pick the most frequent spelling.
const TAG_CANONICAL_EXPLICIT = new Map(Object.entries({
  'llm': 'LLM',
  'triton': 'Triton',
  'python': 'Python',
  'rust': 'Rust',
  'transformer': 'Transformer',
  'skill': 'Skill',
  'ascend': 'Ascend',
  'ai-coding': 'AI-coding',
  'gpu': 'GPU',
  'cuda': 'CUDA',
  'c++': 'C++',
  'java': 'Java',
  'moe': 'MoE',
  'mlir': 'MLIR',
  'pytorch': 'PyTorch',
  'flashattention': 'FlashAttention',
  'flash attention': 'FlashAttention',
  'postgresql': 'PostgreSQL',
  'openai': 'OpenAI',
  'deepseek': 'DeepSeek',
  'qwen': 'Qwen',
  'github': 'GitHub',
  'linux': 'Linux',
  'windows': 'Windows',
}));

const FRONTMATTER_RE = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/;

function parseFrontmatter(content) {
  const normalized = content.replace(/^\uFEFF/, '');
  const match = normalized.match(FRONTMATTER_RE);
  if (!match) return { frontmatter: {}, body: normalized };

  let frontmatter = {};
  try {
    const parsed = YAML.parse(match[1]);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      frontmatter = parsed;
    }
  } catch (_) {
    frontmatter = {};
  }

  return { frontmatter, body: normalized.slice(match[0].length) };
}

function canonicalTagName(rawTag) {
  const tag = String(rawTag).trim();
  const lower = tag.toLowerCase();
  return TAG_CANONICAL_EXPLICIT.get(lower) || tag;
}

function normalizeTags(input) {
  let list = input;
  if (typeof list === 'string') {
    list = list.replace(/^\[|\]$/g, '').split(',');
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (item === null || item === undefined) continue;
    const tag = canonicalTagName(String(item));
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out;
}

function normalizeDate(value, fallbackDir = '') {
  if (value !== undefined && value !== null && String(value).trim() !== '') {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return value.toISOString().slice(0, 10);
    }
    const str = String(value).trim();
    const m = str.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) {
      return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    }
  }
  const dirMatch = String(fallbackDir).match(/\d{4}-\d{2}-\d{2}/);
  return dirMatch ? dirMatch[0] : '';
}

function stripInlineMarkdown(text) {
  const codeSpans = [];
  let s = String(text)
    .replace(/<!--[\s\S]*?-->/g, '')
    // Protect inline code before touching HTML-like generics or emphasis characters.
    .replace(/`+([^`]+)`+/g, (_, code) => {
      const token = `\u0000CODE${codeSpans.push(code.trim()) - 1}\u0000`;
      return token;
    })
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/(?<![\w])_([^_\n]+)_(?![\w])/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>\n]+>/g, '')
    .replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeSpans[Number(i)]);

  return s.replace(/\s+/g, ' ').trim();
}

function firstH1(body) {
  const tokens = marked.lexer(body);
  for (const token of tokens) {
    if (token.type === 'heading' && token.depth === 1) {
      return stripInlineMarkdown(token.text);
    }
  }
  return '';
}

function truncatePreview(text, maxLen = 112) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean.replace(/[:：；;，,]\s*$/, '');

  // Prefer ending at a sentence boundary if we have at least two clauses / a decent sentence.
  const sentenceRe = /[^。！？!?]+[。！？!?]+|[^。！？!?]+(?=$)/g;
  const sentences = clean.match(sentenceRe) || [clean];
  if (sentences.length > 1) {
    let acc = '';
    for (const sentence of sentences) {
      if ((acc + sentence).length > maxLen && acc.length >= 24) break;
      acc += sentence;
      if (acc.length >= maxLen * 0.72) break;
    }
    if (acc && acc.length <= maxLen + 6) return acc.trim();
  }

  const slice = clean.slice(0, maxLen - 4);
  const breakMatch = /^(.*[，,；;：:、])\S{0,24}$/.exec(slice);
  let head = breakMatch && breakMatch[1].length >= 36 ? breakMatch[1] : slice;
  head = head.replace(/[,，、；;：:\s]+$/, '');
  return `${head}…`;
}

function extractPreview(bodyOrContent, description = '', maxLen = 112) {
  const body = String(bodyOrContent);
  if (typeof description === 'string' && description.trim()) {
    return truncatePreview(stripInlineMarkdown(description), maxLen);
  }

  const paragraphs = [];
  const fallbackSnippets = [];
  for (const token of marked.lexer(body)) {
    if (token.type === 'paragraph') {
      const text = stripInlineMarkdown(token.text);
      if (text) paragraphs.push(text);
    } else if (token.type === 'blockquote' && Array.isArray(token.tokens)) {
      for (const sub of token.tokens) {
        if (sub.type === 'paragraph') {
          const text = stripInlineMarkdown(sub.text).replace(/^\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]\s*/i, '').trim();
          if (text) fallbackSnippets.push(text);
        }
      }
    } else if (token.type === 'list' && Array.isArray(token.items)) {
      for (const item of token.items) {
        const text = stripInlineMarkdown(item.text || '').replace(/^\[!\w+\]\s*/i, '').trim();
        if (text) fallbackSnippets.push(text);
      }
    }
  }

  const meaningful = paragraphs.filter((p) => p.replace(/[^\p{L}\p{N}]/gu, '').length >= 8);
  let source = meaningful[0] || paragraphs.find((p) => p.length >= 8) || '';
  if (!source) source = fallbackSnippets.find((s) => s.replace(/[^\p{L}\p{N}]/gu, '').length >= 8) || fallbackSnippets[0] || paragraphs[0] || '';
  source = source.trim();
  if (!source) return '';
  return truncatePreview(source, maxLen);
}

function estimateReadingMinutes(body) {
  const text = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  const cjk = (text.match(/[\u3400-\u9FFF]/g) || []).length;
  const latinWords = (text.replace(/[\u3400-\u9FFF]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length;
  return Math.max(1, Math.round(cjk / 380 + latinWords / 200));
}

function shouldIndex(filePath) {
  const normalized = filePath.split(path.sep).join('/');
  const base = path.basename(normalized);
  return normalized.startsWith('posts/')
    && base !== 'index.md'
    && base !== '.md'
    && !/^post-\d+\.md$/.test(base);
}

function findMarkdownFiles(dir = 'posts', list = []) {
  if (!fs.existsSync(dir)) return list;
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (fs.statSync(full).isDirectory()) findMarkdownFiles(full, list);
    else if (entry.endsWith('.md') && shouldIndex(full)) list.push(full.split(path.sep).join('/'));
  }
  return list;
}

function collectPost(filePath) {
  const normalized = filePath.split(path.sep).join('/');
  const raw = fs.readFileSync(normalized, 'utf8');
  const { frontmatter: fm, body } = parseFrontmatter(raw);
  const title = (typeof fm.title === 'string' && fm.title.trim())
    || firstH1(body)
    || path.basename(normalized, '.md');
  const date = normalizeDate(fm.date, path.dirname(normalized));
  const tags = normalizeTags(fm.tags);
  const preview = extractPreview(body, fm.description, 112);
  const readingMinutes = estimateReadingMinutes(body);
  const htmlPath = normalized.replace(/\.md$/, '.html');
  return {
    title: stripInlineMarkdown(String(title)),
    date,
    tags,
    path: htmlPath,
    preview,
    readingMinutes,
  };
}

function canonicalTagResolver(posts) {
  // Resolve arbitrary user-supplied tag (any casing / alias) to canonical tag in dataset.
  const byLower = new Map();
  for (const p of posts) {
    for (const t of p.tags) {
      if (!byLower.has(t.toLowerCase())) byLower.set(t.toLowerCase(), t);
    }
  }
  return (input) => {
    if (!input) return '';
    const cleaned = canonicalTagName(input);
    return byLower.get(cleaned.toLowerCase()) || cleaned;
  };
}

module.exports = {
  parseFrontmatter,
  normalizeTags,
  canonicalTagName,
  normalizeDate,
  stripInlineMarkdown,
  firstH1,
  extractPreview,
  estimateReadingMinutes,
  shouldIndex,
  findMarkdownFiles,
  collectPost,
  canonicalTagResolver,
};
