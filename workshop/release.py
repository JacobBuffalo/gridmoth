#!/usr/bin/env python3
"""Gets GridMoth ready to publish.

    python3 workshop/release.py          update sw.js for the current files
    python3 workshop/release.py --check  only report whether sw.js is current

The version is a fingerprint of every file the app needs, so any change gives
a new version and phones pick it up.
"""
import glob
import hashlib
import json
import os
import re
import sys

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

files = sorted(["css/app.css", "data/puzzles.json", "manifest.webmanifest", *glob.glob("js/*.js"), *glob.glob("icons/*.png")])
digest = hashlib.sha256()
for name in ["index.html", *files]:
    with open(name, "rb") as f:
        digest.update(name.encode() + b"\0" + f.read() + b"\0")

with open("sw.js", encoding="utf-8") as f:
    before = f.read()
# The service worker's own code counts too.
digest.update(re.sub(r"const (VERSION|FILES) = .*;", "", before).encode())
version = digest.hexdigest()[:10]

# "./" is the page itself.
after = re.sub(r"const VERSION = .*;", f"const VERSION = '{version}';", before)
after = re.sub(r"const FILES = .*;", lambda _: f"const FILES = {json.dumps(['./', *files])};", after)

if "--check" in sys.argv:
    print("sw.js is current" if after == before else "sw.js is out of date: run python3 workshop/release.py")
    sys.exit(after != before)
with open("sw.js", "w", encoding="utf-8") as f:
    f.write(after)
size = sum(os.path.getsize(n) for n in ["index.html", "sw.js", *files])
print(f"Version {version}: {len(files) + 1} files, {size / 1024:.0f} KB")
