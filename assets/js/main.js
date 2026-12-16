(function () {
  const root = document.documentElement;
  let lastGiscusTheme = null;

  function syncGiscusTheme(theme) {
    const iframe = document.querySelector('iframe.giscus-frame');
    if (!iframe || !iframe.contentWindow) return;
    const target = theme === 'dark' ? 'noborder_dark' : 'noborder_light';
    if (target === lastGiscusTheme) return;
    lastGiscusTheme = target;
    iframe.contentWindow.postMessage(
      { giscus: { setConfig: { theme: target } } },
      'https://giscus.app'
    );
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== 'https://giscus.app') return;
    if (event.data && typeof event.data === 'object' && 'giscus' in event.data) {
      syncGiscusTheme(root.dataset.theme || 'light');
    }
  });

  // 1. Light / Dark theme toggle
  function applyTheme(theme) {
    root.dataset.theme = theme;
    try {
      localStorage.setItem('cong-blog-theme', theme);
    } catch (_) {}
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    });
    syncGiscusTheme(theme);
  }

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.setAttribute('aria-pressed', root.dataset.theme === 'dark' ? 'true' : 'false');
    btn.addEventListener('click', () => {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });
  });

  // 2. Reading progress bar
  const progressEl = document.querySelector('.read-progress');
  const proseEl = document.querySelector('.prose');
  if (progressEl && proseEl) {
    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const rect = proseEl.getBoundingClientRect();
      const top = rect.top + window.scrollY;
      const total = Math.max(1, proseEl.offsetHeight - window.innerHeight * 0.65);
      const pct = Math.min(100, Math.max(0, ((window.scrollY - top + 120) / total) * 100));
      progressEl.style.setProperty('--read-progress', pct.toFixed(1) + '%');
    };
    window.addEventListener(
      'scroll',
      () => {
        if (!rafId) rafId = requestAnimationFrame(updateProgress);
      },
      { passive: true }
    );
    updateProgress();
  }

  // 3. TOC active heading tracking
  const tocLinks = Array.from(document.querySelectorAll('.toc-nav a[href^="#"]'));
  if (tocLinks.length > 0 && proseEl) {
    const headings = tocLinks
      .map((a) => {
        const id = decodeURIComponent(a.getAttribute('href').slice(1));
        return document.getElementById(id);
      })
      .filter(Boolean);

    const setActive = (id) => {
      tocLinks.forEach((a) => {
        const match = decodeURIComponent(a.getAttribute('href').slice(1)) === id;
        a.classList.toggle('is-active', match);
        if (match) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    };

    if (headings.length > 0) {
      let currentId = headings[0].id;
      const onScroll = () => {
        const offset = 110;
        let candidate = headings[0].id;
        for (const h of headings) {
          if (h.getBoundingClientRect().top <= offset) {
            candidate = h.id;
          } else {
            break;
          }
        }
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40) {
          candidate = headings[headings.length - 1].id;
        }
        if (candidate !== currentId) {
          currentId = candidate;
          setActive(currentId);
        }
      };
      setActive(currentId);
      window.addEventListener('scroll', onScroll, { passive: true });
    }
  }

  // 4. Code block copy button
  document.querySelectorAll('.code-copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const block = btn.closest('.code-block');
      const code = block ? block.querySelector('pre code, pre') : null;
      if (!code) return;
      const text = code.innerText.replace(/\n$/, '');
      try {
        await navigator.clipboard.writeText(text);
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      const prev = btn.textContent;
      btn.textContent = '已复制';
      btn.classList.add('is-copied');
      setTimeout(() => {
        btn.textContent = prev;
        btn.classList.remove('is-copied');
      }, 1500);
    });
  });

  // 4b. Long code block expand / collapse
  document.querySelectorAll('.code-expand-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const block = btn.closest('.code-block');
      if (!block) return;
      const expanded = block.classList.toggle('is-expanded');
      const lines = btn.dataset.lines || '';
      btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      btn.textContent = expanded ? '收起代码 ↑' : `展开全部 ${lines} 行 ↓`;
      if (!expanded) {
        const rect = block.getBoundingClientRect();
        if (rect.top < 72) {
          block.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    });
  });

  // 5. Image Lightbox
  const lightbox = document.getElementById('lightbox-dialog');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCap = document.getElementById('lightbox-caption');
  if (lightbox && lightboxImg) {
    document.querySelectorAll('.prose img[data-lightbox]').forEach((img) => {
      img.addEventListener('click', () => {
        lightboxImg.src = img.currentSrc || img.src;
        lightboxImg.alt = img.alt || '';
        const fig = img.closest('figure');
        const cap = fig ? fig.querySelector('figcaption') : null;
        const capText = cap ? cap.textContent.trim() : '';
        if (lightboxCap) {
          lightboxCap.textContent = capText;
          lightboxCap.hidden = !capText;
        }
        lightbox.showModal();
      });
    });

    const closeBtn = lightbox.querySelector('.lightbox-close');
    if (closeBtn) closeBtn.addEventListener('click', () => lightbox.close());
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox || e.target.classList.contains('lightbox-frame')) {
        lightbox.close();
      }
    });
  }

  // 6. Search Modal (Cmd+K / Ctrl+K / /)
  const searchDialog = document.getElementById('search-dialog');
  const searchInput = document.getElementById('search-input');
  const searchResults = document.getElementById('search-results');
  const searchCount = document.getElementById('search-count');
  const indexUrl = root.dataset.searchIndex;
  let cachedPosts = null;
  let selectedIdx = 0;

  async function ensureIndex() {
    if (cachedPosts) return cachedPosts;
    if (!indexUrl) return [];
    const res = await fetch(indexUrl);
    cachedPosts = await res.json();
    return cachedPosts;
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function renderResults(items, query) {
    if (!searchResults) return;
    if (searchCount) searchCount.textContent = items.length + ' 篇';
    if (items.length === 0) {
      searchResults.innerHTML = `<div class="search-empty">未找到匹配「${escapeHtml(query)}」的文章</div>`;
      return;
    }
    selectedIdx = 0;
    searchResults.innerHTML = items
      .slice(0, 12)
      .map(
        (item, idx) => `
      <a class="search-item${idx === 0 ? ' is-selected' : ''}" href="${escapeHtml(item.url)}" role="option">
        <div class="search-item-top">
          <span class="search-item-title">${escapeHtml(item.title)}</span>
          <span class="search-item-date">${escapeHtml(item.date)}</span>
        </div>
        ${item.description ? `<p class="search-item-desc">${escapeHtml(item.description)}</p>` : ''}
      </a>`
      )
      .join('');
  }

  async function openSearch() {
    if (!searchDialog || !searchInput) return;
    searchDialog.showModal();
    searchInput.focus();
    searchInput.select();
    const posts = await ensureIndex();
    filterSearch(posts, searchInput.value);
  }

  function filterSearch(posts, q) {
    const query = q.trim().toLowerCase();
    if (!query) {
      renderResults(posts, '');
      return;
    }
    const matched = posts.filter((p) => {
      const hay = `${p.title} ${p.description || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
      return hay.includes(query);
    });
    renderResults(matched, q);
  }

  if (searchDialog && searchInput) {
    document.querySelectorAll('[data-search-open]').forEach((btn) => {
      btn.addEventListener('click', openSearch);
    });

    searchInput.addEventListener('input', async () => {
      const posts = await ensureIndex();
      filterSearch(posts, searchInput.value);
    });

    searchInput.addEventListener('keydown', (e) => {
      const items = Array.from(searchResults.querySelectorAll('.search-item'));
      if (items.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[selectedIdx]?.classList.remove('is-selected');
        selectedIdx = (selectedIdx + 1) % items.length;
        items[selectedIdx].classList.add('is-selected');
        items[selectedIdx].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[selectedIdx]?.classList.remove('is-selected');
        selectedIdx = (selectedIdx - 1 + items.length) % items.length;
        items[selectedIdx].classList.add('is-selected');
        items[selectedIdx].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        const target = items[selectedIdx];
        if (target) {
          e.preventDefault();
          window.location.href = target.getAttribute('href');
        }
      }
    });

    searchDialog.addEventListener('click', (e) => {
      if (e.target === searchDialog) searchDialog.close();
    });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchDialog?.open) searchDialog.close();
      else openSearch();
    } else if (
      e.key === '/' &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')
    ) {
      e.preventDefault();
      openSearch();
    }
  });
})();
