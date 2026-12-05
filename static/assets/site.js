(() => {
  const KN = window.KN || { copy: 'Copy link', copied: 'Link copied', close: 'Close', home: '/', homeTitle: document.title, homeLang: '/vi/' };
  // Khánh (Dec 3, 2026): the site animates even when the device's Reduce Motion setting is on. To respect the setting
  // again, use matchMedia('(prefers-reduced-motion: reduce)').matches here (and restore the CSS rules, see git history).
  const reduce = false;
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

  // ---------- page fade where the browser has no cross-page view transitions (Firefox): fade out, then go ----------
  // Fading in is CSS (style.css, html.no-vt). Listens on window, so links other code handles (cards, drawer) are left alone.
  const root = document.documentElement;
  if (root.classList.contains('no-vt')) {
    let leaving = 0;
    window.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href]');
      if (!a || a.target || a.hasAttribute('download')) return;
      const to = new URL(a.href, location.href);
      // pages only: not other sites, mail / phone links, files, or a jump within this page
      if (to.origin !== location.origin || !to.pathname.endsWith('/') || (to.pathname === location.pathname && to.search === location.search)) return;
      e.preventDefault();
      root.classList.add('is-leaving');
      clearTimeout(leaving);
      leaving = setTimeout(() => location.assign(to.href), 180);
    });
    // Back / Forward can restore this page as it was left (faded out): show it again, with the fade-in
    window.addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      root.classList.remove('vt-in', 'is-leaving');
      void root.offsetWidth;
      root.classList.add('vt-in');
    });
  }

  // Language dropdown: a tap elsewhere or Escape closes it (Escape then leaves an open project alone)
  const langMenu = document.querySelector('.lang-menu');
  if (langMenu) {
    // closing waits for the list to animate out (style.css .is-closing)
    let closing = 0;
    const keepOpen = () => { clearTimeout(closing); closing = 0; langMenu.classList.remove('is-closing'); };
    const closeMenu = () => {
      if (!langMenu.open || closing) return;
      langMenu.classList.add('is-closing');
      closing = setTimeout(() => { langMenu.open = false; keepOpen(); }, 140);
    };
    langMenu.querySelector('summary').addEventListener('click', (e) => {
      if (!langMenu.open) return;                     // opening: the browser does it
      e.preventDefault();
      if (closing) keepOpen(); else closeMenu();
    });
    document.addEventListener('click', (e) => { if (!langMenu.contains(e.target)) closeMenu(); });
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !langMenu.open) return;
      e.stopImmediatePropagation();
      closeMenu();
      langMenu.querySelector('summary').focus();
    }, true);
  }
  // ---------- header goes solid after the hero ----------
  const header = document.querySelector('.site-header');
  const hero = document.querySelector('.hero');
  // logo → name crossfade follows the scroll: starts when the big name on the slideshow reaches the header,
  // done when the header turns solid (the name hands off from the slideshow to the header)
  const heroName = hero && hero.querySelector('.hero-title .name');
  // Geometry is measured once (and again on resize / when fonts and images have settled), never during the
  // scroll itself: reading layout inside a scroll frame, right after the montage has moved, forced a full layout
  // every frame, which phones felt as lag. Scrolling only reads scrollY and writes when something changes.
  let wmRaf = 0, geo = { end: 20, start: 10 }, lastP = -1, lastSolid = null;
  const coarse = matchMedia('(hover: none), (pointer: coarse)').matches;
  const measureHero = () => {
    const y = window.scrollY, e = hero ? hero.offsetHeight - 80 : 20;
    geo = { end: e, start: Math.min(e - 1, heroName ? heroName.getBoundingClientRect().top + y - header.offsetHeight : e * 0.5) };
  };
  const onScroll = () => {
    const y = window.scrollY, solid = y > geo.end;
    if (solid !== lastSolid) { header.classList.toggle('is-solid', solid); lastSolid = solid; }
    if (hero && !wmRaf) wmRaf = requestAnimationFrame(() => {
      wmRaf = 0;
      let p = Math.min(1, Math.max(0, (window.scrollY - geo.start) / (geo.end - geo.start)));
      if (coarse) p = Math.round(p * 20) / 20;               // touch screens: blur / tint change in 5% steps
      if (Math.abs(p - lastP) < 0.004 && !(p === 0 || p === 1) ) return;
      if (p === lastP) return;
      lastP = p;
      header.style.setProperty('--wm', p.toFixed(3));
      header.classList.toggle('wm-past', p > 0.5);
    });
  };
  measureHero();
  addEventListener('load', () => { measureHero(); onScroll(); }, { once: true });
  document.fonts?.ready.then(() => { measureHero(); onScroll(); });
  addEventListener('resize', () => { measureHero(); onScroll(); }, { passive: true });
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // ---------- project thumbnails: after the page has loaded, fetch the ones within about two screens of where the
  // visitor is, so a couple of scrolls down they're already there (phones' own lazy loading starts very late) ----------
  const nearThumbs = () => {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { const im = e.target; im.loading = 'eager'; io.unobserve(im); } }), { rootMargin: '200% 0px 200% 0px' });
    document.querySelectorAll('.grid .card img[loading="lazy"], .stills-grid img[loading="lazy"], .bts-grid img[loading="lazy"]').forEach((im) => io.observe(im));
  };
  if (document.readyState === 'complete') setTimeout(nearThumbs, 300); else addEventListener('load', () => setTimeout(nearThumbs, 300), { once: true });


  // ---------- homepage montage: drifting rows you can also drag / swipe / scroll sideways ----------
  // Each row drifts on its own (alternate rows the other way), always, also under the pointer; dragging (mouse or finger) or a sideways trackpad scroll moves it by hand, with a little
  // momentum, then the drift picks up again. Each row holds its stills twice, so the position simply wraps.
  // drift(): shared by the homepage montage (three rows, each on its own, alternating) and the About "From set"
  // album (one sheet of three rows moving together as one, Khánh). Each `.m-row` holds a `.m-track` with its
  // content twice over, so the position simply wraps at half its width.
  const drift = (montageEl, { near = '0px 50% 0px 50%', onClick, speeds, oneWay = false }) => {
    const SPEED = 28;                                          // px per second
    // fetch each still just before it comes into view (from up to half a screen away)
    const wakeTile = (im) => { if (!im.dataset.src) return; if (im.dataset.srcset) im.srcset = im.dataset.srcset; im.src = im.dataset.src; im.removeAttribute('data-src'); im.removeAttribute('data-srcset'); };
    // While the page loads: stills within half a screen. Once it has loaded: within two screens either side, so a
    // couple of quick swipes / drags on a row never reach stills that aren't there yet (Khánh).
    const watch = (margin) => {
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { wakeTile(e.target); io.unobserve(e.target); } }), { rootMargin: margin });
      montageEl.querySelectorAll('img[data-src]').forEach((im) => io.observe(im));
      return io;
    };
    let tio = watch(near);
    const widen = () => { tio.disconnect(); tio = watch('0px 200% 0px 200%'); };
    if (document.readyState === 'complete') setTimeout(widen, 400); else addEventListener('load', () => setTimeout(widen, 400), { once: true });

    const rows = [...montageEl.querySelectorAll('.m-row')].map((row, k) => ({
      row, track: row.querySelector('.m-track'), dir: !oneWay && row.classList.contains('is-rev') ? 1 : -1, speed: speeds ? speeds[k % speeds.length] : SPEED,
      x: -(k * 1037 + 311), v: 0, f: 1, hover: false, drag: null, half: 0, pend: 0, wAxis: null, wLast: 0,
    }));
    const measure = () => rows.forEach((r) => { r.half = r.track.scrollWidth / 2; });
    measure(); addEventListener('load', measure, { once: true }); addEventListener('resize', () => { clearTimeout(measure.t); measure.t = setTimeout(measure, 150); });
    let visible = true, last = performance.now();
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(montageEl);
    const wrap = (r) => { if (r.half) r.x = ((r.x % r.half) - r.half) % r.half; };   // keep within [-half, 0)
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (visible) rows.forEach((r) => {
        if (!r.drag) {
          r.f += ((reduce ? 0 : r.hover && !drawer ? 0.6 : 1) - r.f) * Math.min(1, dt * 3);   // under the pointer: eases to 60%, never stops (Khánh)
          r.x += (r.dir * r.speed * r.f + r.v) * dt;
          // sideways trackpad scrolling is eased in over a few frames rather than jumped, so it glides
          if (r.pend) { const step = r.pend * Math.min(1, dt * 12); r.x += step; r.pend -= step; if (Math.abs(r.pend) < 0.1) r.pend = 0; }
          r.v *= Math.exp(-dt * 2.6);                                           // momentum after a fling fades
        }
        wrap(r);
        r.track.style.transform = `translate3d(${r.x.toFixed(2)}px,0,0)`;
      });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);

    // sideways enough to belong to the row: anything flatter than ~50° from horizontal (a slanted swipe counts as
    // browsing the row; only a clearly vertical one scrolls the page)
    const sideways = (dx, dy) => Math.abs(dx) * 1.2 >= Math.abs(dy);
    let suppressClick = false;
    rows.forEach((r) => {
      r.row.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') r.hover = true; });
      r.row.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') r.hover = false; });
      r.row.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        r.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: r.x, lx: e.clientX, lt: e.timeStamp, vel: 0, moved: false, pending: true };
        r.v = 0;
      });
      r.row.addEventListener('pointermove', (e) => {
        const d = r.drag; if (!d || d.id !== e.pointerId) return;
        const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
        if (d.pending) {
          if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
          if (!sideways(dx, dy)) { r.drag = null; return; }                 // a vertical swipe: let the page scroll
          d.pending = false; d.moved = true; r.row.classList.add('is-dragging');
          try { r.row.setPointerCapture(e.pointerId); } catch {}
        }
        r.x = d.x0 + dx;
        const dt = Math.max(1, e.timeStamp - d.lt); d.vel = 0.8 * ((e.clientX - d.lx) / dt * 1000) + 0.2 * d.vel; d.lx = e.clientX; d.lt = e.timeStamp;
      });
      const end = (e) => {
        const d = r.drag; if (!d || d.id !== e.pointerId) return;
        if (d.moved) { r.v = Math.max(-2500, Math.min(2500, d.vel)) - r.dir * r.speed * r.f; suppressClick = true; setTimeout(() => { suppressClick = false; }, 0); }
        r.drag = null; r.row.classList.remove('is-dragging');
      };
      r.row.addEventListener('pointerup', end); r.row.addEventListener('pointercancel', end);
      // Touch (Dec 1, Khánh: a slanted swipe on the About gallery moved the row AND scrolled the page): the
      // gesture's direction is judged once, at its start, with the same rule as the drag above; a sideways one
      // blocks the page scroll for its whole length (non-passive touchmove, cancelled before scrolling starts).
      let tAxis = null, tsx = 0, tsy = 0;
      r.row.addEventListener('touchstart', (e) => { tAxis = null; tsx = e.touches[0].clientX; tsy = e.touches[0].clientY; }, { passive: true });
      r.row.addEventListener('touchmove', (e) => {
        if (e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - tsx, dy = e.touches[0].clientY - tsy;
        if (tAxis === null) { if (Math.hypot(dx, dy) < 6) return; tAxis = sideways(dx, dy) ? 'x' : 'y'; }
        if (tAxis === 'x' && e.cancelable) e.preventDefault();
      }, { passive: false });
      // Sideways trackpad / shift+wheel scrolling moves the row. Each scroll gesture is judged once, at its start:
      // clearly sideways → the row takes it (eased, see the frame loop); otherwise the whole gesture belongs to the
      // page, so scrolling the page never stalls when the pointer passes over a still.
      r.row.addEventListener('wheel', (e) => {
        if (e.timeStamp - r.wLast > 140) r.wAxis = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.6 ? 'x' : 'y';
        r.wLast = e.timeStamp;
        if (r.wAxis !== 'x') return;
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        e.preventDefault(); r.pend -= dx * (e.deltaMode === 1 ? 16 : 1);
      }, { passive: false });
    });

    montageEl.addEventListener('click', (e) => {
      if (suppressClick) { e.preventDefault(); e.stopPropagation(); return; }   // that was a drag, not a click
      onClick?.(e);
    }, true);
  };
  const montageEl = document.querySelector('.montage');
  // a click on a still opens its project: in the drawer below when its card is showing, otherwise its page.
  // (While a project is open the montage takes no pointer at all, see style.css; a click then just closes it.)
  // every row right → left (Dec 1, Khánh), each at its own speed
  if (montageEl) drift(montageEl, { oneWay: true, speeds: [26, 34, 21], onClick: (e) => {
    const a = e.target.closest('.m-tile'); if (!a) return;
    const card = document.querySelector(`.grid .card[data-slug="${a.dataset.slug}"]:not([hidden])`);
    if (card) { e.preventDefault(); card.click(); }
  } });
  // About album: fetched from a screen above / below; a click on a repeat opens the original photo in the lightbox
  document.querySelectorAll('.album-drift').forEach((el) => drift(el, { near: '100% 50% 100% 50%', onClick: (e) => {
    const c = e.target.closest('.still.is-clone'); if (!c) return;
    e.preventDefault(); e.stopPropagation();
    // the original of the same photo (matched by its photo number: since the album is shuffled, its place in
    // the page is not that number; Dec 1, Khánh: a repeat sometimes opened a different photo)
    const orig = el.querySelector(`.still:not(.is-clone)[data-i="${c.dataset.i}"]`); if (orig) openLightbox(orig);
  } }));

  // ---------- film player: warm up early, start without a black gap ----------
  // Vimeo/YouTube need several new connections (player page, its scripts, the video CDN) before anything plays.
  // Open them as soon as a project or its cover is touched / pointed at, and fetch the player page itself
  // once the pointer is on the cover, so the click only has to start playback.
  const HOSTS = {
    vimeo: ['https://player.vimeo.com', 'https://f.vimeocdn.com', 'https://i.vimeocdn.com', 'https://vod-adaptive-ak.vimeocdn.com', 'https://fresnel.vimeocdn.com'],
    youtube: ['https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://i.ytimg.com', 'https://www.google.com', 'https://jnn-pa.googleapis.com'],
  };
  const warmed = new Set();
  const addLink = (rel, href, cross) => {
    const k = rel + href + (cross ? '#c' : ''); if (warmed.has(k)) return; warmed.add(k);
    const l = document.createElement('link'); l.rel = rel; l.href = href; if (cross) l.crossOrigin = 'anonymous';
    document.head.appendChild(l);
  };
  const warmVideo = (embed, withPage) => {
    if (!embed) return;
    const prov = embed.includes('vimeo') ? 'vimeo' : 'youtube';
    HOSTS[prov].forEach((h) => { addLink('preconnect', h); addLink('preconnect', h, true); });
    if (withPage) addLink('prefetch', embed);
  };
  const warmFrom = (e, withPage) => { const pl = e.target.closest?.('.player[data-embed]'); if (pl) warmVideo(pl.dataset.embed, withPage); };
  document.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') warmFrom(e, true); });
  document.addEventListener('touchstart', (e) => warmFrom(e, true), { passive: true });
  document.addEventListener('focusin', (e) => warmFrom(e, true));
  // a project page or an opened drawer with a film: open the connections straight away
  const warmVisible = () => document.querySelectorAll('.player[data-embed]').forEach((pl) => warmVideo(pl.dataset.embed, false));
  warmVisible();
  new MutationObserver(warmVisible).observe(document.body, { childList: true, subtree: true });

  // ---------- several videos: swipe the cover left / right for the next / previous one (Dec 2, Khánh) ----------
  // Only before it plays (a playing film is the video site's own frame). Vertical swipes still scroll the page
  // (`touch-action: pan-y` on the stage; the browser then cancels the pointer).
  // next (d = 1) or previous (-1) video; a playing one stops. The arrow keys use it too, playing or not: while
  // the video itself has focus the keys go to the video site's frame instead (seeking) and never reach the page.
  const stepVideo = (reel, d) => {
    const items = [...reel.querySelectorAll('.reel-item')];       // (mid-slide, the lit thumbnail says which is chosen)
    items[items.findIndex((b) => b.classList.contains('is-on')) + d]?.click();
  };
  let swipe = null;
  document.addEventListener('pointerdown', (e) => {
    const stage = e.isPrimary && e.pointerType !== 'mouse' && e.target.closest?.('.reel-stage');
    swipe = stage ? { id: e.pointerId, x: e.clientX, y: e.clientY, reel: stage.closest('.reel') } : null;
  });
  document.addEventListener('pointercancel', () => { swipe = null; });
  document.addEventListener('pointerup', (e) => {
    const s = swipe; swipe = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    if (s.reel.querySelector('.reel-stage > .player:is(.is-loading, .is-playing), .reel-stage iframe')) return;
    stepVideo(s.reel, dx < 0 ? 1 : -1);
  });

  // ---------- delegated clicks: play video, copy link, open stills ----------
  document.addEventListener('click', async (e) => {
    // several videos: switch which one the player shows, sliding like a carousel: a later video comes in from the
    // right and pushes the current one out to the left; an earlier one the other way. A playing video stops and
    // goes back to its cover first.
    const ri = e.target.closest('.reel-item');
    if (ri) {
      // Take the keyboard back from the playing video, so ← → switch videos again (Dec 2, Khánh). Done by hand:
      // Safari doesn't focus a clicked button, which would leave the keys going to the video's frame.
      if (document.activeElement?.tagName === 'IFRAME') document.activeElement.blur();
      window.focus(); ri.focus({ preventScroll: true });
      const reel = ri.closest('.reel'), i = +ri.dataset.i, stage = reel.querySelector('.reel-stage');
      const players = [...stage.querySelectorAll(':scope > .player')];
      stage._done?.();                                           // a slide still running: jump it to its end
      const cur = players.findIndex((pl) => !pl.hidden);
      if (cur === i) return;
      const from = players[cur], to = players[i], dir = i > cur ? 1 : -1;
      players.forEach((pl, k) => { if (k !== i && pl._orig) { pl.innerHTML = pl._orig; pl.className = 'player'; pl._orig = null; } });
      reel.querySelectorAll('.reel-item').forEach((b, k) => { b.classList.toggle('is-on', k === i); b.setAttribute('aria-pressed', k === i); });
      const c = reel.querySelector('.reel-count b'); if (c) c.textContent = i + 1;
      // bring its thumbnail into view in the row below, sideways only (the page itself never moves)
      const nav = ri.parentElement, n = nav.getBoundingClientRect(), t = ri.getBoundingClientRect();
      const off = t.left < n.left ? t.left - n.left : t.right > n.right ? t.right - n.right : 0;
      if (off) nav.scrollBy({ left: off, behavior: reduce ? 'auto' : 'smooth' });
      if (reduce || !from) { players.forEach((pl, k) => { pl.hidden = k !== i; }); return; }
      // A strip, like a real carousel: every video between the current one and the chosen one passes through.
      // Each is laid out side by side one stage-width apart (each centred in its slot, at its own size), and the
      // whole strip moves together. The chosen one stays in the page flow so it ends exactly in place.
      const W = stage.getBoundingClientRect().width, h0 = stage.getBoundingClientRect().height;
      const lo = Math.min(cur, i), hi = Math.max(cur, i), strip = players.slice(lo, hi + 1);
      const keep = new Map(strip.map((pl) => [pl, pl.getAttribute('style') || '']));   // own aspect-ratio / --ar stay
      const box = new Map();                                       // each one's own place and size when shown
      strip.forEach((pl) => { players.forEach((q) => { q.hidden = q !== pl; }); const r = pl.getBoundingClientRect(), sr = stage.getBoundingClientRect(); box.set(pl, { left: r.left - sr.left, width: r.width, height: r.height }); });
      players.forEach((q) => { q.hidden = !strip.includes(q); });
      strip.forEach((pl) => { if (pl === to) return; const b = box.get(pl); Object.assign(pl.style, { position: 'absolute', top: '0px', left: `${b.left}px`, width: `${b.width}px`, height: `${b.height}px`, margin: '0' }); });
      const h1 = box.get(to).height;
      // always the same time, however far the jump: a longer strip just passes by faster (Dec 2, Khánh)
      const dur = 750, ease = 'cubic-bezier(.65, 0, .15, 1)';   // soft start, long gentle landing
      stage.classList.add('is-sliding');
      const anims = strip.map((pl) => {
        const k = players.indexOf(pl);
        return pl.animate([{ transform: `translateX(${(k - cur) * W}px)` }, { transform: `translateX(${(k - i) * W}px)` }], { duration: dur, easing: ease, fill: 'forwards' });
      });
      if (Math.abs(h1 - h0) > 1) anims.push(stage.animate([{ height: `${h0}px` }, { height: `${h1}px` }], { duration: dur, easing: ease }));
      const done = () => {
        if (stage._done !== done) return; stage._done = null;
        anims.forEach((a) => a.cancel());
        strip.forEach((pl) => { pl.setAttribute('style', keep.get(pl)); pl.hidden = pl !== to; });
        stage.classList.remove('is-sliding');
      };
      stage._done = done;
      anims[0].finished.then(done, () => {});
      return;
    }
    const play = e.target.closest('.play');
    if (play) {
      const p = play.closest('.player');
      if (p.classList.contains('is-loading')) return;
      // Instant feedback: the ring turns into a spinner and the label says "Loading" the moment it's pressed.
      // The cover stays up while the player loads behind it; for Vimeo it waits until the film is actually
      // playing (Vimeo's own black loading screen stays hidden), then the player fades in.
      p._orig = p._orig || p.innerHTML;   // so switching to another video can put this one back to its cover
      const f = document.createElement('iframe');
      f.src = p.dataset.embed; f.allow = 'autoplay; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.title = document.title;
      p.classList.add('is-loading');
      const lbl = play.querySelector('.play-label'); if (lbl) lbl.textContent = document.documentElement.lang === 'vi' ? 'Đang tải' : 'Loading';
      const timers = [];
      const show = () => {
        if (!f.isConnected || p.classList.contains('is-playing')) return;
        p.classList.add('is-playing'); timers.forEach(clearTimeout); removeEventListener('message', onMsg);
        setTimeout(() => { [...p.children].forEach((c) => { if (c !== f) c.remove(); }); p.classList.remove('is-loading'); }, reduce ? 0 : 400);
      };
      const isVimeo = /player\.vimeo\.com/.test(f.src);
      const onMsg = (m) => {
        if (m.source !== f.contentWindow || !/vimeo\.com$/.test(new URL(m.origin).hostname)) return;
        let d = m.data; try { if (typeof d === 'string') d = JSON.parse(d); } catch { return; }
        if (d?.event === 'ready') {
          f.contentWindow.postMessage(JSON.stringify({ method: 'addEventListener', value: 'playing' }), m.origin);
          timers.push(setTimeout(show, 2500));   // autoplay blocked (some phones): show Vimeo's own play button
        }
        if (d?.event === 'playing' || d?.event === 'play') show();
      };
      if (isVimeo) addEventListener('message', onMsg);
      else f.addEventListener('load', show, { once: true });
      timers.push(setTimeout(show, isVimeo ? 8000 : 4000));   // never leave the cover up for good
      p.appendChild(f);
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
  const lbCap = lb?.querySelector('.lb-cap');
  let lbItems = [], lbCur = 0;
  // Changing photo, like a carousel: the next photo is fetched and decoded first (neighbours are preloaded, so
  // usually instantly) while the current one stays up; then both slide together, the old one out and the new one
  // in from the side it lies on. No fade to black in between. dir: 1 = next, -1 = previous, 0 = just appear (open).
  // from: where the current photo already is (px), when a swipe has dragged it.
  let lbToken = 0, lbAnim = null;
  // Clear the slide without a second entrance: the photo's inline offset is removed while CSS transitions are still
  // off, the animation is dropped, and transitions only come back after that has been applied. (Doing it in the other
  // order let the stylesheet's transform transition replay the photo sliding in from the side.)
  const finishSlide = () => {
    if (!lbAnim) return; const a = lbAnim; lbAnim = null;
    lbImg.style.transition = 'none'; lbImg.style.transform = ''; lbImg.style.opacity = '';
    a.anims.forEach((x) => x.cancel()); a.ghost.remove();
    lbImg.offsetWidth; lbImg.style.transition = '';
  };
  const setSrc = (el, it) => {
    const ss = it.dataset.srcset;
    if (ss) { el.sizes = '100vw'; el.srcset = ss; } else el.removeAttribute('srcset');
    el.src = it.dataset.full; el.alt = it.querySelector('img')?.alt || '';
  };
  const lbShow = (n, dir = 0, from = 0) => {
    lbCur = (n + lbItems.length) % lbItems.length;
    const it = lbItems[lbCur], token = ++lbToken;
    lb.classList.toggle('is-single', lbItems.length < 2);
    // thumbnail strip and caption follow straight away
    if (lbStrip) {
      lbStrip.querySelectorAll('.lb-thumb').forEach((b, k) => { b.classList.toggle('is-on', k === lbCur); if (k === lbCur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      const on = lbStrip.querySelector('.lb-thumb.is-on');
      if (on) lbStrip.scrollTo({ left: on.offsetLeft - (lbStrip.clientWidth - on.offsetWidth) / 2, behavior: lb.classList.contains('is-on') && !reduce ? 'smooth' : 'auto' });
    }
    // album photos show their project and position; project pages stay caption-free
    if (lbCap) { const c = it.dataset.cap; const inAlbum = it.closest('[data-album], .about-side'); lbCap.textContent = inAlbum ? `${c ? c + '  ·  ' : ''}${lbCur + 1} / ${lbItems.length}` : ''; }
    const slide = dir && !reduce && lb.classList.contains('is-on') && lbImg.currentSrc;
    if (!slide) { finishSlide(); lbImg.classList.add('is-loading'); }
    const stage = new Image(); setSrc(stage, it);
    stage.decode().catch(() => {}).then(async () => {
      if (token !== lbToken) return;                             // another photo was asked for meanwhile
      if (!slide) {
        setSrc(lbImg, it);
        await lbImg.decode().catch(() => {});
        if (token === lbToken) requestAnimationFrame(() => lbImg.classList.remove('is-loading'));
      } else {
        finishSlide();
        const W = innerWidth, r = lbImg.getBoundingClientRect();
        const ghost = lbImg.cloneNode(); ghost.className = 'lb-ghost'; ghost.removeAttribute('srcset'); ghost.src = lbImg.currentSrc;
        Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
        lb.appendChild(ghost);
        lbImg.style.transition = 'none'; lbImg.style.opacity = '0';
        setSrc(lbImg, it);
        await lbImg.decode().catch(() => {});
        // a short travel (Khánh: not from the screen edge): the fades do the rest. ~18% of the screen, at most 280px;
        // after a swipe the outgoing photo just carries on a little from where the finger left it
        const travel = Math.min(W * .18, 280);
        const inD = travel, outD = Math.max(travel - Math.abs(from), 40);
        if (token !== lbToken) { ghost.remove(); lbImg.style.opacity = ''; return; }
        const opt = { duration: 460, easing: 'cubic-bezier(.45, 0, .2, 1)', fill: 'forwards' };
        const anims = [
          // a quick fade on top of the slide: the incoming photo fades in early, the outgoing one fades out early
          lbImg.animate([{ transform: `translateX(${dir * inD}px)`, opacity: 0 }, { opacity: 0, offset: .12 }, { opacity: 1, offset: .55 }, { transform: 'translateX(0)', opacity: 1 }], opt),
          ghost.animate([{ transform: 'translateX(0)', opacity: 1 }, { opacity: 0, offset: .45 }, { transform: `translateX(${-dir * outD}px)`, opacity: 0 }], opt),
        ];
        lbImg.style.opacity = '';   // the animation holds it from here
        lbAnim = { anims, ghost };
        anims[0].finished.then(() => { if (lbAnim && lbAnim.ghost === ghost) finishSlide(); }, () => {});
      }
      // fetch the photos either side, so the next arrow / swipe shows at once
      [lbCur + 1, lbCur - 1].forEach((k) => { const nb = lbItems[(k + lbItems.length) % lbItems.length]; if (nb && nb !== lbItems[lbCur]) setSrc(new Image(), nb); });
    });
  };
  // a set = the grid the photo sits in (Stills, Behind the scenes, or the About album): browsing stays inside it
  const lbStrip = lb?.querySelector('.lb-strip');
  const thumbOf = (it) => (it.dataset.srcset || '').split(',')[0].trim().split(' ')[0] || it.querySelector('img')?.currentSrc || it.dataset.full;
  function openLightbox(still) {
    // About page (Khánh): every photo on the page is one set (the two beside the text, then the From set album);
    // elsewhere a set = the grid the photo sits in
    lbItems = document.body.classList.contains('page-about')
      ? [...document.querySelectorAll('main .still:not(.is-clone)')]
      : [...still.parentElement.querySelectorAll(':scope > .still')];
    // thumbnail strip along the bottom: the whole set, the current photo lit; tap one to jump to it
    if (lbStrip) {
      lbStrip.innerHTML = lbItems.length > 1 ? lbItems.map((it, k) => `<button class="lb-thumb" data-k="${k}" aria-label="${k + 1} / ${lbItems.length}"><img src="${thumbOf(it).replace(/"/g, '&quot;')}" alt="" loading="lazy" decoding="async"></button>`).join('') : '';
    }
    lbShow(lbItems.indexOf(still));
    lb.hidden = false; document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => lb.classList.add('is-on')));
  }
  const lbClose = () => {
    finishSlide(); lbToken++;
    lb.classList.remove('is-on'); document.body.style.overflow = '';
    setTimeout(() => { if (!lb.classList.contains('is-on')) { lb.hidden = true; lbImg.removeAttribute('srcset'); lbImg.src = ''; } }, reduce ? 0 : 260);
  };
  let lbSwiped = false;
  lb?.addEventListener('click', (e) => {
    if (lbSwiped) { lbSwiped = false; return; }             // the tap that ended a swipe
    const th = e.target.closest('.lb-thumb');
    if (th) { const k = +th.dataset.k; if (k !== lbCur) lbShow(k, k > lbCur ? 1 : -1); return; }
    if (e.target.closest('.lb-strip')) return;                 // a tap between thumbnails doesn't close
    const nav = e.target.closest('.lb-nav');
    if (nav) { lbShow(lbCur + (nav.classList.contains('lb-next') ? 1 : -1), nav.classList.contains('lb-next') ? 1 : -1); return; }
    if (e.target !== lbImg) lbClose(); else lbShow(lbCur + 1, 1);
  });
  // swipe left / right on phones: the photo follows the finger, then the next one slides in.
  // Swipe down (Dec 1, Khánh: like iOS Photos): the photo follows the finger and shrinks a little while the dark
  // background and the controls fade; let go far / fast enough and it carries on down and the lightbox closes,
  // otherwise it springs back.
  let tx = 0, ty = 0, tdx = 0, tdy = 0, tt = 0, tracking = false, horiz = null;
  const lbChrome = () => lb.querySelectorAll('.lb-nav, .lb-strip, .lb-cap, .lb-close');
  const pullStyle = (dx, dy) => {
    const vh = window.innerHeight, d = dy > 0 ? dy : dy * 0.35;               // pulling up only gives a little
    const p = Math.min(1, Math.abs(d) / (vh * 0.45));
    lbImg.style.transition = 'none';
    lbImg.style.transform = `translate(${dx * 0.7}px, ${d}px) scale(${1 - 0.22 * p})`;
    lb.style.transition = 'none';
    lb.style.backgroundColor = `rgba(0,0,0,${(0.94 * (1 - p)).toFixed(3)})`;
    lbChrome().forEach((el) => { el.style.transition = 'none'; el.style.opacity = String(1 - Math.min(1, p * 2.5)); });
  };
  const pullReset = (animate) => {
    const t = animate ? 'transform .38s cubic-bezier(.22,.61,.36,1)' : 'none';
    lbImg.style.transition = t; lbImg.style.transform = '';
    lb.style.transition = animate ? 'background-color .38s ease, opacity .26s ease' : '';
    lb.style.backgroundColor = '';
    lbChrome().forEach((el) => { el.style.transition = animate ? 'opacity .3s ease' : ''; el.style.opacity = ''; });
    if (animate) setTimeout(() => { if (!tracking) { lbImg.style.transition = ''; lb.style.transition = ''; lbChrome().forEach((el) => { el.style.transition = ''; }); } }, 420);
  };
  lb?.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || e.target.closest('.lb-strip') || lbImg.classList.contains('is-sliding')) { tracking = false; return; }   // the strip scrolls by itself
    tracking = true; horiz = null; tdx = 0; tdy = 0; tt = e.timeStamp; tx = e.touches[0].clientX; ty = e.touches[0].clientY;
  }, { passive: true });
  lb?.addEventListener('touchmove', (e) => {
    if (!tracking) return;
    const dx = e.touches[0].clientX - tx, dy = e.touches[0].clientY - ty;
    if (horiz === null && Math.hypot(dx, dy) > 8) horiz = Math.abs(dx) > Math.abs(dy);
    if (horiz === null) return;
    e.preventDefault();
    if (horiz) {
      if (lbItems.length < 2) return;
      tdx = dx;
      if (!reduce) { lbImg.style.transition = 'none'; lbImg.style.transform = `translateX(${dx}px)`; }
    } else { tdx = dx; tdy = dy; pullStyle(dx, dy); }
  }, { passive: false });
  lb?.addEventListener('touchend', (e) => {
    if (!tracking) return; tracking = false;
    if (horiz === null) return;
    lbSwiped = true; setTimeout(() => { lbSwiped = false; }, 400);
    if (!horiz) {
      const v = tdy / Math.max(1, e.timeStamp - tt);                         // px per ms
      if (tdy > 110 || (tdy > 30 && v > 0.45)) {
        // carry on down and fade out, then close
        const vh = window.innerHeight;
        lbImg.style.transition = 'transform .26s cubic-bezier(.3,.6,.4,1), opacity .26s ease';
        lbImg.style.transform = `translate(${tdx * 0.7}px, ${tdy + vh * 0.35}px) scale(.72)`;
        lbImg.style.opacity = '0';
        lb.style.transition = 'background-color .26s ease, opacity .26s ease';
        lb.style.backgroundColor = 'rgba(0,0,0,0)';
        lbClose();
        setTimeout(() => { lbImg.style.opacity = ''; pullReset(false); }, 300);
      } else pullReset(true);                                                // not far enough: spring back
      return;
    }
    if (lbItems.length < 2) return;
    lbImg.style.transition = '';
    if (Math.abs(tdx) > 50) { const d = tdx < 0 ? 1 : -1; lbShow(lbCur + d, d, tdx); }   // carries on from where the finger left it
    else lbImg.style.transform = '';                        // not far enough: spring back
  });
  document.addEventListener('keydown', (e) => {
    if (lb && !lb.hidden) {
      if (e.key === 'Escape') lbClose();
      if (e.key === 'ArrowRight') lbShow(lbCur + 1, 1);
      if (e.key === 'ArrowLeft') lbShow(lbCur - 1, -1);
    } else if (e.key === 'Escape' && drawer) run(() => closeDrawer(true));
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !(e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)) {
      // ← → browse a project's videos while the video is on screen (Dec 2, Khánh)
      const reel = document.querySelector('.reel'), r = reel?.querySelector('.reel-stage').getBoundingClientRect();
      if (!r || r.bottom <= 0 || r.top >= window.innerHeight) return;
      e.preventDefault(); stepVideo(reel, e.key === 'ArrowRight' ? 1 : -1);
    }
  });

  // ---------- category filters (crossfade: the old layout dissolves into the new one) ----------
  const grid = document.querySelector('.grid');
  const buttons = document.querySelectorAll('.filters button');
  const XFADE = 420;
  buttons.forEach((tab) => tab.addEventListener('click', () => run(async () => {
    // clicking the tab that's already on goes back to Featured (Featured itself stays put)
    let b = tab;
    if (b.classList.contains('is-on')) {
      if (b.dataset.filter === 'featured') return;
      b = document.querySelector('.filters button[data-filter="featured"]');
    }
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
    cards.forEach((c) => { c.hidden = f === 'featured' ? !('featured' in c.dataset) : !('incat' in c.dataset) || c.dataset.group !== f; });
    // Featured and the category tabs each have their own order (data-fo / data-co, written by build.mjs)
    const key = f === 'featured' ? 'fo' : 'co';
    cards.sort((a, b) => (+a.dataset[key] || 9999) - (+b.dataset[key] || 9999));
    grid.append(...cards);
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
      // the small drawer.txt next to each project page (see build.mjs); the full page if that's missing
      const part = url.replace(/\/?$/, '/') + 'drawer.txt';
      const get = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); });
      cache.set(url, get(part).catch(() => get(url)).then((html) => {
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
      const e = easeH(t), h = fromH + (toH - fromH) * e;
      d.style.height = h + 'px';
      if (d._grow) setCancel(d, footprint(h, d._grow.mt) - d._grow.full * e);   // footprint follows full·e exactly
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
    // Near the bottom of the page the drawer collapses (below); then the fade is quicker so it retracts at once
    let quick = false;
    if (!stay && !land && card) {
      const mt0 = parseFloat(getComputedStyle(d).marginTop) || 0;
      const t0 = card.getBoundingClientRect().bottom < HEADER ? cardScrollTarget(card) : window.scrollY;
      quick = t0 > maxScroll() - footprint(d.offsetHeight, mt0) + 1;
    }
    if (quick) d.classList.add('is-quick');
    d.classList.add('is-closing');                  // project fades out (CSS transition)
    await wait(quick ? 110 : 240);

    // Near the bottom of the page, removing the drawer would make the page shorter than where we are, so the
    // browser would snap the scroll position (Khánh: abrupt). Then the (now invisible) drawer is shrunk to its
    // on-screen part and collapsed smoothly instead, the page settling down with it (and gliding back up to the
    // thumbnail if that had scrolled away).
    if (!stay && !land && card) {
      const mt = parseFloat(getComputedStyle(d).marginTop) || 0;
      const gone = card.getBoundingClientRect().bottom < HEADER;
      const target = gone ? cardScrollTarget(card) : window.scrollY;
      if (target > maxScroll() - footprint(d.offsetHeight, mt) + 1) { await collapse(d, gone ? card : null, mt); return; }
    }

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

  async function collapse(d, land, mt) {
    const top = absTop(d), h = d.offsetHeight, y = window.scrollY, vh = window.innerHeight;
    let vis = top >= y ? Math.max(0, Math.min(h, y + vh - top)) : Math.min(h - (y - top), vh);
    d.style.height = vis + 'px';
    if (top < y) jump(top);                         // same picture (the drawer is invisible), shorter page
    const full = footprint(vis, mt), fromS = window.scrollY;
    const toS = land ? cardScrollTarget(land) : null;
    const dur = Math.min(700, 320 + vis * 0.2);
    // ease-out: it starts moving at once and settles gently (ease-in-out felt like a pause first)
    await tween(dur, (t) => {
      const e = 1 - Math.pow(1 - t, 3), hh = vis * (1 - e);
      d.style.height = hh + 'px';
      setCancel(d, footprint(hh, mt) - full * (1 - e));   // the footprint shrinks along the curve exactly
      if (toS != null) jump(fromS + (Math.min(toS, maxScroll()) - fromS) * e);
    }, (t) => t);
    clearCancel(d);
    d.remove();
  }

  // Layout bookkeeping for animated drawers.
  // In a CSS grid a drawer always adds one row gap, and its negative top margin stops counting once it is
  // shorter than that margin — neither can be cancelled from inside the drawer. So the cards in the row just
  // below it get a temporary negative top margin ("cancel") that makes the drawer's real footprint follow a
  // smooth curve exactly. With no row below, the grid's bottom margin takes the cancel instead.
  const gridGap = () => parseFloat(getComputedStyle(grid).rowGap) || 0;
  const rowBelow = (d) => {
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1, out = [];
    for (let n = d.nextElementSibling; n && out.length < cols; n = n.nextElementSibling) {
      if (!n.classList.contains('card')) break;
      if (!n.hidden) out.push(n);
    }
    return out;
  };
  // footprint of a drawer of height h with top margin mt, as the grid actually lays it out
  const footprint = (h, mt) => gridGap() + Math.max(0, h + mt);
  const setCancel = (d, px) => {
    const below = d._below || (d._below = rowBelow(d));
    if (below.length) below.forEach((c) => { c.style.marginTop = px ? (-px) + 'px' : ''; });
    else grid.style.marginBottom = px ? (-px) + 'px' : '';
  };
  const clearCancel = (d) => { setCancel(d, 0); d._below = null; };

  function makeDrawer() {
    const d = document.createElement('div');
    d.className = 'drawer';
    d.style.height = '0px';
    d.innerHTML = `<div class="drawer-bg" aria-hidden="true"></div><div class="drawer-inner">
      <div class="drawer-bar"><button class="x" aria-label="${KN.close}">×</button></div>
      <div class="drawer-body"></div></div>`;
    return d;
  }

  // Switching to a project in another row — same unfold as a normal open, made smooth:
  // 1) the new project is selected straight away (no highlight flicker);
  // 2) the old drawer fades out in place (like closing);
  // 3) once it's invisible it is trimmed to the part on screen (screen unchanged), then ONE timeline
  //    closes that gap, unfolds the new drawer under its thumbnail and glides that thumbnail to the top.
  //    Scroll is recalculated every frame from the new thumbnail's position, so nothing jumps.
  async function switchRows(card, data, push) {
    const old = drawer;
    old.style.height = old.offsetHeight + 'px';
    select(card);
    old.classList.add('is-closing');                 // fade out (CSS .24s)
    if (push) history.pushState({ slug: card.dataset.slug }, '', card.getAttribute('href'));
    document.title = data.title;
    if (langLink && data.langHref) langLink.href = data.langHref;
    await wait(250);

    // trim the (now invisible) old drawer to what's on screen. The visible content stays put: the scroll is
    // corrected by how far a reference element below the drawer really moved (measured, not assumed).
    const vh = window.innerHeight, r = old.getBoundingClientRect(), s0 = window.scrollY, top0 = absTop(old);
    const ref = old.nextElementSibling || grid, before = absTop(ref) + (ref === grid ? grid.offsetHeight : 0);
    const moved = () => absTop(ref) + (ref === grid ? grid.offsetHeight : 0) - before;
    if (r.bottom <= 0) { old.style.height = '0px'; jump(s0 + moved()); }
    else if (r.top >= vh) { old.style.height = '0px'; jump(s0); }
    else if (r.top < 0 && r.bottom > vh) { old.style.height = vh + 'px'; jump(top0); }
    else if (r.top < 0) { old.style.height = r.bottom + 'px'; jump(s0 + moved()); }
    else if (r.bottom > vh) { old.style.height = (vh - r.top) + 'px'; jump(s0); }
    const oldH = old.offsetHeight, oldMt = parseFloat(getComputedStyle(old).marginTop) || 0;
    const oldFull = footprint(oldH, oldMt);

    // the new drawer, under the new card's row, starting with zero footprint
    const d = makeDrawer();
    rowEnd(card).after(d);
    d.classList.add('is-fading');
    drawer = d; activeCard = card;
    setBackdrop(d, card);
    placeNotch(d, card);
    d.querySelector('.drawer-body').appendChild(data.node.cloneNode(true));
    const toH = Math.min(d.querySelector('.drawer-inner').scrollHeight, vh);
    const newMt = parseFloat(getComputedStyle(d).marginTop) || 0, newFull = gridGap() + newMt + toH;
    const y0 = card.getBoundingClientRect().top, y1 = HEADER;
    const apply = (c, g) => {
      const ho = oldH * (1 - c); old.style.height = ho + 'px';
      setCancel(old, footprint(ho, oldMt) - oldFull * (1 - c));        // old footprint → 0 smoothly
      const hn = toH * g; d.style.height = hn + 'px';
      setCancel(d, footprint(hn, newMt) - newFull * g);               // new footprint 0 → full smoothly
      jump(window.scrollY + card.getBoundingClientRect().top - (y0 + (y1 - y0) * easeInOut(c === 1 && g === 1 ? 1 : curT)));
    };
    let curT = 0;
    apply(0, 0);                                                      // same frame as insertion: nothing moves

    const dur = Math.min(950, 520 + Math.abs(y1 - y0) * 0.14 + oldH * 0.05);
    requestAnimationFrame(() => d.classList.remove('is-fading'));
    await tween(dur, (t) => {
      curT = t;
      apply(easeInOut(Math.min(1, t * 1.15)), easeInOut(Math.max(0, (t - 0.12) / 0.88)));
    }, (t) => t);
    // finish: remove the old drawer and both compensations in one go (net layout change: zero)
    clearCancel(old); old.remove(); clearCancel(d);
    jump(window.scrollY + card.getBoundingClientRect().top - y1);
    if (drawer === d) { d.style.height = 'auto'; d.classList.add('is-ready'); placeNotch(d, card); }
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
    if (fromH === 0) {                                     // brand-new drawer: start with zero footprint
      const mt = parseFloat(getComputedStyle(d).marginTop) || 0;
      d._grow = { mt, full: gridGap() + mt + toH };
      setCancel(d, footprint(0, mt));
    }
    requestAnimationFrame(() => d.classList.remove('is-fading'));
    await glide(d, fromH, toH, cardScrollTarget(card), 460, easeInOut);
    if (d._grow) { clearCancel(d); d._grow = null; }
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

  // a click on the dark background around an open project closes it (Dec 2, Khánh). Links, buttons, cards,
  // the project itself and the lightbox keep their own behaviour. Listens on the page's blocks, not on
  // `document`: iPhones don't send clicks on plain areas that far up.
  document.querySelectorAll('.site-header, main, .site-footer').forEach((el) => el.addEventListener('click', (e) => {
    if (!drawer || e.defaultPrevented || e.target.closest('a, button, input, label, summary, .lang-menu, .card, .drawer')) return;
    if (!window.getSelection().isCollapsed) return;          // selecting text is not a click away
    run(() => closeDrawer(true));
  }));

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
    // arriving from outside (a shared link, a search result): start at the project itself (the drawer, just
    // under the header), not at its thumbnail. Opening a project from within the site still glides the thumbnail up.
    const drawerTarget = () => Math.max(0, drawer.getBoundingClientRect().top + window.scrollY - HEADER);
    jump(drawerTarget());
    window.addEventListener('load', () => { if (!drawer) return; fix(); jump(drawerTarget()); });
  }

  // prefetch on hover / touch so the drawer opens instantly
  const prefetch = (e) => { const c = e.target.closest?.('.card'); if (c) fetchProject(c.getAttribute('href')).catch(() => {}); };
  grid.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') prefetch(e); });   // touch is covered by touchstart
  grid.addEventListener('touchstart', prefetch, { passive: true });
  // phones have no hover and touchstart comes only ~100ms before the tap opens the drawer, so after the page has
  // loaded, fetch the (small) drawer of every card that comes near the screen
  if (matchMedia('(hover: none), (pointer: coarse)').matches && 'IntersectionObserver' in window) {
    const near = () => {
      const io = new IntersectionObserver((es) => es.forEach((en) => {
        if (!en.isIntersecting) return;
        io.unobserve(en.target); fetchProject(en.target.getAttribute('href')).catch(() => {});
      }), { rootMargin: '100% 0px' });
      grid.querySelectorAll('.card').forEach((c) => io.observe(c));
    };
    if (document.readyState === 'complete') near(); else window.addEventListener('load', near, { once: true });
  }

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

// ---------- About: clients line. With a mouse, one name is always lit: the one at the pointer ----------
(() => {
  const line = document.querySelector('.marquee');
  if (!line) return;
  const names = [...line.querySelectorAll('li > :first-child')];
  let x = 0, y = 0, on = null, raf = 0;
  // checked every frame because the names move under a resting pointer; the nearest name wins, so each one's area
  // reaches the middle of the gap on both sides and there is never a spot with nothing selected
  const pick = () => {
    let best = null, least = Infinity;
    for (const el of names) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const d = Math.max(r.left - x, 0, x - r.right) + 1e4 * Math.max(r.top - y, 0, y - r.bottom); // row first (wrapped list)
      if (d < least) { least = d; best = el; }
    }
    if (best !== on) {
      on?.classList.remove('is-on'); best?.classList.add('is-on'); on = best;
      (line.closest('.clients') || line).style.cursor = on?.tagName === 'A' ? 'pointer' : '';
    }
    raf = requestAnimationFrame(pick);
  };
  const stop = () => {
    cancelAnimationFrame(raf); raf = 0;
    on?.classList.remove('is-on'); on = null;
    line.classList.remove('is-pointing'); (line.closest('.clients') || line).style.cursor = '';
  };
  const track = (e) => {
    if (e.pointerType !== 'mouse') return stop();
    x = e.clientX; y = e.clientY;
    line.classList.add('is-pointing');
    if (!raf) pick();
  };
  // the whole Clients block (its label as well as the line) is the hover area (Dec 2, Khánh: the line alone was too short)
  const zone = line.closest('.clients') || line;
  zone.addEventListener('pointerenter', track);
  zone.addEventListener('pointermove', track);
  zone.addEventListener('pointerdown', track);
  zone.addEventListener('pointerleave', stop);
  // a click between two names (or on the label) opens the lit one
  zone.addEventListener('click', (e) => {
    if (e.target.closest('a') || on?.tagName !== 'A') return;
    if (e.metaKey || e.ctrlKey || e.shiftKey) window.open(on.href, '_blank', 'noopener'); else on.click();
  });
})();
