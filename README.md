# Extended Body: website

## Preview locally

```sh
docker build -t extended-body-website .
docker run --rm -p 8080:8080 extended-body-website
# open http://localhost:8080
```

Or without Docker: `python3 -m http.server -d public 8080`. You need a server because the JS is ES modules, which won't load from `file://`.

## Deploy on the VPS (nginx-proxy-manager)

nginx-proxy-manager (NPM) runs on the host network, so it can't reach containers by name. The site publishes its port on the host's loopback only (`127.0.0.1:8080`), and NPM forwards there. Nothing is exposed on the public interface.

1. **Start the site:**
   ```sh
   git clone <this repo> extended-body-website && cd extended-body-website
   ss -ltn | grep :8080          # if anything is already on 8080: cp .env.example .env and set HOST_PORT
   docker compose up -d --build
   docker compose ps             # should show (healthy) after a few seconds
   curl -sI http://127.0.0.1:8080/ | head -1   # HTTP/1.1 200 OK
   ```
2. **Add a Proxy Host in NPM:**
   - Domain: `extendedbody.com` (add `www.extendedbody.com` too if you want it)
   - Scheme: `http`, Forward Hostname: `127.0.0.1`, Forward Port: `8080` (or your `HOST_PORT`)
   - Turn on *Block Common Exploits*
   - SSL tab: request a Let's Encrypt certificate, then turn on *Force SSL*, *HTTP/2* and *HSTS*

**To update:** `git pull && docker compose up -d --build`. HTML, CSS and JS revalidate on every request (ETag), so visitors get the new version right away.

### Hardening already in place
- Runs as a non-root user with a read-only root filesystem (only `/tmp` is writable), all Linux capabilities dropped, and `no-new-privileges`
- Strict Content-Security-Policy (`script-src 'self'`), `X-Frame-Options: DENY`, `nosniff` and a tight Permissions-Policy
- Real client IPs in the logs (`X-Forwarded-For` is trusted from Docker's private ranges)
- `/healthz` endpoint, used by the Docker `HEALTHCHECK`
- Dotfiles are never served, and the image contains only `public/` and `nginx/`

## Editing notes

- **Copy** lives directly in `index.html`. Every section has the same shape: a `.head` (number, name, title), then a `.split` with a lead paragraph and prose.
- **Palette:** `public/css/palette.css` is the single source of colour. The stylesheet uses its custom properties, and the 3D logo reads them when it loads, so a change there updates the whole site. Files that can't read CSS have the colours baked in: `favicon.svg`, `logo.svg`, `apple-touch-icon.png`, `og.png` and the `theme-color` tag in the HTML. Greys are the machine, `--neon-green` is the living thing. Green is a highlight (`<mark>` on words like *humans* or *life*, the final avatar stage, the hover on contact links), never body text on the light background, where it would be unreadable.
- **Type:** Noto Serif Display, ultra-condensed black, for titles; Helvetica/Arial (system fonts) for body text; JetBrains Mono for labels.
- **3D logo:** sits top right in the header. `js/logo.js` loads `models/logo.stl`, computes smooth normals and draws it as steel lit by a procedural studio, with a faint green bounce from below. It frames itself to fit the canvas at every angle, so resizing `.logo` in `style.css` is enough to make it bigger or smaller. To change the logo, export a new binary STL (a plate lying flat in XY, like the current one) to `public/models/logo.stl`. Speed, easing, tilt and camera are constants at the top of `logo.js`. If you change the logo's shape, also update `public/logo.svg`, `public/favicon.svg` and `apple-touch-icon.png`.
- **Accessibility:** with `prefers-reduced-motion` the logo renders as a still frame. If WebGL or the model is unavailable, the flat SVG logo shows instead. All copy is real text.
