#!/usr/bin/env python3
"""Serve the interface in a browser with demo data.

    python3 tools/serve.py            # then open http://localhost:4173/ui/

Pages are sent with the same Content-Security-Policy the desktop app uses (read from
src-tauri/tauri.conf.json), so what works here works there. Nothing is saved or sent.
"""
import http.server
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
with open(os.path.join(ROOT, "src-tauri", "tauri.conf.json"), encoding="utf-8") as f:
    CSP = json.load(f)["app"]["security"]["csp"]


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        if self.path.split("?")[0].endswith((".html", "/")):
            self.send_header("Content-Security-Policy", CSP)
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler) as httpd:
        print(f"Reelwright demo: http://localhost:{PORT}/ui/")
        httpd.serve_forever()
