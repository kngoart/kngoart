// Makes smaller WebP copies of every photo in images/ so each screen downloads only the size it needs.
// Run by the "Make image sizes" GitHub Action (needs `npm i sharp`); build.mjs uses whatever copies exist.
//   images/projects/Lang/Stills/Lang_Stills_01.jpg → img-sizes/projects/Lang/Stills/Lang_Stills_01-640.webp, -1280.webp, -1920.webp
// Copies are only made below the original's width, are rebuilt when the original changes,
// and are deleted when their original is gone (moved, renamed or deleted in /admin).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, 'images');
const OUT = path.join(ROOT, 'img-sizes');
const WIDTHS = [640, 1280, 1920];
const QUALITY = 80;

const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(d, e.name);
  return e.isDirectory() ? walk(p) : [p];
}) : []);

const variant = (rel, w) => path.join(OUT, rel.replace(/\.[^.]+$/, '') + `-${w}.webp`);
// manifest: original's content hash per file, so copies are rebuilt only when the photo itself changes
// (git checkouts reset file times, so times can't be trusted)
const MAN = path.join(OUT, 'manifest.json');
const old = fs.existsSync(MAN) ? JSON.parse(fs.readFileSync(MAN, 'utf8')) : {};
const man = {};
const keep = new Set([MAN]);
let made = 0;

for (const file of walk(SRC).filter((f) => /\.(jpe?g|png|webp)$/i.test(f))) {
  const rel = path.relative(SRC, file);
  const key = rel.split(path.sep).join('/');
  const hash = crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex');
  const same = old[key] === hash;
  man[key] = hash;
  let width;
  for (const w of WIDTHS) {
    const out = variant(rel, w);
    if (same && fs.existsSync(out)) { keep.add(out); continue; }
    width ??= (await sharp(file).metadata()).width;
    if (w >= width) continue; // the original is already this small: the site uses it directly
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await sharp(file).rotate().resize({ width: w }).webp({ quality: QUALITY }).toFile(out);
    keep.add(out);
    made++;
  }
}

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(MAN, JSON.stringify(man, null, 0).replace(/,"/g, ',\n"') + '\n');
let removed = 0;
for (const f of walk(OUT)) if (!keep.has(f)) { fs.rmSync(f); removed++; }
// tidy empty folders left behind
const prune = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) prune(path.join(d, e.name)); if (d !== OUT && !fs.readdirSync(d).length) fs.rmdirSync(d); };
if (fs.existsSync(OUT)) prune(OUT);
console.log(`image sizes: ${made} made, ${removed} removed, ${keep.size} total`);
