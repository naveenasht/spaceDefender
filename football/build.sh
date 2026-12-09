#!/bin/sh
# Builds football/index.html as one self-contained file (three.js inlined, works from file://).
# Needs: npm i three esbuild  (anywhere) — set THREE_DIR to that folder, default ./
set -e
cd "$(dirname "$0")"
THREE_DIR="${THREE_DIR:-.}"
echo "import * as T from 'three'; globalThis.THREE = T;" > "$THREE_DIR/entry.tmp.js"
(cd "$THREE_DIR" && npx esbuild entry.tmp.js --bundle --minify --format=iife --outfile=three.bundle.tmp.js --log-level=error)
python3 - "$THREE_DIR/three.bundle.tmp.js" <<'PY'
import sys
t=open(sys.argv[1]).read()
g=open('game.js').read()
h=open('template.html').read()
out=h.replace('/*THREE*/','<script>\n'+t+'\n</script>').replace('/*GAME*/','<script>\n'+g+'\n</script>')
open('index.html','w').write(out)
PY
rm -f "$THREE_DIR/entry.tmp.js" "$THREE_DIR/three.bundle.tmp.js"
