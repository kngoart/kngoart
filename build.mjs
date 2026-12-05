// Zero-dependency static site builder for kngoart.com
// Usage: node build.mjs   → outputs ./dist
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, 'dist');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const S = read('content/settings.json');
// cache-busting: each build stamps asset links with a hash of their content, so browsers fetch the new version straight away
import crypto from 'node:crypto';
const ver = (f) => crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, 'static/assets', f))).digest('hex').slice(0, 8);
const V = { css: ver('style.css'), js: ver('site.js') };
const A = read('content/about.json');
const projects = fs.readdirSync(path.join(ROOT, 'content/projects'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => read('content/projects/' + f))
  .filter((p) => !p.hidden && (p.featured !== false || p.in_category !== false))   // both tab switches off = hidden
  .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

// Inter: self-hosted once the "Make image sizes" Action has put the files in static/fonts/, otherwise from Google Fonts
const FONT_FILES = [
  ['latin', 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'],
  ['latin-ext', 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'],
  ['vietnamese', 'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB'],
];
const fontPath = (n) => path.join(ROOT, 'static/fonts', `inter-${n}.woff2`);
const SELF_FONTS = FONT_FILES.every(([n]) => fs.existsSync(fontPath(n)) && fs.statSync(fontPath(n)).size > 1000);
const fontVer = (n) => crypto.createHash('md5').update(fs.readFileSync(fontPath(n))).digest('hex').slice(0, 8);
const FONTS_HEAD = SELF_FONTS
  ? `<link rel="preload" href="/fonts/inter-latin.woff2?v=${fontVer('latin')}" as="font" type="font/woff2" crossorigin>
<style>${FONT_FILES.map(([n, r]) => `@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;font-display:swap;src:url(/fonts/inter-${n}.woff2?v=${fontVer(n)}) format('woff2');unicode-range:${r}}`).join('')}</style>`
  : `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@200;300;400;500;600;700&display=swap" rel="stylesheet">`;
// only connect to Squarespace early while some image still lives there
const USES_SQS = /squarespace-cdn\.com/.test(['content/settings.json', 'content/about.json', ...fs.readdirSync(path.join(ROOT, 'content/projects')).map((f) => 'content/projects/' + f)].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join(''));

const SITE = S.site_url.replace(/\/$/, '');
const YEAR = new Date().getFullYear();

// ---------- helpers ----------
const esc = (s = '') => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rich = (s = '') => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const paras = (s = '') => String(s).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  .map((p) => `<p>${rich(p)}</p>`).join('\n');
// "Khánh Ngô" → <b>Khánh</b> <span>Ngô</span> for weight contrast
// header logo (from images/Kngoart_Logo.pdf), drawn in the text colour; shown at the top of pages with the slideshow
const LOGO = '<svg class="wm-logo" viewBox="0 0 480 480" aria-hidden="true" focusable="false"><path d="M7.68 7.68V472.32M92.41 7.68V472.32M387.59 7.68V472.32M472.32 7.68V472.32M92.41 472.32L387.59 7.68M387.59 472.32L240 240" fill="none" stroke="currentColor" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const splitName = (n) => { const [a, ...b] = n.split(' '); return `<b>${esc(a)}</b> <i>${esc(b.join(' '))}</i>`; };

// Read a local image's pixel size from its file header (JPEG/PNG), so each frame keeps its true aspect ratio
const dimCache = new Map();
// Google wants uploadDate as a full date-time with a timezone. /admin takes a plain
// date, so add midnight Vietnam time; anything unreadable is left out.
function isoDateTime(value) {
  const m = String(value || '').trim().match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?)?$/);
  if (!m || Number.isNaN(Date.parse(m[1]))) return '';
  const time = !m[2] ? '00:00:00' : m[2].length === 5 ? `${m[2]}:00` : m[2];
  return `${m[1]}T${time}${m[3] || '+07:00'}`;
}

function dims(u) {
  if (!u || /^https?:/.test(u)) return null;
  if (dimCache.has(u)) return dimCache.get(u);
  const known = DIMS[imgKey(u)];                       // measured by the image-sizes Action (camera rotation applied)
  if (known) { const r = { w: known[0], h: known[1] }; dimCache.set(u, r); return r; }
  let r = null;
  try {
    const b = fs.readFileSync(path.join(ROOT, u.replace(/^\//, '')));
    if (b[0] === 0x89 && b[1] === 0x50) r = { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    else if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
      const k = b.toString('ascii', 12, 16);
      if (k === 'VP8X') r = { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
      else if (k === 'VP8L') { const n = b.readUInt32LE(21); r = { w: 1 + (n & 0x3fff), h: 1 + ((n >> 14) & 0x3fff) }; }
      else if (k === 'VP8 ') r = { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    }
    else if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { r = { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) }; break; }
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch { r = null; }
  dimCache.set(u, r);
  return r;
}
// withVar: also expose the ratio as --ar, so CSS can size the film by its own shape (see .project .player)
const ratioStyle = (u, withVar = false) => { const d = dims(u); return d ? ` style="aspect-ratio: ${d.w} / ${d.h}${withVar ? `; --ar: ${d.w} / ${d.h}` : ''}"` : ''; };

const isSqs = (u) => /squarespace-cdn\.com/.test(u);
// local paths may contain spaces (project folders like "Se The Nao"), so encode them for use in HTML and URLs
const href = (u) => (/^https?:/.test(u) ? u : encodeURI(u));
// Smaller WebP copies made by tools/make-sizes.mjs (GitHub Action "Make image sizes") live in img-sizes/.
// Its manifest holds each original's content hash, used as ?v= so browsers can cache images for a year
// and still fetch a photo again the moment it's replaced.
const SIZES_DIR = path.join(ROOT, 'img-sizes');
const SIZES = fs.existsSync(path.join(SIZES_DIR, 'manifest.json')) ? JSON.parse(fs.readFileSync(path.join(SIZES_DIR, 'manifest.json'), 'utf8')) : {};
const imgKey = (u) => (u && !/^https?:/.test(u) ? u.replace(/^\/?images\//, '') : null);
const DIMS = fs.existsSync(path.join(SIZES_DIR, 'dims.json')) ? JSON.parse(fs.readFileSync(path.join(SIZES_DIR, 'dims.json'), 'utf8')) : {};
const vq = (u) => { const h = SIZES[imgKey(u)]; return h ? `?v=${h.slice(0, 8)}` : ''; };
// WebP copies for a photo: [[url, width], …] smallest first. Each step is min(step, original width) and the steps
// stop at the original's width, so once the Action has run the last copy IS the full-size photo and the original
// (often 5–12 MB) is never sent. Until then (fresh upload) the original stays in as the biggest choice.
const STEPS = [640, 1280, 1920, 2560, 3840];
const stepsFor = (k) => (/\/bts\//i.test(k) ? STEPS.filter((w) => w <= 2560) : STEPS);   // BTS stops at 2560, as in make-sizes.mjs
function copiesFor(u) {
  const k = imgKey(u); const d = dims(u);
  if (!k || !SIZES[k] || !d) return { list: [], full: false };
  const b = k.replace(/\.[^.]+$/, ''), list = [];
  const steps = stepsFor(k);
  for (const w of steps) {
    if (list.length && list[list.length - 1][1] >= d.w) break;
    if (!fs.existsSync(path.join(SIZES_DIR, `${b}-${w}.webp`))) continue;
    list.push([`${encodeURI(`/img-sizes/${b}-${w}.webp`)}${vq(u)}`, Math.min(w, d.w)]);
  }
  return { list, full: list.length > 0 && list[list.length - 1][1] >= Math.min(d.w, steps[steps.length - 1]) };
}
function srcsetFor(u) {
  const { list, full } = copiesFor(u); const d = dims(u);
  if (!list.length) return '';
  return [...list.map(([x, w]) => `${x} ${w}w`), ...(full ? [] : [`${href(u)}${vq(u)} ${d.w}w`])].join(', ');
}
// what goes in src (browsers without srcset, and the first guess): the ~1280 copy, never the original
const srcFor = (u) => { const { list } = copiesFor(u); return list.length ? (list.find(([, w]) => w >= 1280) || list[list.length - 1])[0] : href(u) + vq(u); };
// eager: true = load now, high priority; 'now' = load now at normal priority; 'low' = load now, after everything else
function img(u, { sizes = '100vw', alt = '', cls = '', eager = false, w = 1500 } = {}) {
  if (!u) return '';
  const load = eager === true ? 'fetchpriority="high"' : eager === 'now' ? 'loading="eager"' : eager === 'low' ? 'loading="eager" fetchpriority="low"' : 'loading="lazy"';
  if (isSqs(u)) {
    const base = u.split('?')[0];
    const srcset = [500, 750, 1000, 1500, 2500].map((x) => `${base}?format=${x}w ${x}w`).join(', ');
    return `<img class="${cls}" src="${base}?format=${w}w" srcset="${srcset}" sizes="${sizes}" alt="${esc(alt)}" ${load} decoding="async">`;
  }
  const d = dims(u);
  const ss = srcsetFor(u);
  return `<img class="${cls}" src="${esc(srcFor(u))}"${ss ? ` srcset="${esc(ss)}"` : ''}${d ? ` width="${d.w}" height="${d.h}"` : ''} sizes="${sizes}" alt="${esc(alt)}" ${load} decoding="async">`;
}
// smallest copy (the drawer background is shown blurred at 20%, so a small file is plenty)
const smallUrl = (u) => { const k = imgKey(u); const f = k && k.replace(/\.[^.]+$/, '') + '-640.webp'; return f && SIZES[k] && fs.existsSync(path.join(SIZES_DIR, f)) ? encodeURI('/img-sizes/' + f) + vq(u) : fullUrl(u, 1000); };
// full-size link for the lightbox: local images stay relative so they load from whatever address the site is on
// (lightbox) the biggest WebP copy (full size up to 2560px) instead of the original, which can be 10 MB+
const fullUrl = (u, w = 2500) => { if (isSqs(u)) return `${u.split('?')[0]}?format=${w}w`; const { list, full } = copiesFor(u); return full ? (list.filter(([, x]) => x <= 2560).pop() || list[0])[0] : href(u) + vq(u); };
// lightbox: data-full (≤2560 copy, also used to preload) + data-srcset, so big screens can take the 3840 copy
const fullAttrs = (u) => { const ss = isSqs(u) ? '' : srcsetFor(u); return ` data-full="${esc(fullUrl(u))}"${ss ? ` data-srcset="${esc(ss)}"` : ''}`; };
const imgUrl = (u, w = 1500) => (isSqs(u) ? `${u.split('?')[0]}?format=${w}w` : (u.startsWith('http') ? u : SITE + href(u)));

function videoInfo(url = '') {
  let m;
  if ((m = url.match(/vimeo\.com\/(?:video\/)?(\d+)(?:\/(\w+))?/))) {
    const h = m[2] ? `&h=${m[2]}` : '';
    return { provider: 'vimeo', id: m[1], embed: `https://player.vimeo.com/video/${m[1]}?autoplay=1&title=0&byline=0&portrait=0&dnt=1${h}` };
  }
  if ((m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{6,})/))) {
    return { provider: 'youtube', id: m[1], embed: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&rel=0&modestbranding=1` };
  }
  return null;
}

// Credits: one per line as "role: names" → role in light text, names in bold
// Vietnamese for the category / role / location words, used in search descriptions (a word not listed stays as written)
const VI_WORDS = {
  'Music Video': 'MV ca nhạc', Commercial: 'Quảng cáo', 'Short Fiction': 'Phim ngắn', 'Feature Fiction': 'Phim điện ảnh', Documentary: 'Phim tài liệu', Series: 'Phim nhiều tập',
  'Dance Performance': 'Vũ đạo', 'Music Show': 'Show âm nhạc', Teaser: 'Teaser', 'Show Teaser': 'Teaser show', Experimental: 'Thể nghiệm',
  Cinematographer: 'Đạo diễn hình ảnh', 'Director of Photography': 'Đạo diễn hình ảnh', 'Co-cinematographer': 'Đồng đạo diễn hình ảnh', Colorist: 'Chỉnh màu', Editor: 'Dựng phim',
  Vietnam: 'Việt Nam', Taiwan: 'Đài Loan', Finland: 'Phần Lan',
};
// Category / role / location (“Taiwan, Vietnam”), translated part by part on /vi/
const inLang = (x, lang) => (lang === 'vi' ? String(x || '').split(/,\s*/).map((w) => VI_WORDS[w] || w).join(', ') : String(x || ''));

function creditsHtml(text = '') {
  return String(text).split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(':');
    if (i < 0) return `<span class="credit"><b>${esc(l)}</b></span>`;
    return `<span class="credit"><span class="role">${esc(l.slice(0, i).trim())}</span> <b>${esc(l.slice(i + 1).trim())}</b></span>`;
  }).join(' ');
}

// Which homepage tabs a project shows under. Missing fields count as on (older entries).
// Projects with both off never get this far: they're dropped above, like `hidden`.
const isFeatured = (p) => p.featured !== false;
const inCategory = (p) => p.in_category !== false;
const showsIn = (p, f) => (f === 'featured' ? isFeatured(p) : inCategory(p) && group(p.category) === f);
// Two orders: the Featured tab has its own (`featured_order`, set in /admin → Reorder projects → Featured); the category tabs
// (Films / Performance / Commercial) use `order` – each project is in one category tab, so one number orders them all.
// Featured projects without a featured_order follow the ones that have one, in `order`.
const FEAT_RANK = new Map([...projects].filter(isFeatured)
  .sort((a, b) => (a.featured_order ?? 1e6) - (b.featured_order ?? 1e6) || (a.order ?? 999) - (b.order ?? 999))
  .map((p, i) => [p, i + 1]));
const orderFor = (f) => (f === 'featured'
  ? [...projects].sort((a, b) => (FEAT_RANK.get(a) ?? 1e6) - (FEAT_RANK.get(b) ?? 1e6))
  : projects);

// Category → filter group
function group(cat = '') {
  const c = cat.toLowerCase();
  if (c.includes('commercial')) return 'commercial';
  if (c.includes('music') || c.includes('dance') || c === 'show teaser') return 'music-video';
  return 'film';   // narrative fiction + documentary
}

// ---------- i18n ----------
const T = {
  en: {
    work: 'Work', about: 'About', featured: 'Featured', commercial: 'Commercial', 'music-video': 'Performances',
    film: 'Films', stills: 'Stills', bts: 'Behind the scenes',
    credits: 'Credits', prev_photo: 'Previous photo', next_photo: 'Next photo', next: 'Next project', back: 'All work', play: 'Play film', video_n: 'Video', videos: 'Videos', contact: 'Contact',
    selected: 'Selected work', from_set: 'From set', show_all: (n) => `Show all ${n} photos`, show_less: 'Show fewer', see_less: 'See less', clients: 'Brands & collaborators', email: 'Email',
    nofilm: 'Film available on request.', skip: 'Skip to content', lang_label: 'Tiếng Việt', notfound: 'Page not found.', copy: 'Copy link', copied: 'Link copied', close: 'Close', open_page: 'Open page',
  },
  vi: {
    work: 'Dự án', about: 'Giới thiệu', featured: 'Nổi bật', commercial: 'Quảng cáo', 'music-video': 'Trình diễn',
    film: 'Phim', stills: 'Khung hình', bts: 'Hậu trường',
    credits: 'Ê-kíp', prev_photo: 'Ảnh trước', next_photo: 'Ảnh sau', next: 'Dự án tiếp theo', back: 'Tất cả dự án', play: 'Xem phim', video_n: 'Video', videos: 'Các video', contact: 'Liên hệ',
    selected: 'Dự án tiêu biểu', from_set: 'Trên phim trường', show_all: (n) => `Xem tất cả ${n} ảnh`, show_less: 'Thu gọn', see_less: 'Thu gọn', clients: 'Thương hiệu & cộng sự', email: 'Email',
    nofilm: 'Phim có thể gửi khi được yêu cầu.', skip: 'Đến nội dung', lang_label: 'English', notfound: 'Không tìm thấy trang.', copy: 'Sao chép link', copied: 'Đã sao chép', close: 'Đóng', open_page: 'Mở trang riêng',
  },
};
const pre = (lang) => (lang === 'vi' ? '/vi' : '');
const L = (o, key, lang) => (lang === 'vi' && o[key + '_vi']) ? o[key + '_vi'] : (o[key + '_en'] ?? o[key]);

// ---------- layout ----------
// Footer icons on phones: Material Design Icons (mail, phone) and Simple Icons (social)
const ICONS = {
  email: 'M22 6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2zm-2 0-8 5-8-5zm0 12H4V8l8 5 8-5z',
  phone: 'M20 15.5c-1.2 0-2.5-.2-3.6-.6h-.3c-.3 0-.5.1-.7.3l-2.2 2.2c-2.8-1.5-5.2-3.8-6.6-6.6l2.2-2.2c.3-.3.4-.7.2-1-.3-1.1-.5-2.4-.5-3.6 0-.5-.5-1-1-1H4c-.5 0-1 .5-1 1 0 9.4 7.6 17 17 17 .5 0 1-.5 1-1v-3.5c0-.5-.5-1-1-1M5 5h1.5c.1.9.3 1.8.5 2.6L5.8 8.8C5.4 7.6 5.1 6.3 5 5m14 14c-1.3-.1-2.6-.4-3.8-.8l1.2-1.2c.8.2 1.7.4 2.6.4z',
  instagram: 'M7.03.084c-1.277.06-2.149.264-2.91.563a5.9 5.9 0 0 0-2.124 1.388 5.9 5.9 0 0 0-1.38 2.127C.321 4.926.12 5.8.064 7.076s-.069 1.688-.063 4.947.021 3.667.083 4.947c.061 1.277.264 2.149.563 2.911.308.789.72 1.457 1.388 2.123a5.9 5.9 0 0 0 2.129 1.38c.763.295 1.636.496 2.913.552 1.278.056 1.689.069 4.947.063s3.668-.021 4.947-.082c1.28-.06 2.147-.265 2.91-.563a5.9 5.9 0 0 0 2.123-1.388 5.9 5.9 0 0 0 1.38-2.129c.295-.763.496-1.636.551-2.912.056-1.28.07-1.69.063-4.948-.006-3.258-.02-3.667-.081-4.947-.06-1.28-.264-2.148-.564-2.911a5.9 5.9 0 0 0-1.387-2.123 5.86 5.86 0 0 0-2.128-1.38C19.074.322 18.202.12 16.924.066 15.647.009 15.236-.006 11.977 0S8.31.021 7.03.084m.14 21.693c-1.17-.05-1.805-.245-2.228-.408a3.7 3.7 0 0 1-1.382-.895 3.7 3.7 0 0 1-.9-1.378c-.165-.423-.363-1.058-.417-2.228-.06-1.264-.072-1.644-.08-4.848-.006-3.204.006-3.583.061-4.848.05-1.169.246-1.805.408-2.228.216-.561.477-.96.895-1.382a3.7 3.7 0 0 1 1.379-.9c.423-.165 1.057-.361 2.227-.417 1.265-.06 1.644-.072 4.848-.08 3.203-.006 3.583.006 4.85.062 1.168.05 1.804.244 2.227.408.56.216.96.475 1.382.895s.681.817.9 1.378c.165.422.362 1.056.417 2.227.06 1.265.074 1.645.08 4.848.005 3.203-.006 3.583-.061 4.848-.051 1.17-.245 1.805-.408 2.23-.216.56-.477.96-.896 1.38a3.7 3.7 0 0 1-1.378.9c-.422.165-1.058.362-2.226.418-1.266.06-1.645.072-4.85.079s-3.582-.006-4.848-.06m9.783-16.192a1.44 1.44 0 1 0 1.437-1.442 1.44 1.44 0 0 0-1.437 1.442M5.839 12.012a6.161 6.161 0 1 0 12.323-.024 6.162 6.162 0 0 0-12.323.024M8 12.008A4 4 0 1 1 12.008 16 4 4 0 0 1 8 12.008',
  youtube: 'M23.498 6.186a3.02 3.02 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.02 3.02 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.02 3.02 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.02 3.02 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814M9.545 15.568V8.432L15.818 12z',
  vimeo: 'M23.977 6.417c-.105 2.338-1.74 5.543-4.894 9.609-3.268 4.247-6.026 6.37-8.29 6.37-1.41 0-2.578-1.294-3.553-3.881L5.322 11.4Q4.244 7.524 3.01 7.523q-.27 0-1.881 1.132l-1.13-1.457A315 315 0 0 0 3.502 4.07C5.08 2.702 6.266 1.985 7.055 1.91q2.8-.27 3.447 3.839.698 4.43.97 5.507.81 3.675 1.777 3.674.752 0 2.265-2.385 1.505-2.383 1.612-3.628c.144-1.371-.395-2.061-1.614-2.061-.574 0-1.167.12-1.777.39C14.92 3.38 17.169 1.49 20.497 1.61c2.473.06 3.628 1.664 3.493 4.797z',
  imdb: 'M22.378 0H1.622a1.72 1.72 0 0 0-1.62 1.595L0 22.378c.058.876.712 1.543 1.556 1.62l.045.002h20.797l.043-.002A1.723 1.723 0 0 0 24 22.29V1.71A1.72 1.72 0 0 0 22.415.002zm0 .496a1.214 1.214 0 0 1 1.125 1.214v20.58c0 .637-.487 1.16-1.104 1.214H1.602a1.214 1.214 0 0 1-1.106-1.126V1.628c.041-.61.522-1.092 1.126-1.132zM4.795 8.26v7.364H2.89V8.26zm6.537 0v7.364H9.671v-4.97L9 15.624H7.813l-.699-4.862-.006 4.862H5.44V8.26h2.468c.075.448.149.97.23 1.574l.272 1.871.44-3.445zm2.977 1.33q.112.06.142.203c.028.095.035.311.035.644v2.855c0 .488-.035.786-.096.895q-.092.171-.502.17V9.52c.204 0 .346.02.421.068m-.02 6.034c.454 0 .8-.027 1.024-.074q.345-.072.57-.265a.96.96 0 0 0 .324-.522c.061-.224.102-.665.102-1.322v-2.584q-.002-1.047-.074-1.403a1.3 1.3 0 0 0-.313-.644c-.169-.197-.42-.333-.745-.421-.32-.081-.854-.129-1.77-.129h-1.424v7.364zm5.14-1.783q-.001.529-.055.671c-.033.095-.19.142-.305.142-.108 0-.19-.047-.224-.135q-.06-.134-.06-.623v-1.947q.002-.501.054-.624.052-.121.217-.122c.115 0 .27.041.311.142q.061.145.061.604zm-2.475-5.58v7.363h1.715l.115-.468q.233.285.516.428c.182.088.46.135.678.135.304 0 .563-.075.78-.237a1.05 1.05 0 0 0 .42-.563c.054-.217.088-.543.088-.984v-2.067a7 7 0 0 0-.034-.868 1 1 0 0 0-.17-.42 1 1 0 0 0-.427-.333 1.929 1.929 0 0 0-1.342.013 1.6 1.6 0 0 0-.509.4v-2.4z',
};
const footIcon = (key, label, url, ext = true) => url
  ? `<a href="${esc(url)}" aria-label="${label}"${ext ? ' rel="me noopener" target="_blank"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[key]}"/></svg></a>`
  : '';

function layout({ lang, pathEn, pathVi, title, description, ogImage, body, jsonld = [], bodyClass = '' }) {
  const t = T[lang];
  const canonical = SITE + (lang === 'vi' ? pathVi : pathEn);
  const other = lang === 'vi' ? pathEn : pathVi;
  const ld = jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="en" href="${SITE}${pathEn}">
<link rel="alternate" hreflang="vi" href="${SITE}${pathVi}">
<link rel="alternate" hreflang="x-default" href="${SITE}${pathEn}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(S.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="${lang === 'vi' ? 'vi_VN' : 'en_US'}">
${ogImage ? `<meta property="og:image" content="${esc(imgUrl(ogImage, 1500))}">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="theme-color" content="#0c0c0b">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
${FONTS_HEAD}
${USES_SQS ? '<link rel="preconnect" href="https://images.squarespace-cdn.com">' : ''}
<link rel="stylesheet" href="/assets/style.css?v=${V.css}">
${ld}
<script>if(!('CSSViewTransitionRule' in window)){var h=document.documentElement.classList;h.add('no-vt');if(document.referrer.indexOf(location.origin+'/')===0)h.add('vt-in');if(location.hash)h.add('vt-flat')}</script>
<script type="speculationrules">{"prerender":[{"where":{"selector_matches":".site-header a"},"eagerness":"moderate"}]}</script>
</head>
<body class="${bodyClass}">
<a class="skip" href="#main">${t.skip}</a>
<header class="site-header${body.includes('class="hero"') ? ' has-hero' : ''}">
  <a class="wordmark" href="${pre(lang)}/">${LOGO}<span class="wm-name">${splitName(S.name)}</span></a>
  <nav aria-label="Main">
    <a href="${pre(lang)}/#work"${/\bhome\b/.test(bodyClass) ? ' aria-current="page"' : ''}>${t.work}</a>
    <a href="${pre(lang)}/about/"${bodyClass.includes('page-about') ? ' aria-current="page"' : ''}>${t.about}</a>
    <details class="lang-menu">
      <summary aria-label="${lang === 'vi' ? 'Ngôn ngữ: Tiếng Việt' : 'Language: English'}">${lang === 'vi' ? 'VI' : 'EN'}</summary>
      <div class="lang-list">
        ${lang === 'vi' ? '' : '<span aria-current="true">English</span>'}
        <a class="lang" href="${other}" hreflang="${lang === 'vi' ? 'en' : 'vi'}" lang="${lang === 'vi' ? 'en' : 'vi'}">${lang === 'vi' ? 'English' : 'Tiếng Việt'}</a>
        ${lang === 'vi' ? '<span aria-current="true">Tiếng Việt</span>' : ''}
      </div>
    </details>
  </nav>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="foot-contact"><a href="mailto:${esc(S.email)}">${esc(S.email)}</a> · <a href="tel:${esc(S.phone.replace(/\s/g, ''))}">${esc(S.phone)}</a></div>
  <div class="social">
    ${S.instagram ? `<a href="${esc(S.instagram)}" rel="me noopener" target="_blank">Instagram</a>` : ''}
    ${S.vimeo ? `<a href="${esc(S.vimeo)}" rel="me noopener" target="_blank">Vimeo</a>` : ''}
    ${S.youtube ? `<a href="${esc(S.youtube)}" rel="me noopener" target="_blank">YouTube</a>` : ''}
    ${S.imdb ? `<a href="${esc(S.imdb)}" rel="me noopener" target="_blank">IMDb</a>` : ''}
  </div>
  <div class="muted">© ${YEAR} ${esc(S.name)}</div>
  <div class="foot-icons">${footIcon('email', 'Email', 'mailto:' + S.email, false)}${footIcon('phone', lang === 'vi' ? 'Điện thoại' : 'Phone', 'tel:' + S.phone.replace(/\s/g, ''), false)}${footIcon('instagram', 'Instagram', S.instagram)}${footIcon('vimeo', 'Vimeo', S.vimeo)}${footIcon('youtube', 'YouTube', S.youtube)}${footIcon('imdb', 'IMDb', S.imdb)}</div>
</footer>
<div class="lightbox" hidden><button class="lb-close" aria-label="${t.close}">×</button><button class="lb-nav lb-prev" aria-label="${t.prev_photo}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8"/></svg></button><img alt=""><button class="lb-nav lb-next" aria-label="${t.next_photo}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4l8 8-8 8"/></svg></button><p class="lb-cap" aria-live="polite"></p><div class="lb-strip" role="group" aria-label="${t.stills}"></div></div>
<script>window.KN = ${JSON.stringify({ copy: t.copy, copied: t.copied, close: t.close, lang, home: pre(lang) + '/', homeTitle: L(S, 'seo_title', lang), homeLang: lang === 'vi' ? '/' : '/vi/' })};</script>
<script src="/assets/site.js?v=${V.js}" defer></script>
</body>
</html>`;
}

const personLD = {
  '@context': 'https://schema.org', '@type': 'Person', name: S.name_ascii, alternateName: S.name,
  jobTitle: 'Cinematographer / Director of Photography', url: SITE + '/', email: 'mailto:' + S.email,
  telephone: S.phone, image: imgUrl(A.portrait, 1000),
  address: { '@type': 'PostalAddress', addressLocality: 'Ho Chi Minh City', addressCountry: 'VN' },
  knowsLanguage: ['vi', 'en'],
  sameAs: [S.instagram, S.youtube, S.vimeo, S.imdb].filter(Boolean),
};

// ---------- pages ----------
// Homepage montage (Dec 1, 2026, Khánh): instead of a slideshow, three rows of stills from every project drift
// sideways without end (rows alternate direction). Projects are interleaved so neighbours come from different films;
// each project gives its first N stills (Site settings → "Stills per project in the montage", default 6).
const MONTAGE_ROWS = 3;
function montage(lang = 'en') {
  const per = Math.max(1, Number(S.hero_per_project) || 6);
  const lists = projects.map((p) => (p.stills || []).filter((u) => u && fs.existsSync(path.join(ROOT, u.replace(/^\//, '')))).slice(0, per).map((u) => ({ u, p })));
  const items = [];
  for (let k = 0; lists.some((l) => l[k]); k++) lists.forEach((l) => { if (l[k]) items.push(l[k]); });
  if (!items.length) return '';
  const rows = Array.from({ length: MONTAGE_ROWS }, () => []);
  items.forEach((it, i) => rows[i % MONTAGE_ROWS].push(it));
  // each still links to its project (site.js opens it in the drawer below when it can) and names it on hover
  const tile = ({ u, p }, eager) => { const d = dims(u); const r = d ? d.w / d.h : 16 / 9;
    return `<a class="m-tile" href="${pre(lang)}/work/${p.slug}/" data-slug="${p.slug}" tabindex="-1" draggable="false" style="--r: ${r.toFixed(4)}">${img(u, { alt: '', sizes: `(max-width: 760px) calc(18vh * ${r.toFixed(3)}), (pointer: coarse) calc(24vh * ${r.toFixed(3)}), calc(29vh * ${r.toFixed(3)})`, eager: eager ? 'now' : false, w: 960 }).replace('<img ', '<img draggable="false" ')}<span class="m-cap">${esc(p.title)}</span></a>`; };
  // each row holds its stills twice, so the loop has no seam; only the first copy is eager / read out
  // only the first two stills of each row load with the page; the rest carry data-src and are fetched by site.js
  // just before they drift into view (so the first view costs a handful of stills, not the whole montage)
  const later = (h) => h.replace(' src=', ' data-src=').replace(' srcset=', ' data-srcset=');
  return `<div class="montage" aria-hidden="true">${rows.map((row, ri) => `<div class="m-row${ri % 2 ? ' is-rev' : ''}"><div class="m-track">${row.map((it, i) => (i < 2 ? tile(it, true) : later(tile(it, false)))).join('')}${row.map((it) => later(tile(it, false))).join('')}</div></div>`).join('')}</div>`;
}
function hero(lang, asHome = true) {
  const t = T[lang];
  const reel = videoInfo(S.hero_reel || '');
  let media = '';
  if (S.hero_reel && /\.(mp4|webm)(\?|$)/.test(S.hero_reel)) {
    media = `<video class="hero-video" src="${esc(S.hero_reel)}" autoplay muted loop playsinline poster="${esc(imgUrl(S.hero_stills?.[0] || ''))}"></video>`;
  } else if (reel && reel.provider === 'vimeo') {
    media = `<iframe class="hero-video" src="https://player.vimeo.com/video/${reel.id}?background=1&dnt=1" title="Showreel" allow="autoplay; fullscreen" tabindex="-1"></iframe>`;
  } else {
    // only the first slide loads with the page; the others wait (data-src) until it has loaded, see site.js
    media = montage(lang);
  }
  return `<section class="hero" aria-label="Showreel">
  <div class="hero-media">${media}</div>
  <div class="hero-text">
    <${asHome ? 'h1' : 'p'} class="hero-title"><span class="name">${splitName(S.name)}</span><span class="role">${esc(L(S, 'role', lang))}</span></${asHome ? 'h1' : 'p'}>
    <p class="hero-base">${String(L(S, 'base', lang)).split('·').map((s) => `<span>${esc(s.trim())}</span>`).join('<i>·</i>')}</p>
  </div>
  <a class="hero-cue" href="#work" aria-label="${t.work}"><span></span></a>
</section>`;
}

function grid(lang, open = null) {
  const t = T[lang];
  const groups = ['film', 'music-video', 'commercial'].filter((g) => projects.some((p) => showsIn(p, g)));
  // opens on Featured; a shared link to a project that isn't featured opens on its category instead
  const openP = open && projects.find((p) => p.slug === open.slug);
  const start = openP && !isFeatured(openP) ? group(openP.category) : 'featured';
  // Featured sits on the left where the "Selected work" label used to be; the category tabs stay on the right
  const tab = (g) => `<button${g === start ? ' class="is-on"' : ''} data-filter="${g}">${t[g]}</button>`;
  const filters = `<div class="filters filters-lead">${tab('featured')}</div><div class="filters">${groups.map(tab).join('')}</div>`;
  // cards are written in the starting tab's order; site.js re-sorts them by data-fo / data-co when the tab changes
  const cards = orderFor(start).map((p, i) => `<a class="card" href="${pre(lang)}/work/${p.slug}/" data-group="${group(p.category)}"${isFeatured(p) ? ' data-featured' : ''}${inCategory(p) ? ' data-incat' : ''} data-fo="${FEAT_RANK.get(p) ?? 9999}" data-co="${projects.indexOf(p) + 1}" data-slug="${p.slug}"${showsIn(p, start) || p === openP ? '' : ' hidden'}>
    <div class="card-img">${img(p.thumbnail, { sizes: '(min-width: 761px) 50vw, 100vw', alt: p.title, w: 1000, eager: i < 2 })}</div>
    <div class="card-meta"><h2>${esc(p.title)}</h2><span><b>${esc(inLang(p.category, lang))}</b> · ${esc(inLang(p.location, lang))}</span></div>
  </a>${open && open.slug === p.slug ? drawerHTML(lang, open.html, open.thumb) : ''}`).join('\n');
  return `<section id="work" class="work">
  <h2 class="sr-only">${t.selected}</h2>
  <div class="work-head" role="group" aria-label="Filter">${filters}</div>
  <div class="grid${open ? ' has-active' : ''}"${open ? ` data-open="${open.slug}"` : ''}>${cards}</div>
</section>`;
}

// drawer background: the project's thumbnail, blurred and dimmed (a fixed layer seen only through the drawer)
function drawerHTML(lang, inner, thumb) {
  const bg = thumb ? `<div class="bd-layer is-on" style="background-image:url(&quot;${esc(smallUrl(thumb))}&quot;)"></div>` : '';
  return `<div class="drawer is-open" style="height:auto"><div class="drawer-bg" aria-hidden="true">${bg}</div><div class="drawer-inner">
    <div class="drawer-bar"><a class="x" href="${pre(lang)}/#work" aria-label="${T[lang].close}">×</a></div>
    <div class="drawer-body">${inner}</div></div></div>`;
}

function homePage(lang) {
  return layout({
    lang, pathEn: '/', pathVi: '/vi/', title: L(S, 'seo_title', lang), description: L(S, 'seo_description', lang),
    ogImage: S.hero_stills?.[0], bodyClass: 'home', jsonld: [personLD, {
      '@context': 'https://schema.org', '@type': 'WebSite', name: S.name_ascii, url: SITE + '/', inLanguage: ['en', 'vi'],
    }],
    body: hero(lang) + grid(lang),
  });
}

// Opening a project from the grid only needs its <article>: each project also gets a small drawer.txt
// (title + language link + article, a few KB) so phones don't download and parse the whole 200 KB page.
let lastPart = '';
function projectPage(p, idx, lang) {
  const t = T[lang];
  const next = projects[(idx + 1) % projects.length];
  const poster = p.stills?.[0] || p.thumbnail;
  // Videos: one list in /admin (`videos`: link, optional label, optional cover). The site decides the layout:
  // one video → the single player; several → one player per video (only the chosen one shown) and a row of
  // thumbnails under it to switch. Empty cover = the still at the same position (1st video → first still).
  // (Older entries with a single `video` field still work.)
  const vids = (p.videos?.length ? p.videos : [{ url: p.video }])
    .map((x) => ({ ...videoInfo(x?.url || ''), title: x?.title, cover: x?.cover, date: x?.date }))
    .filter((x) => x.embed)
    .map((x, i) => ({ ...x, cover: x.cover || (i === 0 ? poster : p.stills?.[i] || poster), title: x.title || (i === 0 ? inLang(p.category, lang) : `${t.video_n} ${i + 1}`) }));
  const v = vids[0];
  const multi = vids.length > 1;
  const playerHTML = (x, i) => `<div class="player" data-embed="${esc(x.embed)}"${ratioStyle(x.cover, true)}${i ? ' hidden' : ''}>
        ${img(x.cover, { eager: i === 0 ? true : 'low', alt: `${p.title} – ${multi ? x.title : 'film still'}` })}
        <button class="play" aria-label="${t.play}: ${esc(p.title)}${multi ? ' – ' + esc(x.title) : ''}"><span></span><b class="play-label">${t.play}</b></button>
      </div>`;
  // no video: skip the player entirely and open straight on the stills. The collage always shows every still,
  // including the one used as the player's cover frame and the one used as the grid thumbnail.
  const player = !v ? '' : !multi ? playerHTML(v, 0) : `<div class="reel">
      <div class="reel-stage">${vids.map(playerHTML).join('\n')}</div>
      <div class="reel-nav" role="group" aria-label="${t.videos}">
        <span class="reel-count" aria-hidden="true"><b>1</b> / ${vids.length}</span>
        ${vids.map((x, i) => `<button class="reel-item${i ? '' : ' is-on'}" data-i="${i}" aria-pressed="${i ? 'false' : 'true'}">
          <span class="reel-thumb">${img(x.cover, { w: 480, sizes: '200px', alt: '', eager: 'now' })}</span>
          <span class="reel-label"><b>${String(i + 1).padStart(2, '0')}</b>${esc(x.title)}</span>
        </button>`).join('')}
      </div>
    </div>`;
  const stills = (p.stills || []).map((u, i) => `<button class="still"${fullAttrs(u)}${ratioStyle(u)}>${img(u, { sizes: '(min-width: 1280px) 33vw, 50vw', alt: p.title + ' – film still', w: 1000, eager: !v && i < 3 })}</button>`).join('\n');
  const btsNotes = (lang === 'vi' && p.bts_notes_vi) ? p.bts_notes_vi : p.bts_notes;
  const btsImgs = (p.bts_images || []).map((u) => `<button class="still"${fullAttrs(u)}>${img(u, { alt: p.title + ' – behind the scenes', w: 1000, sizes: '(min-width: 1280px) 18vw, (min-width: 761px) 28vw, 50vw' })}</button>`).join('\n');
  const summary = (lang === 'vi' && p.summary_vi) ? p.summary_vi : (p.summary || '');
  // search description: the short description, else a line built from the project's details and first note, in the page's language
  const loc = (x) => inLang(x, lang);
  const desc = summary || `${p.title} – ${loc(p.category)} (${loc(p.location)}). ${loc(p.role)}: ${lang === 'vi' ? S.name : S.name_ascii}. ${(btsNotes || '').split(/\n/)[0].slice(0, 110)}`;
  const body = `<article class="project">
  <header class="project-head">
    <div>
      <h1>${esc(p.title)}</h1>
      <p class="meta"><b>${esc(inLang(p.category, lang))}</b>${p.role ? ` <span>·</span> <i>${esc(loc(p.role))}</i>` : ''} <span>·</span> <em class="where">${esc(inLang(p.location, lang))}${p.year ? ` <span>·</span> ${esc(p.year)}` : ''}</em></p>
    </div>
    <button class="copy-link" data-url="${SITE}${pre(lang)}/work/${p.slug}/">${t.copy}</button>
  </header>
  ${player}
  ${v && summary ? `<div class="prose summary">${paras(summary)}</div>` : ''}
  ${stills ? `<section class="stills${v ? '' : ' is-first'}" aria-label="${t.stills}"><h2 class="label">${t.stills}</h2><div class="stills-grid">${stills}</div></section>` : ''}
  ${!v && summary ? `<div class="prose summary">${paras(summary)}</div>` : ''}
  ${(btsNotes || btsImgs) ? `<section class="bts"><h2 class="label">${t.bts}</h2><div class="bts-cols"><div class="prose">${paras(btsNotes)}</div>${btsImgs ? `<div class="bts-grid">${btsImgs}</div>` : ''}</div></section>` : ''}
  ${p.credits ? `<section class="credits"><h2 class="label">${t.credits}</h2><p>${creditsHtml(p.credits)}</p></section>` : ''}
  <nav class="next" aria-label="${t.next}">
    <a class="back" href="${pre(lang)}/#work">← ${t.back}</a>
    <a class="next-link" href="${pre(lang)}/work/${next.slug}/"><span class="label">${t.next}</span>${esc(next.title)} →</a>
  </nav>
</article>`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'CreativeWork', name: p.title, genre: p.category,
    url: `${SITE}${pre(lang)}/work/${p.slug}/`, image: imgUrl(poster, 1500), contentLocation: p.location,
    contributor: { '@type': 'Person', name: S.name_ascii, roleName: p.role, url: SITE + '/' },
    ...(v ? { video: (() => { const vo = vids.map((x) => ({ '@type': 'VideoObject', name: multi ? `${p.title} – ${x.title}` : p.title, embedUrl: x.embed.split('?')[0], thumbnailUrl: imgUrl(x.cover, 1500), description: desc, ...(isoDateTime(x.date) ? { uploadDate: isoDateTime(x.date) } : {}) })); return multi ? vo : vo[0]; })() } : {}),
  };
  const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: T[lang].work, item: SITE + pre(lang) + '/' },
    { '@type': 'ListItem', position: 2, name: p.title, item: `${SITE}${pre(lang)}/work/${p.slug}/` }] };
  lastPart = body;
  return layout({
    lang, pathEn: `/work/${p.slug}/`, pathVi: `/vi/work/${p.slug}/`,
    title: `${p.title} – ${inLang(p.category, lang)} | ${lang === 'vi' ? S.name : S.name_ascii}, ${lang === 'vi' ? 'Đạo diễn hình ảnh' : 'Cinematographer'}`,
    description: desc.slice(0, 160), ogImage: poster, jsonld: [ld, crumbs], bodyClass: 'home has-open',
    body: hero(lang, false) + grid(lang, { slug: p.slug, html: body, thumb: p.thumbnail }),
  });
}

// Contact details as labelled rows, all from Site settings. "Phone" is dropped from the apps list (it has its own row).
// Messaging apps open a chat with Khánh's number (Site settings → Phone): Zalo / WhatsApp via their web links
// (which hand over to the app when it's installed), Viber via its app link, iMessage via sms: (Messages on
// iPhone / Mac). Names without a known link stay plain text.
function appLink(name) {
  const digits = (S.phone || '').replace(/\D/g, ''); if (!digits) return '';
  const intl = digits.startsWith('0') ? '84' + digits.slice(1) : digits;   // +84 977… → 84977…
  const n = name.toLowerCase();
  if (n.includes('zalo')) return `https://zalo.me/${intl.startsWith('84') ? '0' + intl.slice(2) : intl}`;
  if (n.includes('whatsapp')) return `https://wa.me/${intl}`;
  if (n.includes('viber')) return `viber://chat?number=%2B${intl}`;
  if (n.includes('telegram')) return `https://t.me/+${intl}`;
  if (n.includes('message') || n === 'sms') return `sms:+${intl}`;
  return '';
}
function contactRows(lang) {
  const vi = lang === 'vi';
  const apps = (S.phone_apps || '').split(',').map((x) => x.trim()).filter((x) => x && !/^(phone|điện thoại)$/i.test(x));
  const social = [['Instagram', S.instagram], ['YouTube', S.youtube], ['Vimeo', S.vimeo], ['IMDb', S.imdb]].filter(([, u]) => u)
    .map(([n, u]) => `<a href="${esc(u)}" rel="noopener">${n}</a>`).join(' <span>·</span> ');
  const row = (label, html) => (html ? `\n      <div><dt>${label}</dt><dd>${html}</dd></div>` : '');
  return row('Email', S.email && `<a href="mailto:${esc(S.email)}">${esc(S.email)}<span class="arrow" aria-hidden="true"> ↗</span></a>`)
    + row(vi ? 'Điện thoại' : 'Phone', S.phone && `<a href="tel:${esc(S.phone.replace(/\s/g, ''))}">${esc(S.phone)}</a>`)
    + row(vi ? 'Nhắn tin' : 'Messaging', apps.map((n) => { const u = appLink(n); return u ? `<a href="${esc(u)}"${u.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${esc(n)}</a>` : esc(n); }).join(' <span>·</span> '))
    + row(vi ? 'Mạng xã hội' : 'Social', social) + '\n    ';
}

// "From set" album on About: every photo in images/projects/*/BTS/, read straight from the folders at build time.
// Photos listed under About → "From set – photos" lead (in that order); the rest follow project by project in homepage order.
// folder → project title, for captions (any image a project uses tells which folder is whose)
function btsAlbumTitle(u) {
  const f = (u || '').match(/^\/?images\/projects\/([^/]+)\//)?.[1]; if (!f) return '';
  const p = projects.find((p) => [p.thumbnail, ...(p.stills || []), ...(p.bts_images || [])].some((x) => (x || '').match(/^\/?images\/projects\/([^/]+)\//)?.[1] === f));
  return p ? p.title : '';
}
function btsAlbum() {
  // Khánh picks the album's photos and their order (About → bts_images, via /admin/photos/?about=1).
  // Each photo is captioned with the project whose folder it lives in.
  const folderOf = (u) => (u || '').match(/^\/?images\/projects\/([^/]+)\//)?.[1];
  const titleOf = {}; // folder name → project title (via any image the project uses)
  projects.forEach((p) => [p.thumbnail, ...(p.stills || []), ...(p.bts_images || [])].forEach((u) => { const f = folderOf(u); if (f && !titleOf[f]) titleOf[f] = p.title; }));
  // never repeats a photo the About page already shows (background portrait, the two beside the text)
  const shown = new Set([A.portrait, ...(A.side_images || [])]);
  return (A.bts_images || []).filter((u) => u && !shown.has(u) && fs.existsSync(path.join(ROOT, u.replace(/^\//, ''))))
    .map((u) => ({ u, title: titleOf[folderOf(u)] || '' }));
}

function aboutPage(lang) {
  const t = T[lang];
  const album = btsAlbum();
  // "From set" (Dec 1, Khánh): the same drifting motion as the homepage montage, but as ONE sheet: three rows of
  // equal 3:2 tiles, gapless, moving together (site.js drift()). The sheet is filled to whole columns (and to at
  // least 24 tiles, so it's always wider than the screen) by repeating photos from the start; it's then written
  // twice so the drift wraps. Repeats are `.is-clone`: hidden from screen readers / Tab, and outside the lightbox
  // set (a click on one opens its original).
  const slots = [];
  if (album.length) { while (slots.length < Math.max(album.length, 24) || slots.length % 3) slots.push(slots.length % album.length); }
  // Shuffled on every build (Dec 1, Khánh), so photos from the same project never sit side by side: no two
  // neighbours (above/below in a column, left/right in a row, and across the seam where the sheet repeats)
  // share a project. Random tries; the try with the fewest clashes wins (0 whenever the mix allows it).
  {
    // the shoot a photo comes from = its project folder; a project's other-language version (e.g. the Taiwanese
    // "Om Anh Khi Em Muon Khoc TW") counts as the same shoot (Dec 2, Khánh still saw neighbours from it)
    const proj = (i) => { const m = album[i].u.match(/projects\/([^/]+)\//); return m ? m[1].toLowerCase().replace(/\s+tw$/, '') : (album[i].title || album[i].u); };
    const rows = 3, cols = slots.length / rows;
    const clashes = (o) => { let c = 0; for (let k = 0; k < o.length; k++) {
      if (k % rows && proj(o[k]) === proj(o[k - 1])) c++;                       // above
      const left = k >= rows ? k - rows : k + (cols - 1) * rows;                // left (wraps across the seam)
      if (cols > 1 && proj(o[k]) === proj(o[left])) c++;
    } return c; };
    let best = slots.slice(), bestC = clashes(best);
    for (let t = 0; t < 4000 && bestC; t++) {
      const pool = slots.slice(), o = [];
      for (let k = 0; k < slots.length; k++) {
        const ok = pool.map((_, j) => j).filter((j) => (k % rows === 0 || proj(pool[j]) !== proj(o[k - 1])) && (k < rows || proj(pool[j]) !== proj(o[k - rows])));
        const pick = ok.length ? ok[Math.floor(Math.random() * ok.length)] : Math.floor(Math.random() * pool.length);
        o.push(pool.splice(pick, 1)[0]);
      }
      const c = clashes(o); if (c < bestC) { best = o; bestC = c; }
    }
    slots.splice(0, slots.length, ...best);
  }
  const tile = (i, clone) => { const { u, title } = album[i]; return `<button class="still${clone ? ' is-clone' : ''}" data-i="${i}"${clone ? ' tabindex="-1" aria-hidden="true"' : ''}${fullAttrs(u)}${title ? ` data-cap="${esc(title)}"` : ''}>${img(u, { sizes: '(min-width: 1024px) 25vw, (min-width: 761px) 34vw, 50vw', alt: clone ? '' : `${title ? title + ' – ' : ''}Khánh Ngô on set`, w: 750 })}${title ? `<span class="album-cap">${esc(title)}</span>` : ''}</button>`; };
  const sheet = (copy) => `<div class="album-sheet"${copy ? ' aria-hidden="true"' : ''}>${slots.map((i, k) => tile(i, copy || slots.indexOf(i) !== k)).join('\n')}</div>`;
  const bts = `<div class="album-drift"><div class="m-row"><div class="m-track">${sheet(false)}${sheet(true)}</div></div></div>`;
  // the two photos beside the text open in the lightbox too, as their own set (arrows, swipe, thumbnail strip)
  // captioned with their project (the folder they live in), like the album photos
  const sideCap = (u) => btsAlbumTitle(u);
  const side = (A.side_images || []).map((u) => `<button class="still about-still"${fullAttrs(u)}${sideCap(u) ? ` data-cap="${esc(sideCap(u))}"` : ''}>${img(u, { sizes: '(min-width: 900px) 38vw, 100vw', alt: 'Khánh Ngô on set', eager: true, w: 1500 })}</button>`).join('\n');
  // clients: an endlessly scrolling line (a name links to its project only while that project is visible).
  // Two identical copies make the loop seamless. A short list is repeated inside each copy (about 30 names) so it
  // stays tightly packed even on very wide screens; every repeat is hidden from screen readers and the Tab key.
  const clientList = (A.clients || []).filter((c) => c && c.name);
  const reps = clientList.length ? Math.ceil(30 / clientList.length) : 0;
  const clientItem = (c, repeat) => `<li${repeat ? ' class="is-repeat" aria-hidden="true"' : ''}>${projects.some((p) => p.slug === c.slug) ? `<a href="${pre(lang)}/work/${c.slug}/"${repeat ? ' tabindex="-1"' : ''}>${esc(c.name)}</a>` : `<span>${esc(c.name)}</span>`}</li>`;
  const clientGroup = (copy) => `<ul class="marquee-group"${copy ? ' aria-hidden="true"' : ''}>${Array.from({ length: reps }, (_, r) => clientList.map((c) => clientItem(c, copy || r > 0)).join('')).join('')}</ul>`;
  const body = `<section class="about">
  <div class="about-bg" aria-hidden="true">${img(A.portrait, { sizes: '100vw', alt: '', eager: true, w: 2500 })}</div>
  <div class="about-inner">
    <div class="about-text">
      <h1>${rich(L(A, 'headline', lang))}</h1>
      <div class="prose">${paras(L(A, 'body', lang))}</div>
      <p class="gear"><em>${esc(L(A, 'gear', lang))}</em></p>
    </div>
    <div class="about-side">${side}</div>
  </div>
</section>
${clientList.length ? `<section class="clients">
  <h2 class="label">${t.clients}</h2>
  <div class="marquee" style="--n: ${clientList.length * reps}">${clientGroup(false)}${clientGroup(true)}</div>
</section>` : ''}
${album.length ? `<section class="about-bts">
  <div class="about-bts-head"><h2 class="label">${t.from_set}</h2><p>${esc(L(A, 'bts_intro', lang))}</p></div>
  <div class="album" data-album>
    ${bts}
  </div>
</section>` : ''}
<section class="contact" id="contact">
  <h2 class="label">${t.contact}</h2>
  <div class="contact-grid">
    <div><p class="contact-title">${esc(L(A, 'contact_line', lang))}</p>${L(A, 'contact_note', lang) ? `<p class="contact-note">${esc(L(A, 'contact_note', lang))}</p>` : ''}</div>
    <dl class="contact-list">${contactRows(lang)}</dl>
  </div>
</section>`;
  return layout({
    lang, pathEn: '/about/', pathVi: '/vi/about/',
    title: L(A, 'seo_title', lang),
    description: L(A, 'seo_description', lang), ogImage: A.portrait, jsonld: [personLD], body, bodyClass: 'page-about',
  });
}

// ---------- write ----------
function write(rel, html) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
}
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });
if (fs.existsSync(path.join(ROOT, 'images'))) fs.cpSync(path.join(ROOT, 'images'), path.join(OUT, 'images'), { recursive: true });
if (fs.existsSync(SIZES_DIR)) fs.cpSync(SIZES_DIR, path.join(OUT, 'img-sizes'), { recursive: true, filter: (f) => !f.endsWith('manifest.json') });

const urls = [];
for (const lang of ['en', 'vi']) {
  const p = pre(lang);
  write(`${p}/index.html`, homePage(lang)); urls.push(`${p}/`);
  write(`${p}/about/index.html`, aboutPage(lang)); urls.push(`${p}/about/`);
  projects.forEach((pr, i) => {
    const html = projectPage(pr, i, lang);
    write(`${p}/work/${pr.slug}/index.html`, html); urls.push(`${p}/work/${pr.slug}/`);
    const title = html.match(/<title>[^<]*<\/title>/)[0], langA = html.match(/<a class="lang"[^>]*>/)?.[0] || '';
    write(`${p}/work/${pr.slug}/drawer.txt`, `${title}\n<header class="site-header">${langA}</a></header>\n${lastPart}\n`);
  });
}
write('404.html', layout({ lang: 'en', pathEn: '/404', pathVi: '/vi/', title: 'Not found | ' + S.name_ascii, description: 'Page not found',
  body: `<section class="notfound"><h1>404</h1><p>${T.en.notfound} <a href="/">${T.en.work} →</a></p></section>` }));
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.map((u) => {
  const en = u.replace(/^\/vi/, '') || '/';
  return `<url><loc>${SITE}${u}</loc><xhtml:link rel="alternate" hreflang="en" href="${SITE}${en}"/><xhtml:link rel="alternate" hreflang="vi" href="${SITE}/vi${en}"/></url>`;
}).join('\n')}
</urlset>`);
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: ${SITE}/sitemap.xml\n`);
// which commit this build is, so /admin can tell when a save is live (Cloudflare's build sets WORKERS_CI_COMMIT_SHA)
let sha = process.env.WORKERS_CI_COMMIT_SHA || '';
if (!sha) { try { sha = (await import('node:child_process')).execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim(); } catch {} }
write('version.json', JSON.stringify({ sha, built: new Date().toISOString() }));
console.log(`Built ${urls.length} pages → dist/`);
