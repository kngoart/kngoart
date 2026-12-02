// Makes smaller WebP copies of every photo in images/ so each screen downloads only the size it needs.
// Run by the "Make image sizes" GitHub Action (needs `npm i sharp`); build.mjs uses whatever copies exist.
//   images/projects/Lang/Stills/Lang_Stills_01.jpg → img-sizes/projects/Lang/Stills/Lang_Stills_01-640.webp, -1280, -1920, -2560
// The site never sends an original (they can be 10 MB+): each step is made at min(step, original width), and the
// steps stop once one reaches the original's width, so the biggest copy is the full-size WebP. Copies are rebuilt when the original changes,
// and are deleted when their original is gone (moved, renamed or deleted in /admin).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, 'images');
const OUT = path.join(ROOT, 'img-sizes');
const WIDTHS = [640, 1280, 1920, 2560, 3840];
// behind-the-scenes photos don't need to be as sharp: their copies stop at 2560 (any */BTS/ folder)
const widthsFor = (key) => (/\/bts\//i.test(key) ? WIDTHS.filter((w) => w <= 2560) : WIDTHS);
// WebP settings for the copies. Changing SETTINGS rebuilds every copy once (it's stored in the manifest).
const WEBP = { quality: 86, smartSubsample: true, effort: 5 };
const SETTINGS = 'webp-q86-sss-v2';
// Originals are replaced in place by a web master once their copies exist: long edge at most 3840px (4K),
// high-quality JPEG (mozjpeg q92, full-colour 4:4:4), camera rotation applied, colour profile kept, other
// metadata (GPS, camera data) dropped. Same path and name, so /admin and every page keep working.
// The untouched camera files stay in the repository's history on GitHub.
const MASTER_EDGE = 3840;
const MASTER_JPEG = { quality: 92, mozjpeg: true, chromaSubsampling: '4:4:4' };
const MASTER_IF_BIGGER = 2.5 * 1024 * 1024;   // smaller JPEGs within 3840px are left exactly as uploaded

const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(d, e.name);
  return e.isDirectory() ? walk(p) : [p];
}) : []);

const variant = (rel, w) => path.join(OUT, rel.replace(/\.[^.]+$/, '') + `-${w}.webp`);
// manifest: original's content hash per file, so copies are rebuilt only when the photo itself changes
// (git checkouts reset file times, so times can't be trusted)
const MAN = path.join(OUT, 'manifest.json');
const old = fs.existsSync(MAN) ? JSON.parse(fs.readFileSync(MAN, 'utf8')) : {};
const rebuildAll = old.__settings !== SETTINGS;
const man = { __settings: SETTINGS };
let mastered = 0, savedBytes = 0;
// dims.json: each photo's displayed size (after its camera rotation), for width/height and srcset in build.mjs
const DIMS = path.join(OUT, 'dims.json');
const oldDims = fs.existsSync(DIMS) ? JSON.parse(fs.readFileSync(DIMS, 'utf8')) : {};
const dims = {};
const keep = new Set([MAN, DIMS]);
let made = 0;

for (const file of walk(SRC).filter((f) => /\.(jpe?g|png|webp)$/i.test(f))) {
  const rel = path.relative(SRC, file);
  const key = rel.split(path.sep).join('/');
  // replace an oversized JPEG original with its web master (only if that really makes it smaller)
  if (/\.jpe?g$/i.test(file)) {
    const size = fs.statSync(file).size;
    const m = await sharp(file).metadata();
    const long = Math.max(m.width, m.height);
    if (long > MASTER_EDGE || size > MASTER_IF_BIGGER) {
      let p = sharp(file).rotate().resize({ width: MASTER_EDGE, height: MASTER_EDGE, fit: 'inside', withoutEnlargement: true });
      p = typeof p.keepIccProfile === 'function' ? p.keepIccProfile() : p.withMetadata({ orientation: undefined });
      const buf = await p.jpeg(MASTER_JPEG).toBuffer();
      if (buf.length < size * 0.9) { fs.writeFileSync(file, buf); mastered++; savedBytes += size - buf.length; }
    }
  }
  const hash = crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex');
  const same = !rebuildAll && old[key] === hash;
  man[key] = hash;
  let d = same && oldDims[key];
  if (!d) { const m = await sharp(file).metadata(); d = (m.orientation || 1) >= 5 ? [m.height, m.width] : [m.width, m.height]; }
  dims[key] = d;
  const width = d[0];
  const widths = widthsFor(key);
  for (let i = 0; i < widths.length; i++) {
    if (i && widths[i - 1] >= width) break;            // the previous copy is already full size
    const w = widths[i], out = variant(rel, w);
    keep.add(out);
    if (same && fs.existsSync(out)) continue;
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await sharp(file).rotate().resize({ width: Math.min(w, width) }).webp(WEBP).toFile(out);
    made++;
  }
}

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(MAN, JSON.stringify(man, null, 0).replace(/,"/g, ',\n"') + '\n');
fs.writeFileSync(DIMS, JSON.stringify(dims, null, 0).replace(/,"/g, ',\n"') + '\n');
let removed = 0;
for (const f of walk(OUT)) if (!keep.has(f)) { fs.rmSync(f); removed++; }
// tidy empty folders left behind
const prune = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) prune(path.join(d, e.name)); if (d !== OUT && !fs.readdirSync(d).length) fs.rmdirSync(d); };
if (fs.existsSync(OUT)) prune(OUT);
console.log(`image sizes: ${made} made, ${removed} removed, ${keep.size} total; ${mastered} originals replaced by web masters (−${Math.round(savedBytes / 1048576)} MB)`);
