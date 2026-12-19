"""The blog: serves posts/*.html inside page.html and counts views in SQLite.

Standard library only. nginx proxies /blog here and adds caching and security headers.
"""
import re
import sqlite3
from contextlib import closing
from datetime import date
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from string import Template

HERE = Path(__file__).parent
DB = "/data/blog.db"
PAGE = Template((HERE / "page.html").read_text())
BOTS = re.compile(r"bot|crawl|spider|preview|facebookexternalhit|curl|wget|python", re.I)

# Reading progress, in the right column on desktop. Decorative, so hidden from screen readers.
SYNC = '<aside class="sync" aria-hidden="true"><p class="sync__tip"><i class="dot"></i><b>0%</b></p></aside>'


def load(path):
    """A post is an HTML comment holding "key: value" lines, then the article's HTML."""
    head, body = path.read_text().removeprefix("<!--\n").split("-->\n", 1)
    meta = dict(line.split(": ", 1) for line in head.splitlines())
    body = body.replace("<a ", '<a target="_blank" rel="noopener" ')  # links open in a new tab
    return meta | {"slug": path.stem, "body": body}


POSTS = {p["slug"]: p for p in sorted(
    map(load, (HERE / "posts").glob("*.html")), key=lambda p: p["published"], reverse=True)}


def views(slug, add=0):
    """Add to a post's views and return the total."""
    with closing(sqlite3.connect(DB)) as db, db:
        [(total,)] = db.execute(
            "INSERT INTO views VALUES (?, ?) ON CONFLICT (slug)"
            " DO UPDATE SET total = total + excluded.total RETURNING total", (slug, add))
    return total


def day(iso):
    d = date.fromisoformat(iso)
    return f'<time datetime="{iso}">{d.day} {d:%b %Y}</time>'


def meta_line(post, total):
    return (f'<p class="meta"><span>Published {day(post["published"])}</span>'
            f'<span>Updated {day(post["updated"])}</span>'
            f'<span>{total:,} view{"" if total == 1 else "s"}</span></p>')


def post_page(post, total):
    return PAGE.substitute(
        title=escape(post["title"]), description=escape(post["description"]),
        path=f'/blog/{post["slug"]}', type="article",
        main=f'<article class="post wrap"><header class="head">'
             f'<p class="head__label"><a href="/blog">Blog</a></p>'
             f'<h1 class="head__title">{escape(post["title"])}</h1>{meta_line(post, total)}'
             f'</header><div class="read"><div class="prose">{post["body"]}</div>{SYNC}</div></article>')


def index_page():
    items = "".join(
        f'<li><h2><a href="/blog/{p["slug"]}">{escape(p["title"])}</a></h2>'
        f'{meta_line(p, views(p["slug"]))}<p>{escape(p["description"])}</p></li>'
        for p in POSTS.values())
    return PAGE.substitute(
        title="Blog", description="Notes from the Extended Body laboratory.",
        path="/blog", type="website",
        main=f'<div class="post wrap"><header class="head"><h1 class="head__title">Blog</h1></header>'
             f'<ul class="posts">{items}</ul></div>')


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        slug = self.path.split("?")[0].rstrip("/").removeprefix("/blog").removeprefix("/")
        if not slug:
            page = index_page()
        elif slug in POSTS:
            visit = self.command == "GET" and not BOTS.search(self.headers.get("User-Agent", "bot"))
            page = post_page(POSTS[slug], views(slug, add=int(visit)))
        else:
            return self.send_error(404)
        body = page.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command == "GET":
            self.wfile.write(body)

    do_HEAD = do_GET


if __name__ == "__main__":
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS views (slug TEXT PRIMARY KEY, total INTEGER NOT NULL)")
    ThreadingHTTPServer(("", 8000), Handler).serve_forever()
