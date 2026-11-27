(() => {
  // Header goes solid after scrolling past the hero
  const header = document.querySelector('.site-header');
  const hero = document.querySelector('.hero');
  const onScroll = () => {
    const limit = hero ? hero.offsetHeight - 80 : 20;
    header.classList.toggle('is-solid', window.scrollY > limit);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Hero still slideshow (used until a reel is set)
  const slides = [...document.querySelectorAll('.hero-slide')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (slides.length > 1 && !reduce) {
    let i = 0;
    setInterval(() => {
      slides[i].classList.remove('is-on');
      i = (i + 1) % slides.length;
      slides[i].classList.add('is-on');
    }, 6000);
  }

  // Category filters
  const buttons = document.querySelectorAll('.filters button');
  buttons.forEach((b) => b.addEventListener('click', () => {
    buttons.forEach((x) => x.classList.toggle('is-on', x === b));
    const f = b.dataset.filter;
    document.querySelectorAll('.card').forEach((c) => { c.hidden = f !== 'all' && c.dataset.group !== f; });
  }));

  // Click-to-load video (keeps pages fast; no player loads until asked)
  document.querySelectorAll('.player[data-embed]').forEach((p) => {
    p.querySelector('.play').addEventListener('click', () => {
      const f = document.createElement('iframe');
      f.src = p.dataset.embed;
      f.allow = 'autoplay; fullscreen; picture-in-picture';
      f.allowFullscreen = true;
      f.title = document.title;
      p.innerHTML = '';
      p.appendChild(f);
    });
  });

  // Lightbox for stills
  const lb = document.querySelector('.lightbox');
  if (lb) {
    const lbImg = lb.querySelector('img');
    const items = [...document.querySelectorAll('.still')];
    let cur = 0;
    const show = (n) => { cur = (n + items.length) % items.length; lbImg.src = items[cur].dataset.full; lbImg.alt = items[cur].querySelector('img')?.alt || ''; };
    items.forEach((s, n) => s.addEventListener('click', () => { show(n); lb.hidden = false; document.body.style.overflow = 'hidden'; }));
    const close = () => { lb.hidden = true; lbImg.src = ''; document.body.style.overflow = ''; };
    lb.addEventListener('click', (e) => { if (e.target !== lbImg) close(); else show(cur + 1); });
    document.addEventListener('keydown', (e) => {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') show(cur + 1);
      if (e.key === 'ArrowLeft') show(cur - 1);
    });
  }
})();
