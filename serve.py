"""Local dev server for Purrgo Pileup.

    python serve.py          -> http://localhost:47322  (opens the game)
    http://localhost:47322/game/?dev   -> all levels unlocked, [ and ] skip levels
    http://localhost:47322/promo/promo.html  -> thumbnails + screenshots

Caching is off so edits show up on refresh. It also accepts PNG uploads
from promo.html into promo/ so thumbnails can be saved straight to disk.
"""
import functools
import http.server
import os
import re
import sys
from urllib.parse import parse_qs, urlparse

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 47322
ROOT = os.path.dirname(os.path.abspath(__file__))


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self.send_response(302)
            self.send_header("Location", "/game/")
            self.end_headers()
            return
        super().do_GET()

    def do_POST(self):
        q = parse_qs(urlparse(self.path).query)
        name = (q.get("name") or [""])[0]
        if not urlparse(self.path).path == "/__save" or not re.fullmatch(r"[a-z0-9\-]+\.png", name):
            self.send_error(400)
            return
        data = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        folder = os.path.join(ROOT, "promo", "screens" if name.startswith("shot") else "")
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, name), "wb") as f:
            f.write(data)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")


http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Handler, directory=ROOT)).serve_forever()
