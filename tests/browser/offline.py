#!/usr/bin/env python3
"""Checks that GridMoth works with no connection, and notices new versions.

Works on a temporary copy of the app, in a Chrome with its own empty profile,
so neither the project nor anyone's real browser is touched.
"""
import base64
import json
import os
import re
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PORT = 8763
QUIET = {"stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL}


class Page:
    """Just enough of Chrome's remote control to load a page and run code in it."""

    def __init__(self, port, path):
        self.socket = socket.create_connection(("127.0.0.1", int(port)), timeout=90)
        key = base64.b64encode(os.urandom(16)).decode()
        self.socket.sendall((
            f"GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nUpgrade: websocket\r\n"
            f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        reply = b""
        while b"\r\n\r\n" not in reply:
            reply += self.socket.recv(1)
        self.count = 0
        self.session = None

    def _read(self, n):
        data = b""
        while len(data) < n:
            part = self.socket.recv(n - len(data))
            if not part:
                raise ConnectionError("Chrome closed the connection")
            data += part
        return data

    def _receive(self):
        message = b""
        while True:
            first, second = self._read(2)
            length = second & 127
            if length == 126:
                length = struct.unpack(">H", self._read(2))[0]
            elif length == 127:
                length = struct.unpack(">Q", self._read(8))[0]
            data = self._read(length)
            if first & 15 in (0, 1, 2):
                message += data
                if first & 128:
                    return json.loads(message)

    def call(self, method, **params):
        self.count += 1
        request = {"id": self.count, "method": method, "params": params}
        if self.session:
            request["sessionId"] = self.session
        data = json.dumps(request).encode()
        size = len(data)
        head = b"\x81" + (bytes([128 | size]) if size < 126
                          else bytes([254]) + struct.pack(">H", size) if size < 65536
                          else bytes([255]) + struct.pack(">Q", size))
        mask = os.urandom(4)
        self.socket.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))
        while True:
            reply = self._receive()
            if reply.get("id") == self.count:
                if "error" in reply:
                    raise RuntimeError(f"{method}: {reply['error']}")
                return reply["result"]

    def open(self, url):
        target = self.call("Target.createTarget", url=url)["targetId"]
        self.session = self.call("Target.attachToTarget", targetId=target, flatten=True)["sessionId"]

    def run(self, code):
        result = self.call("Runtime.evaluate", expression=f"(async () => {{{code}}})()",
                           awaitPromise=True, returnByValue=True)
        if "exceptionDetails" in result:
            raise RuntimeError(result["exceptionDetails"]["exception"].get("description", "page error"))
        return result["result"].get("value")


def check(what, passed, detail=""):
    print(f"  {'ok   ' if passed else 'FAIL '} {what}{f': {detail}' if detail else ''}")
    if not passed:
        raise SystemExit(1)


def main():
    if not os.path.exists(CHROME):
        print("  skipped: Google Chrome isn't installed")
        return
    work = tempfile.mkdtemp()
    site = os.path.join(work, "site")
    profile = os.path.join(work, "profile")
    shutil.copytree(ROOT, site, ignore=shutil.ignore_patterns("art", ".git"))
    subprocess.run([sys.executable, f"{site}/workshop/release.py"], check=True, **QUIET)
    running = []

    def serve():
        server = subprocess.Popen([sys.executable, f"{site}/workshop/server.py", str(PORT)], **QUIET)
        running.append(server)
        for _ in range(50):
            try:
                urllib.request.urlopen(f"http://localhost:{PORT}/sw.js", timeout=1).read()
                return server
            except OSError:
                time.sleep(0.1)
        raise SystemExit("The test server didn't start")

    try:
        server = serve()
        running.append(subprocess.Popen([
            CHROME, "--headless=new", "--remote-debugging-port=0", f"--user-data-dir={profile}",
            "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync",
            "--window-size=393,852", "about:blank"], **QUIET))
        port_file = os.path.join(profile, "DevToolsActivePort")
        for _ in range(200):
            if os.path.exists(port_file) and len(open(port_file).read().split()) == 2:
                break
            time.sleep(0.1)
        page = Page(*open(port_file).read().split())
        page.open(f"http://localhost:{PORT}/?offline")
        time.sleep(2)
        saved = page.run("""await navigator.serviceWorker.ready;
            for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 100));
            const [name] = await caches.keys(); return (await (await caches.open(name)).keys()).length""")
        wanted = len(json.loads(re.search(r"const FILES = (.*);", open(f"{site}/sw.js").read()).group(1)))
        check("saved for offline use", saved == wanted, f"{saved} files")

        server.kill()
        server.wait()
        check("server is really off", page.run("return fetch('/workshop/index.html').then(() => false, () => true)"))
        page.call("Page.reload")
        time.sleep(2)
        with open(f"{site}/data/puzzles.json") as f:
            categories = len(json.load(f)["categories"])
        check("opens offline", page.run("return document.querySelectorAll('.category').length") == categories)
        check("plays offline", True, page.run(open(f"{HERE}/play.js").read()))
        count = "return document.querySelector('.masthead p').textContent"
        solved = page.run(count)

        with open(f"{site}/css/app.css", "a") as f:
            f.write("\n/* a new version */\n")
        subprocess.run([sys.executable, f"{site}/workshop/release.py"], check=True, **QUIET)
        serve()
        page.call("Page.reload")
        time.sleep(3)
        check("notices a new version", page.run("return Boolean(document.querySelector('.update'))"))
        page.run("document.querySelector('.update').click()")
        time.sleep(2)
        check("updates", page.run("return (await (await fetch('css/app.css')).text()).includes('a new version')"))
        check("keeps progress through the update", page.run(count) == solved, solved)
    finally:
        for process in running:
            process.terminate()
            try:
                process.wait(5)
            except subprocess.TimeoutExpired:
                process.kill()
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
