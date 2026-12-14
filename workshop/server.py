#!/usr/bin/env python3
"""Local server for GridMoth. Serves this folder to this Mac only, and lets the
workshop page save the two files it owns.

    python3 workshop/server.py 8750
    http://localhost:8750/            the app
    http://localhost:8750/workshop/   the puzzle workshop
"""
import json
import os
import sys
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8750
CAN_SAVE = {"data/puzzles.json", "workshop/decisions.json"}
MAX_BYTES = 5_000_000


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".webmanifest": "application/manifest+json",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        name = self.path.lstrip("/")
        local = self.headers.get("Host") in (f"localhost:{PORT}", f"127.0.0.1:{PORT}")
        # The custom header stops other websites from posting here unnoticed.
        if not local or self.headers.get("X-GridMoth") != "save":
            return self.send_error(403)
        if name not in CAN_SAVE:
            return self.send_error(404)
        length = int(self.headers.get("Content-Length") or 0)
        if not 0 < length <= MAX_BYTES:
            return self.send_error(413)
        body = self.rfile.read(length)
        try:
            json.loads(body)
        except ValueError:
            return self.send_error(400, "Not JSON")
        target = os.path.join(ROOT, name)
        handle, temp = tempfile.mkstemp(dir=os.path.dirname(target))
        with os.fdopen(handle, "wb") as f:
            f.write(body)
        os.chmod(temp, 0o644)
        os.replace(temp, target)
        self.send_response(204)
        self.end_headers()

    def log_message(self, fmt, *args):
        if args and str(args[1] if len(args) > 1 else "").startswith(("4", "5")):
            super().log_message(fmt, *args)


if __name__ == "__main__":
    print(f"GridMoth on http://localhost:{PORT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
