(() => {
  const KN = window.KN || { copy: 'Copy link', copied: 'Link copied', close: 'Close', home: '/', homeTitle: document.title, homeLang: '/vi/' };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let drawer = null, activeCard = null; // project drawer state (home page only)

  // ---------- header goes solid after the hero ----------
  const header = document.querySelector('.site-header');
  const hero = document.querySelector('.hero');
  const onScroll = () => header.classList.toggle('is-solid', window.scrollY > (hero ? hero.offsetHeight - 80 : 20));
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // ---------- hero slideshow (until a reel is set) ----------
  const slides = [...document.querySelectorAll('.hero-slide')];
  if (slides.length > 1 && !reduce) {
    let i = 0;
    setInterval(() => { slides[i].classList.remove('is-on'); i = (i + 1) % slides.length; slides[i].classList.add('is-on'); }, 6000);
  }

  // ---------- delegated clicks: play video, copy link, open stills ----------
  document.addEventListener('click', async (e) => {
    const play = e.target.closest('.play');
    if (play) {
      const p = play.closest('.player');
      const f = document.createElement('iframe');
      f.src = p.dataset.embed; f.allow = 'autoplay; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.title = document.title;
      p.innerHTML = ''; p.appendChild(f);
      return;
    }
    const copy = e.target.closest('.copy-link');
    if (copy) {
      try { await navigator.clipboard.writeText(copy.dataset.url); }
      catch { window.prompt(KN.copy, copy.dataset.url); }
      copy.textContent = KN.copied; copy.classList.add('is-done');
      setTimeout(() => { copy.textContent = KN.copy; copy.classList.remove('is-done'); }, 2000);
      return;
    }
    const still = e.target.closest('.still');
    if (still) openLightbox(still);
  });

  // ---------- lightbox ----------
  const lb = document.querySelector('.lightbox');
  const lbImg = lb?.querySelector('img');
  let lbItems = [], lbCur = 0;
  const lbShow = (n) => { lbCur = (n + lbItems.length) % lbItems.length; lbImg.src = lbItems[lbCur].dataset.full; lbImg.alt = lbItems[lbCur].querySelector('img')?.alt || ''; };
  function openLightbox(still) {
    lbItems = [...still.closest('.project').querySelectorAll('.still')];
    lbShow(lbItems.indexOf(still)); lb.hidden = false; document.body.style.overflow = 'hidden';
  }
  const lbClose = () => { lb.hidden = true; lbImg.src = ''; document.body.style.overflow = ''; };
  lb?.addEventListener('click', (e) => { if (e.target !== lbImg) lbClose(); else lbShow(lbCur + 1); });
  document.addEventListener('keydown', (e) => {
    if (lb && !lb.hidden) {
      if (e.key === 'Escape') lbClose();
      if (e.key === 'ArrowRight') lbShow(lbCur + 1);
      if (e.key === 'ArrowLeft') lbShow(lbCur - 1);
    } else if (e.key === 'Escape' && drawer) closeDrawer(true);
  });

  // ---------- category filters ----------
  const grid = document.querySelector('.grid');
  const buttons = document.querySelectorAll('.filters button');
  buttons.forEach((b) => b.addEventListener('click', () => {
    if (drawer) closeDrawer(true, true);
    buttons.forEach((x) => x.classList.toggle('is-on', x === b));
    const f = b.dataset.filter;
    document.querySelectorAll('.card').forEach((c) => { c.hidden = f !== 'all' && c.dataset.group !== f; });
  }));

  // ---------- project drawer: opens under the clicked row, URL = the project's own page ----------
  if (!grid) return;
  const homeURL = KN.home;            // "/" or "/vi/"
  const homeTitle = KN.homeTitle;
  const langLink = document.querySelector('.site-header .lang');
  const homeLangHref = KN.homeLang;
  const cache = new Map();

  const fetchProject = (url) => {
    if (!cache.has(url)) {
      cache.set(url, fetch(url).then((r) => r.text()).then((html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        return { node: doc.querySelector('.project'), title: doc.title, langHref: doc.querySelector('.site-header .lang')?.getAttribute('href') };
      }).catch((err) => { cache.delete(url); throw err; }));
    }
    return cache.get(url);
  };

  // last visible card in the same row as `card`
  // (worked out from the column count, so an open drawer can't distort it)
  const rowEnd = (card) => {
    const cards = [...grid.querySelectorAll('.card:not([hidden])')];
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    const i = cards.indexOf(card);
    return cards[Math.min(cards.length - 1, Math.floor(i / cols) * cols + cols - 1)];
  };

  const placeNotch = () => {
    if (!drawer || !activeCard) return;
    const r = activeCard.getBoundingClientRect(), d = drawer.getBoundingClientRect();
    drawer.querySelector('.drawer-notch').style.left = (r.left + r.width / 2 - d.left) + 'px';
  };

  const setHeight = (el, to) => {
    if (reduce) { el.style.height = to === 0 ? '0px' : 'auto'; return; }
    el.style.height = el.offsetHeight + 'px';
    requestAnimationFrame(() => { el.style.height = (to === 0 ? 0 : el.firstElementChild.scrollHeight) + 'px'; });
  };

  function closeDrawer(updateURL, instant) {
    if (!drawer) return;
    const d = drawer;
    drawer = null;
    grid.querySelectorAll('.card.is-active').forEach((c) => c.classList.remove('is-active')); activeCard = null;
    grid.classList.remove('has-active');
    if (instant || reduce) d.remove();
    else { d.classList.remove('is-open'); setHeight(d, 0); d.addEventListener('transitionend', () => d.remove(), { once: true }); }
    if (updateURL) { history.pushState({}, '', homeURL); document.title = homeTitle; if (langLink) langLink.href = homeLangHref; }
  }

  async function openDrawer(card, push = true) {
    const url = card.getAttribute('href');
    if (activeCard === card) { closeDrawer(true); return; }
    const anchor = rowEnd(card);
    let d = drawer;
    // always clear the previous selection first (any row)
    grid.querySelectorAll('.card.is-active').forEach((c) => c.classList.remove('is-active'));
    if (d && d.previousElementSibling === anchor) {
      // same row: swap content in place
    } else {
      if (d) {
        // remove the old drawer; if it sat above, compensate the scroll so nothing jumps
        const above = d.getBoundingClientRect().top < card.getBoundingClientRect().top;
        const h = d.offsetHeight;
        d.remove(); drawer = null;
        if (above) window.scrollBy(0, -h);
      }
      d = document.createElement('div');
      d.className = 'drawer';
      d.innerHTML = `<div class="drawer-inner"><span class="drawer-notch"></span>
        <div class="drawer-bar"><button class="x" aria-label="${KN.close}">×</button></div>
        <div class="drawer-body"><p class="drawer-loading">…</p></div></div>`;
      anchor.after(d);
    }
    drawer = d; activeCard = card;
    card.classList.add('is-active'); grid.classList.add('has-active');
    placeNotch();

    let data;
    try { data = await fetchProject(url); } catch { location.href = url; return; }
    if (drawer !== d || activeCard !== card) return; // user clicked elsewhere meanwhile
    const body = d.querySelector('.drawer-body');
    body.innerHTML = '';
    body.appendChild(data.node.cloneNode(true));
    d.classList.remove('is-open');
    requestAnimationFrame(() => { d.classList.add('is-open'); setHeight(d, 1); });
    d.addEventListener('transitionend', (e) => { if (e.target === d && drawer === d) d.style.height = 'auto'; });

    if (push) history.pushState({ slug: card.dataset.slug }, '', url);
    document.title = data.title;
    if (langLink && data.langHref) langLink.href = data.langHref;

    // keep the clicked thumbnail in view at the top, drawer opening beneath it
    const y = card.getBoundingClientRect().top + window.scrollY - 70;
    window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
  }

  grid.addEventListener('click', (e) => {
    if (e.target.closest('.drawer .x')) { e.preventDefault(); closeDrawer(true); return; }
    const card = e.target.closest('.card');
    if (!card || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let cmd-click open a new tab
    e.preventDefault();
    if (e.detail > 0) card.blur();
    openDrawer(card);
  });
  // opened from a shared project link: the drawer is already in the HTML — put it under the right row
  const pre = grid.querySelector('.drawer');
  if (pre) {
    drawer = pre;
    activeCard = grid.querySelector(`.card[data-slug="${grid.dataset.open}"]`);
    activeCard?.classList.add('is-active');
    cache.set(activeCard.getAttribute('href'), Promise.resolve({ node: pre.querySelector('.project'), title: document.title, langHref: langLink?.getAttribute('href') }));
    const fix = () => { const a = rowEnd(activeCard); if (drawer.previousElementSibling !== a) a.after(drawer); placeNotch(); };
    fix();
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, activeCard.getBoundingClientRect().top + window.scrollY - 70);
    window.addEventListener('load', () => { fix(); window.scrollTo(0, activeCard.getBoundingClientRect().top + window.scrollY - 70); });
  }

  // prefetch on hover / touch so the drawer opens instantly
  const prefetch = (e) => { const c = e.target.closest?.('.card'); if (c) fetchProject(c.getAttribute('href')).catch(() => {}); };
  grid.addEventListener('pointerover', prefetch);
  grid.addEventListener('touchstart', prefetch, { passive: true });

  window.addEventListener('popstate', () => {
    const card = [...grid.querySelectorAll('.card')].find((c) => c.getAttribute('href') === location.pathname);
    if (card) openDrawer(card, false); else closeDrawer(false);
  });
  window.addEventListener('resize', () => {
    if (!drawer || !activeCard) return;
    const anchor = rowEnd(activeCard);
    if (drawer.previousElementSibling !== anchor) anchor.after(drawer);
    placeNotch();
  });
})();
