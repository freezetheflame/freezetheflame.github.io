(function () {
  'use strict';

  var root = (document.body && document.body.dataset.root) || '';
  var html = document.documentElement;

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  /* ── Safe Markdown for chat replies (escape first, never trust raw HTML) ── */
  function renderInlineMd(text) {
    var codes = [];
    var s = esc(text).replace(/`([^`\n]+)`/g, function (_, code) {
      codes.push('<code>' + code + '</code>');
      return '\u0000C' + (codes.length - 1) + '\u0000';
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (match, label, url) {
      if (!/^(https?:\/\/|\/|\.\/|#)/i.test(url)) return label;
      return '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/\u0000C(\d+)\u0000/g, function (_, i) { return codes[Number(i)]; });
    return s;
  }

  function renderMarkdown(src) {
    var raw = String(src || '').replace(/\r\n/g, '\n');
    var blocks = [];
    // Split out fenced code blocks first so their contents are never formatted.
    var parts = raw.split(/```([A-Za-z0-9_+-]*)\n([\s\S]*?)```/g);
    var htmlOut = '';
    for (var i = 0; i < parts.length; i++) {
      if (i % 3 === 2) {
        htmlOut += '<pre><code>' + esc(parts[i].replace(/\n$/, '')) + '</code></pre>';
        continue;
      }
      if (i % 3 === 1) continue; // language tag of preceding fence
      var text = parts[i].trim();
      if (!text) continue;
      var lines = text.split('\n');
      var para = [];
      var listType = null;

      function flushPara() {
        if (!para.length) return;
        htmlOut += '<p>' + para.map(renderInlineMd).join('<br>') + '</p>';
        para = [];
      }
      function closeList() {
        if (!listType) return;
        htmlOut += '</' + listType + '>';
        listType = null;
      }

      for (var j = 0; j < lines.length; j++) {
        var line = lines[j].trim();
        if (!line) {
          flushPara();
          closeList();
          continue;
        }
        var ul = /^[-*]\s+(.+)$/.exec(line);
        var ol = /^\d+[.)]\s+(.+)$/.exec(line);
        var hd = /^#{1,4}\s+(.+)$/.exec(line);
        if (hd) {
          flushPara();
          closeList();
          htmlOut += '<p class="md-heading">' + renderInlineMd(hd[1]) + '</p>';
        } else if (ul || ol) {
          flushPara();
          var want = ul ? 'ul' : 'ol';
          if (listType !== want) {
            closeList();
            htmlOut += '<' + want + '>';
            listType = want;
          }
          htmlOut += '<li>' + renderInlineMd((ul || ol)[1]) + '</li>';
        } else {
          closeList();
          para.push(line);
        }
      }
      flushPara();
      closeList();
    }
    return htmlOut;
  }

  window.FTFMarkdown = { render: renderMarkdown };

  /* ── Theme ── */
  var themeButtons = document.querySelectorAll('[data-theme-toggle]');
  function syncThemeButtons() {
    var dark = html.dataset.theme === 'dark';
    themeButtons.forEach(function (btn) {
      var label = dark ? '切换到浅色模式' : '切换到深色模式';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
      btn.setAttribute('aria-pressed', String(dark));
    });
  }
  syncThemeButtons();
  themeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = html.dataset.theme === 'dark' ? 'light' : 'dark';
      html.dataset.theme = next;
      try { localStorage.setItem('ftf-theme', next); } catch (_) {}
      syncThemeButtons();
    });
  });
  if (window.matchMedia) {
    var media = window.matchMedia('(prefers-color-scheme: dark)');
    var onSchemeChange = function (e) {
      var saved = null;
      try { saved = localStorage.getItem('ftf-theme'); } catch (_) {}
      if (saved !== 'light' && saved !== 'dark') {
        html.dataset.theme = e.matches ? 'dark' : 'light';
        syncThemeButtons();
      }
    };
    if (media.addEventListener) media.addEventListener('change', onSchemeChange);
  }

  /* ── Mobile navigation ── */
  var menuToggle = document.querySelector('[data-menu-toggle]');
  var mobileNav = document.querySelector('[data-mobile-nav]');
  function setMenu(open) {
    if (!menuToggle || !mobileNav) return;
    mobileNav.hidden = !open;
    html.dataset.menuOpen = open ? 'true' : 'false';
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单');
  }
  if (menuToggle && mobileNav) {
    menuToggle.addEventListener('click', function () {
      setMenu(mobileNav.hidden);
    });
    mobileNav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 800 && !mobileNav.hidden) setMenu(false);
    });
  }

  /* ── Global search dialog ── */
  var dialog = document.querySelector('[data-search-dialog]');
  var searchInput = dialog && dialog.querySelector('[data-search-input]');
  var resultsBox = dialog && dialog.querySelector('[data-search-results]');
  var searchItems = null;
  var loadPromise = null;
  var activeIndex = -1;
  var currentMatches = [];
  var lastFocused = null;

  var kbdHint = document.querySelector('[data-search-kbd]');
  if (kbdHint && navigator.platform && !/Mac|iPhone|iPad/.test(navigator.platform)) {
    kbdHint.textContent = 'Ctrl K';
  }

  function normalizeItem(raw) {
    return {
      title: raw.title || raw.t || '',
      href: raw.u ? (root + raw.u) : (root + 'posts/' + raw.path),
      tags: raw.tags || raw.g || [],
      preview: raw.preview || raw.p || '',
      date: raw.date || raw.d || '',
    };
  }

  function ensureSearchData() {
    if (searchItems) return Promise.resolve(searchItems);
    if (loadPromise) return loadPromise;

    var embedded = document.getElementById('posts-data');
    if (embedded) {
      try {
        var parsed = JSON.parse(embedded.textContent);
        searchItems = parsed.map(normalizeItem);
        return Promise.resolve(searchItems);
      } catch (_) {}
    }

    loadPromise = fetch(root + 'posts/data.json')
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        searchItems = data.map(normalizeItem);
        return searchItems;
      })
      .catch(function () {
        searchItems = [];
        return searchItems;
      });
    return loadPromise;
  }

  function scoreItem(item, terms) {
    var title = item.title.toLowerCase();
    var tagStr = item.tags.join(' ').toLowerCase();
    var prev = item.preview.toLowerCase();
    var total = 0;
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      var inTitle = title.indexOf(t) !== -1;
      var inTag = tagStr.indexOf(t) !== -1;
      var inPrev = prev.indexOf(t) !== -1;
      if (!inTitle && !inTag && !inPrev) return 0;
      total += (inTitle ? 10 : 0) + (inTag ? 5 : 0) + (inPrev ? 2 : 0);
    }
    return total;
  }

  function renderSearchResults() {
    if (!resultsBox) return;
    var q = searchInput.value.trim().toLowerCase();
    var terms = q.split(/\s+/).filter(Boolean);
    var items = searchItems || [];

    if (!items.length) {
      resultsBox.textContent = '';
      var loadingP = document.createElement('p');
      loadingP.className = 'search-hint';
      loadingP.textContent = '正在加载文章索引…';
      resultsBox.appendChild(loadingP);
      return;
    }

    var matches;
    if (!terms.length) {
      matches = items.slice(0, 8);
    } else {
      matches = items
        .map(function (item) { return { item: item, score: scoreItem(item, terms) }; })
        .filter(function (x) { return x.score > 0; })
        .sort(function (a, b) { return b.score - a.score || b.item.date.localeCompare(a.item.date); })
        .slice(0, 15)
        .map(function (x) { return x.item; });
    }

    currentMatches = matches;
    activeIndex = matches.length ? 0 : -1;
    resultsBox.textContent = '';

    if (!matches.length) {
      var empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = '没有找到匹配「' + searchInput.value.trim() + '」的文章。';
      resultsBox.appendChild(empty);
      return;
    }

    matches.forEach(function (item, idx) {
      var a = document.createElement('a');
      a.className = 'search-result' + (idx === activeIndex ? ' is-active' : '');
      a.href = item.href;
      a.setAttribute('role', 'option');
      a.setAttribute('aria-selected', String(idx === activeIndex));

      var titleEl = document.createElement('span');
      titleEl.className = 'search-result-title';
      titleEl.textContent = item.title;
      a.appendChild(titleEl);

      var meta = document.createElement('span');
      meta.className = 'search-result-meta';
      if (item.date) {
        var d = document.createElement('span');
        d.textContent = item.date;
        meta.appendChild(d);
      }
      if (item.tags.length) {
        var tg = document.createElement('span');
        tg.textContent = item.tags.slice(0, 4).join(' · ');
        meta.appendChild(tg);
      }
      a.appendChild(meta);

      a.addEventListener('mouseenter', function () { setActiveResult(idx); });
      resultsBox.appendChild(a);
    });
  }

  function setActiveResult(idx) {
    if (!currentMatches.length || !resultsBox) return;
    activeIndex = (idx + currentMatches.length) % currentMatches.length;
    var nodes = resultsBox.querySelectorAll('.search-result');
    nodes.forEach(function (node, i) {
      var on = i === activeIndex;
      node.classList.toggle('is-active', on);
      node.setAttribute('aria-selected', String(on));
      if (on) node.scrollIntoView({ block: 'nearest' });
    });
  }

  function openSearch() {
    if (!dialog) return;
    lastFocused = document.activeElement;
    if (!dialog.open) dialog.showModal();
    searchInput.value = '';
    ensureSearchData().then(renderSearchResults);
    renderSearchResults();
    setTimeout(function () { searchInput.focus(); }, 0);
  }

  function closeSearch() {
    if (dialog && dialog.open) dialog.close();
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }

  if (dialog && searchInput && resultsBox) {
    document.querySelectorAll('[data-search-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setMenu(false);
        openSearch();
      });
    });
    var closeBtn = dialog.querySelector('[data-search-close]');
    if (closeBtn) closeBtn.addEventListener('click', closeSearch);

    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) closeSearch();
    });
    dialog.addEventListener('cancel', function () {
      if (lastFocused && typeof lastFocused.focus === 'function') {
        setTimeout(function () { lastFocused.focus(); }, 0);
      }
    });

    searchInput.addEventListener('input', renderSearchResults);
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSearch();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveResult(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveResult(activeIndex - 1);
      } else if (e.key === 'Enter' && currentMatches[activeIndex]) {
        e.preventDefault();
        window.location.href = currentMatches[activeIndex].href;
      }
    });

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (dialog.open) closeSearch(); else openSearch();
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var t = e.target;
        var tag = t && t.tagName ? t.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
        if (dialog.open) return;
        e.preventDefault();
        openSearch();
      }
      if (e.key === 'Escape' && mobileNav && !mobileNav.hidden) {
        setMenu(false);
        if (menuToggle) menuToggle.focus();
      }
    });
  }

  /* ── Code copy buttons (also callable for dynamically rendered Wiki content) ── */
  function enhanceCodeBlocks(scope) {
    (scope || document).querySelectorAll('.prose pre').forEach(function (pre) {
      if (pre.parentElement && pre.parentElement.classList.contains('code-block-wrap')) return;
      var wrap = document.createElement('div');
      wrap.className = 'code-block-wrap';
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy';
      btn.textContent = '复制';
      btn.setAttribute('aria-label', '复制代码');
      wrap.appendChild(btn);

      btn.addEventListener('click', function () {
        var codeEl = pre.querySelector('code') || pre;
        var text = codeEl.innerText;
        function done(ok) {
          btn.textContent = ok ? '已复制' : '复制失败';
          setTimeout(function () { btn.textContent = '复制'; }, 1600);
        }
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
        } else {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          var ok = false;
          try { ok = document.execCommand('copy'); } catch (_) {}
          document.body.removeChild(ta);
          done(ok);
        }
      });
    });
  }
  window.FTFEnhanceCodeBlocks = enhanceCodeBlocks;
  enhanceCodeBlocks(document);

  /* ── Image lightbox (delegated so dynamic Wiki content works too) ── */
  var lbDialog = null;
  var lbImg = null;
  var lbCaption = null;

  function ensureLightbox() {
    if (lbDialog) return;
    lbDialog = document.createElement('dialog');
    lbDialog.className = 'lightbox-dialog';
    lbDialog.setAttribute('aria-label', '查看大图');
    lbImg = document.createElement('img');
    lbImg.alt = '';
    lbCaption = document.createElement('div');
    lbCaption.className = 'lightbox-caption';
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'lightbox-close';
    close.setAttribute('aria-label', '关闭大图');
    close.textContent = '×';
    lbDialog.appendChild(close);
    lbDialog.appendChild(lbImg);
    lbDialog.appendChild(lbCaption);
    document.body.appendChild(lbDialog);

    function closeLb() { lbDialog.close(); }
    close.addEventListener('click', closeLb);
    lbImg.addEventListener('click', closeLb);
    lbDialog.addEventListener('click', function (e) {
      if (e.target === lbDialog) closeLb();
    });
  }

  document.addEventListener('click', function (e) {
    var target = e.target;
    var link = target && target.closest ? target.closest('.prose a') : null;
    if (!link) return;
    var img = link.querySelector('img');
    if (!img) return;
    var href = link.getAttribute('href') || '';
    var isImgHref = /^(data:image\/|blob:)/i.test(href) || /\.(png|jpe?g|gif|webp|svg|avif)(\?|#|$)/i.test(href) || link.classList.contains('img-link');
    if (!isImgHref) return;
    e.preventDefault();
    ensureLightbox();
    lbImg.src = href;
    lbImg.alt = img.alt || '';
    lbCaption.textContent = img.alt && !/^image$/i.test(img.alt) ? img.alt : '';
    if (!lbDialog.open) lbDialog.showModal();
  });

  /* ── Article TOC scroll-spy ── */
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.article-aside .toc-list a[href^="#"]'));
  if (tocLinks.length) {
    var pairs = [];
    tocLinks.forEach(function (link) {
      var id = decodeURIComponent(link.getAttribute('href').slice(1));
      var el = document.getElementById(id);
      if (el) pairs.push({ link: link, el: el });
    });
    var ticking = false;
    function updateToc() {
      ticking = false;
      var offset = 110;
      var current = pairs[0];
      for (var i = 0; i < pairs.length; i++) {
        if (pairs[i].el.getBoundingClientRect().top <= offset) current = pairs[i];
      }
      pairs.forEach(function (p) {
        p.link.classList.toggle('is-active', current && p.link === current.link);
      });
    }
    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateToc);
      }
    }, { passive: true });
    updateToc();
  }
})();
