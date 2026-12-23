// Bundles drift/ (three.js) into the single self-contained page public/games/drift-world.html
import { build } from 'vite';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import os from 'node:os';

const root = resolve(import.meta.dirname, '..');
const out = resolve(os.tmpdir(), 'drift-build');
await build({
  configFile: false, root: resolve(root, "drift"), logLevel: 'warn',
  build: {
    outDir: out, emptyOutDir: true, minify: true, target: 'es2022', chunkSizeWarningLimit: 5000,
    lib: { entry: resolve(root, 'drift/drift.js'), formats: ['iife'], name: "Drift", fileName: () => 'drift.js' },
  },
});
const js = readFileSync(resolve(out, 'drift.js'), 'utf8').replaceAll('</script', '<\\/script');
let html = readFileSync(resolve(root, 'drift/index.html'), 'utf8');
html = html.replace('<script type="module" src="./drift.js"></script>', () => `<script>\n${js}\n</script>`);
const back = `<a id="tg-back" href="../index.html" style="position:fixed;right:6px;bottom:6px;z-index:2147483647;font:12px 'Courier New',monospace;padding:6px 10px;background:#000b;color:#fff;border:1px solid #fff6;border-radius:4px;text-decoration:none;opacity:.6" onmouseover="this.style.opacity=1" onmouseout="this.style.opacity=.6" onclick="if(parent!==window){parent.postMessage('tg-back','*');return false}">&larr; MENU</a>\n`;
const i = html.lastIndexOf('</body>');
html = html.slice(0, i) + back + html.slice(i);
writeFileSync(resolve(root, 'public/games/drift-world.html'), html);
rmSync(out, { recursive: true, force: true });
console.log('wrote public/games/drift-world.html', Math.round(html.length / 1024), 'KB');
