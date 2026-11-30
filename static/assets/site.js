(() => {
  const KN = window.KN || { copy: 'Copy link', copied: 'Link copied', close: 'Close', home: '/', homeTitle: document.title, homeLang: '/vi/' };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let drawer = null, activeCard = null; // project drawer state (home page only)

  // ---------- motion helpers ----------
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 4);
  const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
  const tween = (dur, fn, ease = easeInOut) => new Promise((res) => {
    if (reduce) { fn(1); res(); return; }
    const t0 = performance.now();
    const step = (now) => { const t = Math.min(1, (now - t0) / dur); fn(ease(t)); if (t < 1) requestAnimationFrame(step); else res(); };
    requestAnimationFrame(step);
  });
  const HEADER = 70;
  // instant steps: CSS smooth-scrolling must not interfere with frame-by-frame motion
  const jump = (y) => window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  // smooth scrolling for in-page links only, switched on after the browser has done its own jump to #work on arrival
  // (a page prepared in the background on link hover is only shown on click: land on #work instantly first, then switch it on)
  const smoothOn = () => requestAnimationFrame(() => document.documentElement.classList.add('smooth-scroll'));
  if (document.prerendering) {
    document.addEventListener('prerenderingchange', () => {
      const t = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (t) t.scrollIntoView({ behavior: 'instant' });
      smoothOn();
    }, { once: true });
  } else if (document.readyState === 'complete') smoothOn();
  else window.addEventListener('load', smoothOn, { once: true });

  // ---------- header goes solid after the hero ----------
  const header = document.querySelector('.site-header');
  const hero = document.querySelector('.hero');
  // logo → name crossfade follows the scroll: starts when the big name on the slideshow reaches the header,
  // done when the header turns solid (the name hands off from the slideshow to the header)
  const heroName = hero && hero.querySelector('.hero-title .name');
  let wmRaf = 0;
  const onScroll = () => {
    const y = window.scrollY, end = hero ? hero.offsetHeight - 80 : 20;
    header.classList.toggle('is-solid', y > end);
    if (hero && !wmRaf) wmRaf = requestAnimationFrame(() => {
      wmRaf = 0;
      const e = hero.offsetHeight - 80;
      const start = Math.min(e - 1, heroName ? heroName.getBoundingClientRect().top + window.scrollY - header.offsetHeight : e * 0.5);
      const p = Math.min(1, Math.max(0, (window.scrollY - start) / (e - start)));
      header.style.setProperty('--wm', p.toFixed(3));
      header.classList.toggle('wm-past', p > 0.5);
    });
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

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

  // ---------- lightbox (fades in/out, crossfades between stills) ----------
  const lb = document.querySelector('.lightbox');
  const lbImg = lb?.querySelector('img');
  let lbItems = [], lbCur = 0;
  const lbShow = (n) => {
    lbCur = (n + lbItems.length) % lbItems.length;
    const src = lbItems[lbCur].dataset.full;
    lbImg.classList.add('is-loading');
    const pre = new Image();
    pre.onload = pre.onerror = () => { lbImg.src = src; lbImg.alt = lbItems[lbCur].querySelector('img')?.alt || ''; requestAnimationFrame(() => lbImg.classList.remove('is-loading')); };
    pre.src = src;
  };
  function openLightbox(still) {
    lbItems = [...still.closest('.project').querySelectorAll('.still')];
    lbShow(lbItems.indexOf(still));
    lb.hidden = false; document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => lb.classList.add('is-on')));
  }
  const lbClose = () => {
    lb.classList.remove('is-on'); document.body.style.overflow = '';
    setTimeout(() => { if (!lb.classList.contains('is-on')) { lb.hidden = true; lbImg.src = ''; } }, reduce ? 0 : 260);
  };
  lb?.addEventListener('click', (e) => { if (e.target !== lbImg) lbClose(); else lbShow(lbCur + 1); });
  document.addEventListener('keydown', (e) => {
    if (lb && !lb.hidden) {
      if (e.key === 'Escape') lbClose();
      if (e.key === 'ArrowRight') lbShow(lbCur + 1);
      if (e.key === 'ArrowLeft') lbShow(lbCur - 1);
    } else if (e.key === 'Escape' && drawer) run(() => closeDrawer(true));
  });

  // ---------- category filters (crossfade: the old layout dissolves into the new one) ----------
  const grid = document.querySelector('.grid');
  const buttons = document.querySelectorAll('.filters button');
  const XFADE = 420;
  buttons.forEach((b) => b.addEventListener('click', () => run(async () => {
    if (b.classList.contains('is-on')) return;
    if (drawer) await closeDrawer(true);
    buttons.forEach((x) => x.classList.toggle('is-on', x === b));
    const f = b.dataset.filter;
    const cards = [...grid.querySelectorAll(':scope > .card')];
    // a frozen copy of the current layout sits on top and fades away
    const ghost = grid.cloneNode(true);
    ghost.classList.add('grid-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    const oldH = grid.offsetHeight;
    const oldCount = cards.filter((c) => !c.hidden).length;
    cards.forEach((c) => { c.hidden = f !== 'all' && c.dataset.group !== f; });
    if (reduce) return;
    // the new projects sit fully visible underneath, so each old thumbnail dissolves straight into
    // the one taking its place (no dip to black); only slots that were empty before fade in
    const shown = cards.filter((c) => !c.hidden).slice(oldCount);
    shown.forEach((c) => c.classList.add('is-veiled'));
    const newH = grid.offsetHeight;
    grid.classList.add('is-crossfading');
    grid.style.height = oldH + 'px';
    grid.append(ghost);
    grid.offsetHeight; // commit the starting state before animating
    requestAnimationFrame(() => {
      grid.style.height = newH + 'px';
      ghost.style.opacity = '0';
      shown.forEach((c) => c.classList.remove('is-veiled'));
    });
    await wait(XFADE);
    ghost.remove();
    grid.style.height = '';
    grid.classList.remove('is-crossfading');
  })));

  // ---------- project drawer ----------
  // Opens under the clicked row like an iOS 6 folder; the URL becomes the project's own page.
  // All open/close/switch steps run one after another so animations never fight each other.
  let chain = Promise.resolve();
  function run(fn) { chain = chain.then(fn).catch((err) => console.error(err)); return chain; }
  if (!grid) return;

  const langLink = document.querySelector('.site-header .lang');
  const cache = new Map();
  const absTop = (el) => el.getBoundingClientRect().top + window.scrollY;
  const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;

  const fetchProject = (url) => {
    if (!cache.has(url)) {
      cache.set(url, fetch(url).then((r) => r.text()).then((html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        return { node: doc.querySelector('.project'), title: doc.title, langHref: doc.querySelector('.site-header .lang')?.getAttribute('href') };
      }).catch((err) => { cache.delete(url); throw err; }));
    }
    return cache.get(url);
  };

  // last visible card in the same row as `card` (from the column count, so an open drawer can't distort it)
  const rowEnd = (card) => {
    const cards = [...grid.querySelectorAll('.card:not([hidden])')];
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    const i = cards.indexOf(card);
    return cards[Math.min(cards.length - 1, Math.floor(i / cols) * cols + cols - 1)];
  };

  // the notch is a cutout in the drawer (clip-path), centred under the active card
  const placeNotch = (d = drawer, card = activeCard) => {
    if (!d || !card) return;
    const r = card.getBoundingClientRect(), b = d.getBoundingClientRect();
    d.style.setProperty('--notch-x', (r.left + r.width / 2 - b.left) + 'px');
  };

  // drawer background: the project's thumbnail, blurred, behind the drawer content; crossfades when switching projects
  const setBackdrop = (d, card) => {
    const bg = d.querySelector('.drawer-bg');
    const im = card.querySelector('.card-img img');
    const src = im && (im.currentSrc || im.src);
    if (!bg || !src || bg.dataset.src === src) return;
    const old = [...bg.children];
    const first = !bg.dataset.src && !old.length;
    bg.dataset.src = src;
    const layer = document.createElement('div');
    layer.className = 'bd-layer' + (first ? ' is-on' : '');
    layer.style.backgroundImage = `url("${src.replace(/"/g, '%22')}")`;
    bg.appendChild(layer);
    if (first) return;
    // true crossfade: the old image fades out while the new one fades in (no brightness bump, no pop at the end).
    // Start only once the new image is decoded, so it can't appear late.
    const start = () => requestAnimationFrame(() => {
      if (bg.dataset.src !== src) return;   // switched again meanwhile
      old.forEach((o) => o.classList.remove('is-on'));
      layer.classList.add('is-on');
      setTimeout(() => old.forEach((o) => o.remove()), reduce ? 0 : 1000);
    });
    const pre = new Image(); pre.src = src;
    (pre.decode ? pre.decode() : Promise.resolve()).then(start, start);
  };

  const select = (card) => {
    grid.querySelectorAll('.card.is-active').forEach((c) => c.classList.remove('is-active'));
    if (card) card.classList.add('is-active');
    grid.classList.toggle('has-active', !!card);
  };

  // Fade the drawer's content, then shrink the drawer to just the part on screen.
  // Only the dark background is visible at that moment, so the screen looks unchanged —
  // this lets the real collapse animate over a short distance instead of thousands of pixels.
  async function trimToVisible(d) {
    d.classList.add('is-fading');
    await wait(170);
    const top = absTop(d), h = d.offsetHeight, y = window.scrollY, vh = window.innerHeight;
    let visible;
    if (top >= y + vh) visible = 0;                          // drawer entirely below the screen
    else if (top >= y) visible = Math.min(h, y + vh - top);  // drawer starts on screen
    else {                                                   // drawer starts above the screen
      visible = Math.min(h - (y - top), vh);
      d.style.height = visible + 'px';
      jump(top);                               // same picture, shorter page
      return visible;
    }
    d.style.height = visible + 'px';
    return visible;
  }

  // Animate drawer height and page scroll on ONE timeline, so they never fight.
  function glide(d, fromH, toH, toScroll, base, easeH) {
    const fromS = window.scrollY;
    const dist = toScroll == null ? 0 : Math.abs(toScroll - fromS);
    const dur = Math.min(900, base + dist * 0.18 + Math.abs(toH - fromH) * 0.08);
    return tween(dur, (t) => {
      d.style.height = (fromH + (toH - fromH) * easeH(t)) + 'px';
      if (toScroll != null) jump(fromS + (Math.min(toScroll, maxScroll()) - fromS) * easeInOut(t));
    }, (t) => t);
  }

  const cardScrollTarget = (card) => Math.max(0, absTop(card) - HEADER);

  // Close = a simple crossfade: the project fades out while the other projects brighten.
  // The drawer is only removed once invisible; any layout change happens while nothing is on show,
  // and the cards that were hidden behind it fade in.
  // `stay` (optional): an element that must not move on screen (used when switching rows).
  // `land` (optional): a card to arrive at (used when switching rows) — the jump happens while faded.
  async function closeDrawer(updateURL, stay = null, land = null) {
    if (!drawer) return;
    const d = drawer, card = activeCard;
    drawer = null; activeCard = null;
    if (updateURL) { history.pushState({}, '', KN.home); document.title = KN.homeTitle; if (langLink) langLink.href = KN.homeLang; }
    select(null);                                   // other projects brighten (CSS transition)
    d.classList.add('is-closing');                  // project fades out (CSS transition)
    await wait(240);

    const cards = [...grid.querySelectorAll('.card:not([hidden])')];
    const cardGone = land || (card && card.getBoundingClientRect().bottom < HEADER);   // thumbnail scrolled off the top
    const fadeIn = stay ? [] : (cardGone ? cards : cards.filter((c) => d.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING));
    fadeIn.forEach((c) => c.classList.add('is-veiled'));
    const keep = stay || (!cardGone ? card : null);
    const before = keep ? keep.getBoundingClientRect().top : 0;
    d.remove();
    if (keep) jump(window.scrollY + keep.getBoundingClientRect().top - before);   // nothing on screen moves
    else if (land || card) jump(cardScrollTarget(land || card));                  // land on the thumbnail
    void grid.offsetHeight;                                                       // commit before fading in
    requestAnimationFrame(() => fadeIn.forEach((c) => c.classList.remove('is-veiled')));
    await wait(stay ? 0 : 120);
  }

  function makeDrawer() {
    const d = document.createElement('div');
    d.className = 'drawer';
    d.style.height = '0px';
    d.innerHTML = `<div class="drawer-bg" aria-hidden="true"></div><div class="drawer-inner">
      <div class="drawer-bar"><button class="x" aria-label="${KN.close}">×</button></div>
      <div class="drawer-body"></div></div>`;
    return d;
  }

  // Switching to a project in another row: the whole Work area dips to dark as one,
  // everything is swapped while nothing is visible (old drawer out, new drawer in at full size,
  // page placed on the new card), then it all rises back together. No intermediate states on show.
  async function switchRows(card, data, push) {
    const old = drawer;
    grid.classList.add('is-dipping');
    await wait(270);

    old.remove();
    const d = makeDrawer();
    d.style.height = 'auto';
    d.classList.add('is-ready');
    rowEnd(card).after(d);
    drawer = d; activeCard = card;
    select(card);
    setBackdrop(d, card);
    placeNotch(d, card);
    d.querySelector('.drawer-body').appendChild(data.node.cloneNode(true));
    if (push) history.pushState({ slug: card.dataset.slug }, '', card.getAttribute('href'));
    document.title = data.title;
    if (langLink && data.langHref) langLink.href = data.langHref;
    jump(cardScrollTarget(card));
    placeNotch(d, card);

    void grid.offsetHeight;                         // commit the new layout while still dark
    grid.classList.add('is-rising');
    grid.classList.remove('is-dipping');
    await wait(460);
    grid.classList.remove('is-rising');
  }

  async function openDrawer(card, push = true) {
    if (activeCard === card) return closeDrawer(true);
    const url = card.getAttribute('href');
    let data;
    card.classList.add('is-loading');
    try { data = await fetchProject(url); } catch { location.href = url; return; } finally { card.classList.remove('is-loading'); }

    const anchor = rowEnd(card);
    let d = drawer, fromH = 0;
    if (d && d.previousElementSibling === anchor) {
      // same row: fade out, swap content, resize in place
      fromH = await trimToVisible(d);
    } else if (d) {
      return switchRows(card, data, push);  // different row: one dip-to-dark crossfade
    }
    if (!d) { d = makeDrawer(); anchor.after(d); d.classList.add('is-fading'); }

    drawer = d; activeCard = card;
    select(card);
    setBackdrop(d, card);
    placeNotch(d, card);

    const body = d.querySelector('.drawer-body');
    body.innerHTML = '';
    body.appendChild(data.node.cloneNode(true));

    if (push) history.pushState({ slug: card.dataset.slug }, '', url);
    document.title = data.title;
    if (langLink && data.langHref) langLink.href = data.langHref;

    // open to one screen's height (the rest is revealed by simply scrolling), while the page glides the card to the top
    const full = d.querySelector('.drawer-inner').scrollHeight;
    const toH = Math.min(full, window.innerHeight);
    requestAnimationFrame(() => d.classList.remove('is-fading'));
    await glide(d, fromH, toH, cardScrollTarget(card), 420, easeOut);
    if (drawer === d) { d.style.height = 'auto'; d.classList.add('is-ready'); }
  }

  grid.addEventListener('click', (e) => {
    if (e.target.closest('.drawer .x')) { e.preventDefault(); run(() => closeDrawer(true)); return; }
    const card = e.target.closest('.card');
    if (!card || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let cmd-click open a new tab
    e.preventDefault();
    if (e.detail > 0) card.blur();
    run(() => openDrawer(card));
  });

  // opened from a shared project link: the drawer is already in the HTML — put it under the right row
  const preOpen = grid.querySelector('.drawer');
  if (preOpen) {
    drawer = preOpen;
    activeCard = grid.querySelector(`.card[data-slug="${grid.dataset.open}"]`);
    select(activeCard);
    cache.set(activeCard.getAttribute('href'), Promise.resolve({ node: preOpen.querySelector('.project'), title: document.title, langHref: langLink?.getAttribute('href') }));
    drawer.classList.add('is-ready');
    const fix = () => { const a = rowEnd(activeCard); if (drawer && drawer.previousElementSibling !== a) a.after(drawer); placeNotch(); };
    fix();
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    jump(cardScrollTarget(activeCard));
    window.addEventListener('load', () => { if (!drawer) return; fix(); jump(cardScrollTarget(activeCard)); });
  }

  // prefetch on hover / touch so the drawer opens instantly
  const prefetch = (e) => { const c = e.target.closest?.('.card'); if (c) fetchProject(c.getAttribute('href')).catch(() => {}); };
  grid.addEventListener('pointerover', prefetch);
  grid.addEventListener('touchstart', prefetch, { passive: true });

  window.addEventListener('popstate', () => run(async () => {
    const card = [...grid.querySelectorAll('.card')].find((c) => c.getAttribute('href') === location.pathname);
    if (card) { if (card !== activeCard) await openDrawer(card, false); }
    else await closeDrawer(false);
  }));
  window.addEventListener('resize', () => {
    if (!drawer || !activeCard) return;
    const anchor = rowEnd(activeCard);
    if (drawer.previousElementSibling !== anchor) anchor.after(drawer);
    placeNotch();
  });
})();
