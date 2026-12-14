#!/bin/bash
# Plays the real app two ways, with nothing to install:
#   1. in WebKit, the engine iPhones use
#   2. offline, in a throwaway Chrome with its own empty profile (needs Chrome)
# Pictures of each step are left in a temporary folder.
cd "$(dirname "$0")/.." || exit 1
PORT=8762
out=$(mktemp -d)
status=0
/usr/bin/python3 workshop/server.py $PORT >/dev/null 2>&1 &
server=$!
trap 'kill $server 2>/dev/null' EXIT
sleep 1

swiftc -O -parse-as-library tests/browser/webkit.swift -o "$out/webkit" || exit 1
for size in "393 759" "375 647"; do
  echo "WebKit at ${size/ /×}"
  mkdir -p "$out/${size/ /x}"
  "$out/webkit" $size "http://localhost:$PORT/" tests/browser/steps.js "$out/${size/ /x}" || status=1
done
echo "Offline"
/usr/bin/python3 tests/browser/offline.py || status=1
echo "Pictures: $out"
[ $status -eq 0 ] && echo "Browser checks passed" || echo "Browser checks FAILED"
exit $status
