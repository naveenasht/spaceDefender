#!/usr/bin/env bash
# Builds flight/ into the single-file flight-simulator.html (three.js + game inlined).
set -e
cd "$(dirname "$0")"
OUT=${TMPDIR:-/tmp}/flight-build
cat > vite.flight.tmp.mjs <<CFG
import { defineConfig } from "vite";
export default defineConfig({
  root: "$PWD/flight", logLevel: "warn",
  build: { outDir: "$OUT", emptyOutDir: true, minify: true, target: "es2022",
    lib: { entry: "flight.js", formats: ["iife"], name: "FlightSim", fileName: () => "flight.js" } },
});
CFG
npx vite build -c vite.flight.tmp.mjs; rm -f vite.flight.tmp.mjs
python3 - "$OUT/flight.js" <<'PY'
import sys
js=open(sys.argv[1]).read().replace('</script','<\\/script')
h=open('flight/index.html').read().replace('<script type="module" src="./flight.js"></script>','<script>\n'+js+'\n</script>')
open('flight-simulator.html','w').write(h)
PY
