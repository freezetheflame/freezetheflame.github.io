(function () {
  'use strict';

  var root = (document.body && document.body.dataset.root) || '';
  var dataEl = document.getElementById('posts-data');
  if (!dataEl) return;

  var items;
  try {
    items = JSON.parse(dataEl.textContent);
  } catch (_) {
    return;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function tagHref(tag) {
    return root + 'posts/index.html?tag=' + encodeURIComponent(tag);
  }

  function buildRow(item) {
    var li = el('li', 'post-row');

    if (item.d) {
      var time = el('time', 'post-row-date', item.d);
      time.setAttribute('datetime', item.d);
      li.appendChild(time);
    } else {
      li.appendChild(el('span', 'post-row-date', ''));
    }

    var body = el('div', 'post-row-body');
    var h3 = el('h3', 'post-row-title');
    var a = el('a', null, item.t);
    a.href = root + item.u;
    h3.appendChild(a);
    body.appendChild(h3);

    if (item.p) {
      body.appendChild(el('p', 'post-row-preview', item.p));
    }

    if (item.g && item.g.length) {
      var tags = el('div', 'post-row-tags text-tag-links');
      item.g.slice(0, 5).forEach(function (t) {
        var link = el('a', 'text-tag-link', t);
        link.href = tagHref(t);
        link.dataset.tag = t;
        tags.appendChild(link);
      });
      body.appendChild(tags);
    }

    li.appendChild(body);
    li.appendChild(el('span', 'post-row-arrow', '→'));
    return li;
  }

  function matchesQuery(item, terms) {
    if (!terms.length) return true;
    var hay = (item.t + ' ' + item.g.join(' ') + ' ' + (item.p || '')).toLowerCase();
    for (var i = 0; i < terms.length; i++) {
      if (hay.indexOf(terms[i]) === -1) return false;
    }
    return true;
  }

  /* ── Homepage search ──────────────────────────────────── */
  var homeList = document.querySelector('[data-home-posts]');
  if (homeList) {
    var homeInput = document.getElementById('homeSearch');
    var homeClear = document.getElementById('homeSearchClear');
    var homeCount = document.getElementById('visibleCount');
    var homeFilters = document.getElementById('homeActiveFilters');
    var homeEmpty = document.getElementById('homeEmpty');
    var homeFooterLink = document.getElementById('homeFooterLink');
    var total = items.length;
    var initialHtml = homeList.innerHTML;

    function updateUrl(q, replace) {
      var url = new URL(window.location.href);
      if (q) url.searchParams.set('q', q);
      else url.searchParams.delete('q');
      history[replace ? 'replaceState' : 'pushState']({ q: q }, '', url);
    }

    function renderHome(fromHistory) {
      var q = homeInput.value.trim();
      if (homeClear) homeClear.hidden = !q;

      if (!q) {
        homeList.innerHTML = initialHtml;
        homeList.hidden = false;
        if (homeEmpty) homeEmpty.hidden = true;
        if (homeCount) homeCount.textContent = '共 ' + total + ' 篇';
        if (homeFilters) homeFilters.hidden = true;
        if (homeFooterLink) {
          homeFooterLink.textContent = '查看全部 ' + total + ' 篇文章 →';
          homeFooterLink.href = root + 'posts/index.html';
        }
      } else {
        var terms = q.toLowerCase().split(/\s+/).filter(Boolean);
        var matched = items.filter(function (item) { return matchesQuery(item, terms); });
        var slice = matched.slice(0, 20);
        var nodes = slice.map(buildRow);
        homeList.replaceChildren.apply(homeList, nodes);
        homeList.hidden = matched.length === 0;
        if (homeEmpty) homeEmpty.hidden = matched.length !== 0;
        if (homeCount) homeCount.textContent = '匹配 ' + matched.length + ' 篇';

        if (homeFilters) {
          homeFilters.hidden = false;
          homeFilters.textContent = '';
          homeFilters.appendChild(el('span', null, '搜索：'));
          var chip = el('span', 'filter-chip');
          chip.appendChild(document.createTextNode(q));
          var rm = el('button', null, '×');
          rm.type = 'button';
          rm.setAttribute('aria-label', '清除搜索关键词');
          rm.addEventListener('click', function () {
            homeInput.value = '';
            renderHome(false);
          });
          chip.appendChild(rm);
          homeFilters.appendChild(chip);
        }

        if (homeFooterLink) {
          homeFooterLink.textContent = matched.length > 20
            ? '在文章中心查看全部 ' + matched.length + ' 篇结果 →'
            : '在文章中心打开此搜索 →';
          homeFooterLink.href = root + 'posts/index.html?q=' + encodeURIComponent(q);
        }
      }

      if (!fromHistory) updateUrl(q, true);
    }

    homeInput.addEventListener('input', function () { renderHome(false); });
    if (homeClear) {
      homeClear.addEventListener('click', function () {
        homeInput.value = '';
        renderHome(false);
        homeInput.focus();
      });
    }
    window.addEventListener('popstate', function () {
      var params = new URLSearchParams(window.location.search);
      homeInput.value = params.get('q') || '';
      renderHome(true);
    });

    var initialQ = new URLSearchParams(window.location.search).get('q');
    if (initialQ) {
      homeInput.value = initialQ;
      renderHome(true);
    } else if (homeClear) {
      homeClear.hidden = true;
    }
  }

  /* ── Article center (archive) ─────────────────────────── */
  var archiveRoot = document.querySelector('[data-archive-posts]');
  if (!archiveRoot) return;

  var searchInput = document.getElementById('searchInput');
  var searchClear = document.getElementById('searchClear');
  var tagSelect = document.getElementById('tagSelect');
  var yearSelect = document.getElementById('yearSelect');
  var activeBar = document.getElementById('activeFilters');
  var statusText = document.getElementById('postCount');
  var resultsBox = document.getElementById('archiveResults');
  var emptyBox = document.getElementById('archiveEmpty');
  var emptyClear = document.getElementById('archiveEmptyClear');
  var moreWrap = document.getElementById('archiveMore');
  var moreBtn = document.getElementById('loadMoreBtn');
  var popularBtns = Array.prototype.slice.call(document.querySelectorAll('.topic-filter-btn[data-tag]'));

  var PAGE_SIZE = 30;
  var shown = PAGE_SIZE;

  var tagCounts = new Map();
  var tagByLower = new Map();
  items.forEach(function (item) {
    item.g.forEach(function (t) {
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      if (!tagByLower.has(t.toLowerCase())) tagByLower.set(t.toLowerCase(), t);
    });
  });
  var allTags = Array.from(tagCounts.keys()).sort(function (a, b) {
    return tagCounts.get(b) - tagCounts.get(a) || a.localeCompare(b);
  });

  // Populate tag select with canonical tags and exact post counts.
  tagSelect.textContent = '';
  var optAll = el('option', null, '全部标签（' + items.length + '）');
  optAll.value = '';
  tagSelect.appendChild(optAll);
  allTags.forEach(function (tag) {
    var opt = el('option', null, tag + '（' + tagCounts.get(tag) + '）');
    opt.value = tag;
    tagSelect.appendChild(opt);
  });

  // Year options.
  var yearSet = new Set();
  items.forEach(function (item) { if (item.d) yearSet.add(item.d.slice(0, 4)); });
  var years = Array.from(yearSet).sort().reverse();
  yearSelect.textContent = '';
  var yAll = el('option', null, '全部年份');
  yAll.value = '';
  yearSelect.appendChild(yAll);
  years.forEach(function (y) {
    var opt = el('option', null, y);
    opt.value = y;
    yearSelect.appendChild(opt);
  });

  function resolveTag(raw) {
    if (!raw) return '';
    var hit = tagByLower.get(raw.toLowerCase());
    return hit || raw;
  }

  function stateFromUrl() {
    var params = new URLSearchParams(window.location.search);
    return {
      q: params.get('q') || '',
      tag: resolveTag(params.get('tag') || ''),
      year: params.get('year') || '',
    };
  }

  function urlForState(s) {
    var url = new URL(window.location.href);
    url.search = '';
    if (s.q) url.searchParams.set('q', s.q);
    if (s.tag) url.searchParams.set('tag', s.tag);
    if (s.year) url.searchParams.set('year', s.year);
    return url.pathname + url.search + url.hash;
  }

  function pushState(next, mode) {
    history[mode + 'State']({ q: next.q, tag: next.tag, year: next.year }, '', urlForState(next));
  }

  var state = stateFromUrl();

  function filteredItems() {
    var terms = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var tagLower = state.tag.toLowerCase();
    return items.filter(function (item) {
      if (state.tag && !item.g.some(function (t) { return t.toLowerCase() === tagLower; })) return false;
      if (state.year && item.d.slice(0, 4) !== state.year) return false;
      return matchesQuery(item, terms);
    });
  }

  function makeChip(label, onRemove) {
    var chip = el('span', 'filter-chip');
    chip.appendChild(document.createTextNode(label));
    var btn = el('button', null, '×');
    btn.type = 'button';
    btn.setAttribute('aria-label', '移除筛选：' + label);
    btn.addEventListener('click', onRemove);
    chip.appendChild(btn);
    return chip;
  }

  function render(mode) {
    // Keep controls in sync with state.
    if (searchInput.value !== state.q) searchInput.value = state.q;
    if (searchClear) searchClear.hidden = !state.q;
    if (tagSelect.value !== state.tag) {
      // If tag is not in known canonical list (e.g. unknown ?tag=), show it as an option.
      if (state.tag && !Array.prototype.some.call(tagSelect.options, function (o) { return o.value === state.tag; })) {
        var extra = el('option', null, state.tag + '（0）');
        extra.value = state.tag;
        tagSelect.appendChild(extra);
      }
      tagSelect.value = state.tag;
    }
    if (yearSelect.value !== state.year) yearSelect.value = state.year;

    popularBtns.forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.tag === state.tag));
    });

    var filtered = filteredItems();
    var slice = filtered.slice(0, shown);

    // Group displayed slice by year in date-desc order.
    var byYear = new Map();
    slice.forEach(function (item) {
      var y = item.d ? item.d.slice(0, 4) : '未注明日期';
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(item);
    });

    var frag = document.createDocumentFragment();
    byYear.forEach(function (groupItems, year) {
      var yearTotal = filtered.filter(function (item) {
        return (item.d ? item.d.slice(0, 4) : '未注明日期') === year;
      }).length;
      var section = el('section', 'year-group');
      var h2 = el('h2', 'year-heading', year);
      h2.appendChild(el('span', null, yearTotal + ' 篇'));
      section.appendChild(h2);
      var ul = el('ul', 'post-rows');
      groupItems.forEach(function (item) { ul.appendChild(buildRow(item)); });
      section.appendChild(ul);
      frag.appendChild(section);
    });
    resultsBox.replaceChildren(frag);

    emptyBox.hidden = filtered.length !== 0;

    if (statusText) {
      var isFiltered = Boolean(state.q || state.tag || state.year);
      if (!isFiltered) {
        statusText.textContent = filtered.length <= shown
          ? '共 ' + filtered.length + ' 篇文章'
          : '显示 ' + slice.length + ' 篇，共 ' + filtered.length + ' 篇文章';
      } else {
        statusText.textContent = filtered.length <= shown
          ? '筛选出 ' + filtered.length + ' 篇（共 ' + items.length + ' 篇）'
          : '筛选出 ' + filtered.length + ' 篇，当前显示 ' + slice.length + ' 篇';
      }
    }

    if (activeBar) {
      var hasFilter = Boolean(state.q || state.tag || state.year);
      activeBar.hidden = !hasFilter;
      activeBar.textContent = '';
      if (hasFilter) {
        activeBar.appendChild(el('span', null, '当前筛选'));
        if (state.tag) {
          var tagVal = state.tag;
          activeBar.appendChild(makeChip('标签：' + tagVal, function () {
            state.tag = '';
            shown = PAGE_SIZE;
            pushState(state, 'push');
            render();
          }));
        }
        if (state.year) {
          var yearVal = state.year;
          activeBar.appendChild(makeChip('年份：' + yearVal, function () {
            state.year = '';
            shown = PAGE_SIZE;
            pushState(state, 'push');
            render();
          }));
        }
        if (state.q) {
          var qVal = state.q;
          activeBar.appendChild(makeChip('搜索：' + qVal, function () {
            state.q = '';
            shown = PAGE_SIZE;
            pushState(state, 'push');
            render();
          }));
        }
        var clearAll = el('button', 'text-button', '清除全部');
        clearAll.type = 'button';
        clearAll.addEventListener('click', clearFilters);
        activeBar.appendChild(clearAll);
      }
    }

    if (moreWrap && moreBtn) {
      var remaining = filtered.length - slice.length;
      moreWrap.hidden = remaining <= 0;
      if (remaining > 0) {
        moreBtn.textContent = '加载更多（还有 ' + remaining + ' 篇）';
      }
    }

    if (mode) pushState(state, mode);
  }

  function clearFilters() {
    state = { q: '', tag: '', year: '' };
    shown = PAGE_SIZE;
    render('push');
  }

  searchInput.addEventListener('input', function () {
    state.q = searchInput.value;
    shown = PAGE_SIZE;
    render('replace');
  });
  if (searchClear) {
    searchClear.addEventListener('click', function () {
      state.q = '';
      shown = PAGE_SIZE;
      render('replace');
      searchInput.focus();
    });
  }
  tagSelect.addEventListener('change', function () {
    state.tag = tagSelect.value;
    shown = PAGE_SIZE;
    render('push');
  });
  yearSelect.addEventListener('change', function () {
    state.year = yearSelect.value;
    shown = PAGE_SIZE;
    render('push');
  });
  popularBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var t = btn.dataset.tag;
      state.tag = state.tag === t ? '' : t;
      shown = PAGE_SIZE;
      render('push');
    });
  });
  if (moreBtn) {
    moreBtn.addEventListener('click', function () {
      shown += PAGE_SIZE;
      render();
    });
  }
  if (emptyClear) emptyClear.addEventListener('click', clearFilters);

  // Intercept tag links inside archive rows to filter in place (same page, pushState).
  resultsBox.addEventListener('click', function (e) {
    var link = e.target.closest('a.text-tag-link');
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    state.tag = link.dataset.tag || resolveTag(link.textContent.trim());
    shown = PAGE_SIZE;
    render('push');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  window.addEventListener('popstate', function () {
    state = stateFromUrl();
    shown = PAGE_SIZE;
    render();
  });

  render();
})();
