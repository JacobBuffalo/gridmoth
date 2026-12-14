#!/bin/bash
# Redraws a puzzle's black and white squares for a level, from 1 (easiest) to 43,
# and prints it ready to paste into workshop/puzzles/:
#
#   ./workshop/redraw.sh magic/dragon 40
#
# "strays" is how far it strays from the color picture. Under 30 reads well.
# Add a number of tries for a longer search: ./workshop/redraw.sh magic/dragon 40 20
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
exec "$JSC" -m workshop/redraw-one.js -- "$@"
