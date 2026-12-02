// Names project photos by Khánh's rule: ProjectName_Stills_NN / ProjectName_BTS_NN. Run by the "Make image sizes"
// GitHub Action before the copies are made, so new uploads and new projects are renamed on their own.
// Only files that don't follow the rule are renamed; numbered ones are never renumbered. New numbers follow the
// order the photos appear in the project, then file-name order for photos the project doesn't use (yet).
// Content links are rewritten in the same run. tools/renames.json (old → new) repairs links that /admin
// saves later from a page that still held the old names.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PROJECTS = path.join(ROOT, 'images', 'projects');
const CONTENT = path.join(ROOT, 'content');
const MAP = path.join(ROOT, 'tools', 'renames.json');
const TYPES = { stills: 'Stills', bts: 'BTS' };
const NAMED = /^([A-Za-z0-9]+)_(Stills|BTS)_(\d{2,})\.(jpg|png|webp)$/i;
const natural = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
const camel = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').split(/[^A-Za-z0-9]+/).filter(Boolean)
  .map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');

const dirs = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : []);
const jsonFiles = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(d, e.name);
  return e.isDirectory() ? jsonFiles(p) : p.endsWith('.json') ? [p] : [];
}).sort();

const projects = jsonFiles(path.join(CONTENT, 'projects')).map((f) => {
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  return { slug: path.basename(f, '.json'), used: [...(d.stills || []), ...(d.bts_images || [])].filter(Boolean) };
});
const map = fs.existsSync(MAP) ? JSON.parse(fs.readFileSync(MAP, 'utf8')) : {};
let renamed = 0;

for (const folder of dirs(PROJECTS)) {
  const base = `/images/projects/${folder}/`;
  const subs = dirs(path.join(PROJECTS, folder)).filter((s) => TYPES[s.toLowerCase()]);
  const list = (s) => fs.readdirSync(path.join(PROJECTS, folder, s)).filter((n) => /\.(jpe?g|png|webp)$/i.test(n));
  // prefix: the one most files here already use, else the owning project's name, else the folder's
  const count = {};
  for (const s of subs) for (const n of list(s)) { const m = n.match(NAMED); if (m) count[m[1]] = (count[m[1]] || 0) + 1; }
  const owner = projects.map((p) => [p, p.used.filter((u) => u.startsWith(base)).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1])[0];
  const prefix = Object.keys(count).sort((a, b) => count[b] - count[a])[0] || camel(owner ? owner[0].slug : folder);
  const order = owner ? owner[0].used : [];

  for (const s of subs) {
    const type = TYPES[s.toLowerCase()];
    const files = list(s);
    const ok = (n) => { const m = n.match(NAMED); return !!m && m[2].toLowerCase() === type.toLowerCase(); };
    let next = Math.max(0, ...files.filter(ok).map((n) => Number(n.match(NAMED)[3])));
    const rank = (n) => { const i = order.indexOf(`${base}${s}/${n}`); return i < 0 ? Infinity : i; };
    const todo = files.filter((n) => !ok(n)).sort((a, b) => (rank(a) === rank(b) ? natural(a, b) : rank(a) < rank(b) ? -1 : 1));
    const taken = new Set(files.map((n) => n.toLowerCase()));
    for (const n of todo) {
      const ext = path.extname(n).slice(1).toLowerCase().replace('jpeg', 'jpg');
      let to;
      do { to = `${prefix}_${type}_${String(++next).padStart(2, '0')}.${ext}`; } while (taken.has(to.toLowerCase()));
      taken.add(to.toLowerCase());
      fs.renameSync(path.join(PROJECTS, folder, s, n), path.join(PROJECTS, folder, s, to));
      map[`${base}${s}/${n}`] = `${base}${s}/${to}`;
      renamed++;
    }
  }
}

// point content at the new names (also repairs old names saved back by an editor page that was already open)
const exists = (u) => fs.existsSync(path.join(ROOT, u.slice(1)));
const resolve = (u) => {
  const seen = new Set();
  let v = u;
  while (!exists(v) && map[v] && !seen.has(v)) { seen.add(v); v = map[v]; }
  return exists(v) ? v : u;
};
let relinked = 0;
for (const f of jsonFiles(CONTENT)) {
  const text = fs.readFileSync(f, 'utf8');
  const out = text.replace(/"(\/images\/projects\/[^"\\]+)"/g, (all, u) => {
    const v = resolve(u);
    if (v === u) return all;
    relinked++;
    return `"${v}"`;
  });
  if (out !== text) fs.writeFileSync(f, out);
}
if (renamed) fs.writeFileSync(MAP, JSON.stringify(map, null, 1) + '\n');
console.log(`photo names: ${renamed} renamed, ${relinked} links updated`);
