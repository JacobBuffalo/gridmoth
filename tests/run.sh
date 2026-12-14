#!/bin/bash
# Runs every test with the JavaScript engine that ships with macOS.
# Nothing to install: ./tests/run.sh
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
status=0
for t in tests/*.test.js; do
  echo "$t"
  "$JSC" -m "$t" || status=1
done
[ $status -eq 0 ] && echo "All tests passed" || echo "Some tests failed"
exit $status
