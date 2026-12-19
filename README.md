# Extended Body: website

## Preview locally

```sh
docker compose up --build
# open http://localhost:8080
```

Or without Docker, and without the blog: `python3 -m http.server -d public 8080`. You need a server because the JS is ES modules, which won't load from `file://`.

## Deploy on the VPS (nginx-proxy-manager)

nginx-proxy-manager (NPM) runs on the host network, so it can't reach containers by name. The site publishes its port on the host's loopback only, and NPM forwards there. Nothing is exposed on the public interface.

1. **Start the site:**
   ```sh
   git clone <this repo> extended-body-website && cd extended-body-website
   cp .env.example .env
   docker compose up -d --build
   ```
2. **Add a Proxy Host in NPM:**
   - Domain: `extendedbody.com` (add `www.extendedbody.com` too if you want it)
   - Scheme: `http`, Forward Hostname: `127.0.0.1`, Forward Port: your `HOST_PORT`
   - Turn on *Block Common Exploits*
   - SSL tab: request a Let's Encrypt certificate, then turn on *Force SSL*, *HTTP/2* and *HSTS*

**To update:** `git pull && docker compose up -d --build`. HTML, CSS and JS revalidate on every request (ETag), so visitors get the new version right away.

View counts live in the `blog-data` Docker volume and survive updates. `docker compose down -v` deletes them.

### Hardening already in place
- Both containers run as a non-root user with a read-only root filesystem (only `/tmp` and the blog's `/data` are writable), all Linux capabilities dropped, and `no-new-privileges`
- Strict Content-Security-Policy (`script-src 'self'`), `X-Frame-Options: DENY`, `nosniff` and a tight Permissions-Policy
- Real client IPs in the logs (`X-Forwarded-For` is trusted from Docker's private ranges)
- `/healthz` endpoint, used by the Docker `HEALTHCHECK`
- Dotfiles are never served, and the website image contains only `public/` and `nginx/`

## Blog

nginx sends `/blog` to a small Python service (`blog/app.py`, standard library only) that puts the posts inside `blog/page.html` and counts views in SQLite.

**To publish a post**, add `blog/posts/<slug>.html` and redeploy. It appears at `/blog/<slug>` and in the list at `/blog`. The file starts with its details in a comment, followed by the article's HTML, without the title:

```html
<!--
title: My post
published: 2026-12-19
updated: 2026-12-19
description: Shown in the list and in link previews.
-->
<p>First paragraph.</p>
```

When you edit a post, change `updated` too. Images go in `public/`. Links inside posts open in a new tab automatically. Every page load counts as a view, except those from known bots.

## Editing notes

- **Copy** lives directly in `index.html`. Every section has the same shape: a `.head` (number, name, title), then a `.split` with a lead paragraph and prose.
- **Palette:** `public/css/palette.css` is the single source of colour. The stylesheet uses its custom properties, and the 3D logo reads them when it loads, so a change there updates the whole site. Files that can't read CSS have the colours baked in: `favicon.svg`, `logo.svg`, `apple-touch-icon.png`, `og.png` and the `theme-color` tag in the HTML. Greys are the machine, `--neon-green` is the living thing. Green is a highlight (`<mark>` on words like *humans* or *life*, the final avatar stage, the hover on contact links), never body text on the light background, where it would be unreadable.
- **Type:** Noto Serif Display, ultra-condensed black, for titles; Helvetica/Arial (system fonts) for body text; JetBrains Mono for labels.
- **3D logo:** sits top right in the header. `js/logo.js` loads `models/logo.stl`, computes smooth normals and draws it as steel lit by a procedural studio, with a faint green bounce from below. It frames itself to fit the canvas at every angle, so resizing `.logo` in `style.css` is enough to make it bigger or smaller. To change the logo, export a new binary STL (a plate lying flat in XY, like the current one) to `public/models/logo.stl`. Speed, easing, tilt and camera are constants at the top of `logo.js`. If you change the logo's shape, also update `public/logo.svg`, `public/favicon.svg` and `apple-touch-icon.png`.
- **Accessibility:** with `prefers-reduced-motion` the logo renders as a still frame. If WebGL or the model is unavailable, the flat SVG logo shows instead. All copy is real text.
