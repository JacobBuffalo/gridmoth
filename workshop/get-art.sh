#!/bin/bash
# Downloads the Twemoji pictures listed in art/index.json (about 1.4 MB), at the
# exact version the puzzles were made from.
cd "$(dirname "$0")/art" || exit 1
/usr/bin/python3 -c '
import json, os
index = json.load(open("index.json"))
for a in index["art"]:
    if not os.path.exists(a["code"] + ".svg"):
        print(a["code"], "https://raw.githubusercontent.com/jdecked/twemoji/%s/assets/svg/%s.svg" % (index["commit"], a["code"]))
' | xargs -P 8 -L 1 sh -c 'curl -sf --retry 2 -o "$0.svg" "$1" || echo "missed $0"'
echo "$(ls ./*.svg | wc -l | tr -d " ") pictures"
