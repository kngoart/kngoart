# kngoart.com: notes for Claude

Portfolio site for Khánh Ngô, cinematographer / DOP. **This file is the single source of truth** for status, decisions and to-dos.
Every session (project chat or Code) reads it from the repo, so update it here in the same commit as the change it describes.

## Working rules
- Push straight to `main` (Khánh's standing permission). Don't leave work on side branches: Code sessions start on a new `claude/*` branch, so merge it into `main` and push before finishing.
- Khánh edits content in /admin too (each save is a commit), so `git fetch` and rebase onto the latest `main` right before pushing.
- Before building something, check `git log origin/main` in case another session already did it.
- Never keep work as patch files in the claude.ai project: Code sessions can't see project files. Unfinished work goes on a branch that's pushed to GitHub, and gets noted below.
- After pushing, the preview redeploys in ~1 minute; check the change there.

## Where things live
- Code: GitHub **kngoart/kngoart** (private), branch `main`.
- Live preview: https://kngoart.kngoart.workers.dev (Cloudflare Workers, auto-deploys after each push, noindexed).
- kngoart.com is still on Squarespace. The domain has NOT been switched yet.
- Admin editor: /admin (Sveltia CMS, GitHub token sign-in). Media folder = `images/` (public `/images`).
- Images: copied off Squarespace by the "Copy images off Squarespace" GitHub Action, then renamed and filed per project (below).
- **Image naming (Khánh's rule):** project stills and BTS photos are named `ProjectName_Type_NN` in the order they appear in the project, e.g. `SeTheNao_Stills_01.jpg`, `SeTheNao_BTS_01.jpg`. ProjectName = the slug in CamelCase (`3-plus-1` → `3Plus1`, `oakemk-tw` → `OmAnhKhiEmMuonKhocTW`); extension lowercase, `.jpeg` → `.jpg`. Each project's photos live in **`images/projects/<Project Name>/Stills/`** and **`.../BTS/`**; the folder name is the slug in title case with spaces (`se-the-nao` → `Se The Nao`, `3-plus-1` → `3 Plus 1`, `oakemk-tw` → `Om Anh Khi Em Muon Khoc TW`). Thumbnails, hero and About images are files from those folders too (extra ones are numbered after the project's own, e.g. `Annyeonghaseo_Stills_14.jpg`). `images/sq/` is gone; the migration tool recreates it only for images still on Squarespace. New uploads through /admin aren't renamed or filed automatically.
- Paths with spaces are stored raw in content JSON; `build.mjs` encodes local paths (`href()` → `encodeURI`) wherever it outputs them.

## How the site is built
- `node build.mjs` → `dist/` (zero dependencies). `wrangler.jsonc` serves `./dist`.
- Content: `content/projects/*.json` (16 projects), `content/about.json`, `content/settings.json`. `**bold**` works in text fields.
- Homepage order = each project's `order` number (1 = first). Hidden projects (both tab switches off) are left out completely (no card, no page).
- **Tabs (Dec 1, 2026):** Featured · Films · Musical · Commercial (no "All"; the Musical tab was "Music Video" until Dec 1). The homepage opens on Featured. Per project in /admin: "Show in Featured" (`featured`) and "Show under its category tab" (`in_category`); **both off = hidden from the site completely** (no card, no page; Khánh dropped the separate Hide switch as repetitive). Missing fields count as on; an old `hidden: true` still hides. Category → tab via `group()` in `build.mjs`. A shared link to a non-featured project opens on its category tab.
- Front end: `static/assets/style.css` (later rules override earlier ones), `static/assets/site.js`.
- EN + /vi/ pages, hreflang, sitemap, JSON-LD, `_redirects` (/work → /#work), `_headers` (noindex on workers.dev/pages.dev).
- **Speed (Nov 30, 2026):** the GitHub Action "Make image sizes" (`.github/workflows/image-sizes.yml` → `tools/make-sizes.mjs`, sharp) runs on every push that touches `images/` (so /admin uploads and moves too). It writes WebP copies at 640/1280/1920px to `img-sizes/` (same folder layout, `-640.webp` etc.; never wider than the original). `img-sizes/manifest.json` holds each original's md5: copies are rebuilt only when a photo changes, and removed when the original is gone. `img-sizes/` sits outside `images/` on purpose, so it doesn't clutter the /admin media library. Don't edit it by hand.
  `build.mjs` stays zero-dependency: `img()` adds a `srcset` (copies + the original as the largest) only where copies exist, so a fresh upload shows the original until the Action has run (~1–3 min, then a second deploy). Every local image link gets `?v=<hash>` from the manifest. The drawer background uses the 640 copy. `sizes` per use: cards `(min-width: 761px) 50vw, 100vw`; stills `(min-width: 1280px) 33vw, 50vw`; project BTS `18vw / 28vw / 50vw`. If the grid layout changes, update these.
  Fonts: the same Action downloads Inter (variable, latin / latin-ext / vietnamese woff2, the files Google Fonts serves) into `static/fonts/` once; the build self-hosts them (preload + inline @font-face) when present, otherwise falls back to Google Fonts.
  Caching (`static/_headers`): versioned CSS/JS, `/fonts/*` and `/img-sizes/*` are cached for a year (immutable); `/images/*` for a day + stale-while-revalidate (they're also opened without `?v=`). HTML keeps Cloudflare's default (always revalidated).

## Design decisions (agreed with Khánh)
- Dark, image-first. References: Charlie Sarroff, Lachlan Milne, Rina Yang, James Laxton.
- Type: Inter 200–700, mixing bold / regular / light (name: **KHÁNH** bold + NGÔ light).
- Homepage: 86%-height hero (still slideshow until a reel exists), grid below, filters (filter changes crossfade straight between layouts).
- Projects open in an **iOS-6-folder drawer** under the clicked row (notch points at the thumbnail). The URL changes to /work/<slug>/.
  Opening that URL directly renders the homepage with the drawer already open (dedicated HTML per project for sharing and SEO).
- Selected project: thin frame; other thumbnails dim to ~28% and greyed, their text faded.
- Motion: open = height + scroll on one JS timeline (no CSS smooth-scroll interference; `html{overflow-anchor:none}`).
  Close = **crossfade only** (no collapsing). Hover zoom 4.5% at 0.45s.
  **Switching to a project in another row (Nov 30, 2026, revised):** keeps the normal unfold (Khánh rejected a dip-to-dark crossfade as inconsistent). `switchRows()`: new card selected at once; old drawer fades out in place (.24s); while invisible it is trimmed to its on-screen part (scroll corrected by a *measured* reference, never an assumed height); then ONE timeline closes the old gap, unfolds the new drawer and glides the new card to the top (scroll recomputed each frame from the card).
  Grid quirk handled by `setCancel()`: a drawer always adds one row gap and its negative top margin stops counting below that height, so the row of cards just below a growing/shrinking drawer gets a temporary negative top margin (or the grid a bottom margin) that makes the drawer's real footprint follow the easing curve exactly; it's cleared when the animation ends. Normal opens use the same zero-footprint start and the gentler easeInOut curve.
- Header once scrolled: frosted glass, `rgba(12,12,11,.6)` + blur 14px + hairline.
- **Moving between pages (Nov 30, 2026):** cross-page fade (`@view-transition { navigation: auto }`), staged rather than a straight crossfade, which read as a double exposure: the old page fades out (.18s), the new one fades in from 10px lower (.34s, starting at .1s; sped up Dec 1 from .24/.5/.16) over the dark background; the header is its own `site-header` layer (.3s) so it holds still. Header links are prerendered on hover (`<script type="speculationrules">`, eagerness moderate), so Work ↔ About opens instantly in Chrome/Edge. CSS smooth scrolling is only on `html.smooth-scroll`, which site.js adds after load (or after a prerendered page is shown), so arriving at /#work lands on the grid instantly instead of gliding down from the slideshow.
- **Header logo:** on pages with the slideshow (home, /vi/, film pages) the header shows Khánh's logo (from `images/Kngoart_Logo.pdf`, inlined as an SVG in `build.mjs`, drawn in the text colour); it crossfades into the name tied to the scroll position (`--wm` 0→1 set in `site.js`: starts when the slideshow's big name reaches the header, complete when the header turns solid; a .3s transition only smooths wheel steps). The frosted-glass header comes in over the same stretch: tint, blur and hairline on `.site-header` itself scale with `--wm` (not on a pseudo-element: the header's `view-transition-name` makes it a backdrop root, so a child's blur only tints), and the top gradient `::before` fades out. Other pages (About) show the name and keep the on/off frosted switch.
- **Header Work / About (Dec 1, 2026):** the current page's link has `aria-current="page"` (Work on home and film pages, About on About) and a slight glow (92% white + soft 8px text-shadow); the other one is dimmed to 55%; hover goes to full white with a stronger glow (.25s).
- **Grid card text on phones (Dec 1, 2026):** title and its CATEGORY · LOCATION line stack with no gap and line-height 1.35 (was 2px gap + the body's 1.65), so they read as one block.
- **Project info line:** CATEGORY · ROLE · LOCATION · YEAR (year only if set; role skipped if empty).
- **Hover only with a mouse/trackpad (Dec 1, 2026):** every `:hover` rule sits in `@media (hover: hover) and (pointer: fine)`, and the hover prefetch on cards only listens to mouse pointers. Phones fake a hover on the first tap; with hover styles active there, a tap sometimes only showed the hover (or left it stuck) instead of opening the link. Keep new hover styles inside that media query.
- **Film cover hover (Dec 1, 2026):** the player's cover still shows at full brightness and dims to 72% on hover (.25s); the Play film button's own hover is unchanged.
- **Film start speed (Dec 1, 2026):** `site.js` preconnects to the Vimeo/YouTube hosts as soon as a page or drawer with a film appears, and prefetches the player page when the cover is hovered / touched / focused. On Play the cover stays up with a pulsing ring (`.is-loading`) while the player loads behind it, then the player fades in (`.is-playing`; 4s fallback). The video's own buffering after that is Vimeo's.
- **Film player on big screens (≥1280px):** side margins, max 1500px wide and never taller than ~78% of the screen; each film's own shape is passed as `--ar` so 3:2 / 4:3 films obey the height cap too.
- **Contact (About page):** two columns: the contact line (About → Contact line) as the headline left; labelled rows right (Email ↗, Phone, Messaging, Social), all from Site settings. "Phone" is dropped from the apps list; Social shows whichever of Instagram/YouTube/Vimeo/IMDb are filled in. One column on phones; on screens ≥1024px the block is a centred 1100px column.
- BTS lives per project (notes + photos) plus a "From set" album on About.
- **"From set" album (About, Nov 30, 2026):** `btsAlbum()` in `build.mjs` reads every photo in `images/projects/*/BTS/` at build time, so new BTS photos appear automatically (folder → project title via the project's image paths). Photos picked in About → "From set – photos shown first" lead in that order; the rest follow project by project in homepage order. 12 show first (4 / 3 / 2 across), "Show all N photos" reveals the rest. Hover shows the project name; the lightbox pages through the whole album with "PROJECT · n / N".
- **BTS spacing (project pages):** the heading + text sit balanced between the stills and the BTS photos: same `--bts-space` (40px phones → 64px big screens) above the heading and below the text; 24px heading → text.
- **About page = the original Squarespace layout**: IMG_8001 full-bleed behind, 60% black overlay; text left (light 300, bold phrases 700 exactly as on the old site, italic kit line); two stills stacked right (`side_images`). "From set" strip and contact follow below.
- **Thumbnails are just stills (Khánh, 1 Dec):** the `thumbnail` field ("Cover still" in the editor) must point at one of the project's own `stills`, never a separate file. The stills collage shows every still, including the one used as the video's cover frame and the grid thumbnail.
- **Drawer background:** the open project's thumbnail is the drawer's own background (`.drawer-bg` / `.bd-layer`), 20% opacity, 4px blur; true crossfade when switching projects.

## Admin add-ons
Sveltia can't do these, so they're iOS-styled standalone pages under `static/admin/`. They reuse the editor's GitHub sign-in (`sveltia-cms.user` in localStorage) and save through the GitHub git-data API as one commit. A blue pill button in /admin opens each, shown only on the relevant view.
- **/admin/order/**: "Reorder projects" on the Projects list. Drag the ≡ handle (or press and hold on a phone; arrow keys work). Save changes only the `order` lines.
- **/admin/assets/**: "Organize in folders" in Assets. Files-app style: new folders and sub-folders (names cleaned to ASCII letters, numbers, spaces, - and _; empty folders kept with `.gitkeep`), upload into a folder, Select or press-and-hold to move images/folders, rename, delete empty folders. Moves and renames rewrite every `/images/...` reference in `content/` in the same commit. Left column = expandable folder tree (always shown on wide screens; "Folders" button opens it as a drawer on phones; open/closed state remembered per browser).
- **Publishing pill (bottom-left in /admin):** `build.mjs` writes `dist/version.json` with the commit it was built from (`WORKERS_CI_COMMIT_SHA`, else `git rev-parse HEAD`; no-store in `_headers`). /admin checks the newest commit on main every 4s (GitHub API with the editor's token, conditional requests) against /version.json: different → grey "Publishing… m:ss" (orange after 4 min); once they match → green "Live on site" for 8s, tap opens the site. Typical: ~45–50s for text, photo changes go live twice (copies come 1–3 min later).
- **Editor's Assets column:** the Projects collection has its own `media_folder`/`public_folder` = `/images/projects`, so Assets shows a "Projects" entry that opens on the per-project folders (and images uploaded while editing a project land there). Sveltia's own column can't show nested folders; the tree lives in /admin/assets/. If project image previews in the editor ever break, this setting is the first suspect.

## Still open
- **ThuThach_THUMBNAIL_2.3.1.jpg** (About, top-right still) still loads from Squarespace: re-run the "Copy images off Squarespace" action before cancelling Squarespace.
- Reel: 20–40s cut, no burned-in text (Vimeo paid plan or .mp4) → `hero_reel` in settings.
- Missing video links: 3+1, Xin Cam On Toi Se Kien, Ne Lähtee, Rebels, The Story Of.
- Vietnamese About text (drafted by Claude) needs Khánh's review; project titles with diacritics?
- Hero slideshow: lead with darker stills that crop well on phones.
- Colour grading as a second service?
- The GitHub repo is currently **public** (anyone can read it; no secrets are in it). Khánh can switch it to private in GitHub → Settings if he wants.
- Launch: point kngoart.com to Cloudflare, submit sitemap in Search Console, then cancel Squarespace.
