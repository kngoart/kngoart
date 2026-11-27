// Downloads every Squarespace-hosted image referenced in content/ into images/sq/
// and rewrites the JSON to point at the local copies. Run once before cancelling Squarespace.
import fs from 'node:fs'; import path from 'node:path';
const files = ['content/settings.json','content/about.json',...fs.readdirSync('content/projects').map(f=>'content/projects/'+f)];
fs.mkdirSync('images/sq', { recursive: true });
let n = 0;
for (const f of files) {
  let txt = fs.readFileSync(f, 'utf8');
  const urls = [...new Set(txt.match(/https:\/\/images\.squarespace-cdn\.com\/[^"?\s]+/g) || [])];
  for (const u of urls) {
    const name = decodeURIComponent(u.split('/').slice(-2).join('-')).replace(/[^\w.-]+/g, '_');
    const out = 'images/sq/' + name;
    if (!fs.existsSync(out)) {
      const r = await fetch(u + '?format=2500w');
      if (!r.ok) { console.error('FAILED', u, r.status); continue; }
      fs.writeFileSync(out, Buffer.from(await r.arrayBuffer())); n++;
    }
    txt = txt.split(u).join('/' + out);
  }
  fs.writeFileSync(f, txt);
}
console.log(`Downloaded ${n} images`);
