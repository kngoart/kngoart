# kngoart.com

Portfolio site for Khánh Ngô, cinematographer / DOP. Fast, dark, image-first, in English and Vietnamese (/vi/).

- **Content** lives in `content/` (one JSON file per project, plus `about.json` and `settings.json`).
- **Editor**: kngoart.com/admin (sign in with GitHub). Saving commits to this repo, and the site rebuilds in about a minute.
- **Build**: `node build.mjs` writes the site to `dist/`. No packages to install.

## Launch checklist

1. **GitHub**: create a free account, then an empty **private** repo called `kngoart`. Upload this folder to it (or let Claude push it for you).
2. **Copy images off Squarespace**: in the repo, go to Actions → "Copy images off Squarespace" → Run workflow. This copies every image into `images/sq/` and updates the content files. **Do this before cancelling Squarespace**, or the images disappear.
3. **Cloudflare**: Workers & Pages → Create → import the `kngoart` GitHub repo.
   Build command: `node build.mjs`. Deploy command: `npx wrangler deploy` (settings live in `wrangler.jsonc`). The site goes live on a temporary `workers.dev` address so you can check it before switching your domain.
4. **Admin login**: open `/admin`, choose "Sign in with token", and paste a GitHub fine-grained token that has Contents read/write on this repo only. Keep it like a password.
5. **Domain**: in Cloudflare Pages → Custom domains, add `kngoart.com` and `www.kngoart.com` and follow the DNS instructions it shows. If the domain is registered through Squarespace, change the DNS records there, or transfer the domain to Cloudflare.
6. **Google**: add the site in Google Search Console and submit `https://kngoart.com/sitemap.xml`.
7. Cancel Squarespace only after the new site is live on kngoart.com and step 2 is done.

## Adding a project

Go to /admin → Projects → New. Fill in the title, URL slug, category, Vimeo/YouTube link, thumbnail, stills, behind-the-scenes notes and photos, and credits, then Publish. To change the homepage order, click **Reorder projects** (blue button on the Projects list, or go to /admin/order/), drag the rows by their ≡ handle (on a phone you can also press and hold a row), then **Save**.

## Organizing images in folders

In /admin → Assets, click **Organize in folders** (or go to /admin/assets/). Create folders and sub-folders, upload straight into a folder, and use **Select** (or press and hold an image) to move images or rename and delete empty folders. Moving or renaming updates every project, About and settings field that uses those images in the same save, so nothing breaks.

## Homepage reel

In /admin → Pages → Site settings, paste a Vimeo link into "Homepage reel". Vimeo's silent background mode needs a paid Vimeo plan; otherwise use a `.mp4` link. Leave it empty to show the still slideshow instead.
