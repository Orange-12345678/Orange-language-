#!/bin/sh
# Quick check that a built `orange` program works:  sh scripts/smoke-cli.sh path/to/orange
set -eu
bin=$1
dir=$(mktemp -d)
cd "$dir"
"$bin" --version
"$bin" new hello
out=$("$bin" hello.orange)
echo "$out"
echo "$out" | grep -q "Hello from Orange!"
printf 'function f(n)\n  claim n == 0\n    return 0\n  end\n  return f(n - 1)\nend\nWrite(f(4000))\n' > deep.orange
"$bin" deep.orange | grep -qx 0
printf 'canvas(100, 100)\n' > game.orange
ORANGE_NO_BROWSER=1 "$bin" game.orange | grep -q "^window: "
if "$bin" missing.orange 2>/dev/null; then echo "a missing file should fail"; exit 1; fi
if command -v python3 >/dev/null 2>&1 || command -v python >/dev/null 2>&1; then
  "$bin" new hi.orangeplus
  "$bin" hi.orangeplus | grep -q "Python counts 3"
fi
echo "orange works"
