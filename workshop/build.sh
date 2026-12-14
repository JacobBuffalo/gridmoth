#!/bin/bash
# Builds data/puzzles.json from the files in workshop/puzzles/, then checks it.
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
new=$(mktemp)
if ! "$JSC" -m workshop/build.js > "$new"; then cat "$new"; rm "$new"; exit 1; fi
mv "$new" data/puzzles.json && chmod 644 data/puzzles.json
./tests/run.sh
