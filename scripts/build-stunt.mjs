// Bundles stunt/ (three.js) into the single self-contained page public/games/stunt-bike-race.html
import { build } from 'vite';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import os from 'node:os';

const root = resolve(import.meta.dirname, '..');
const out = resolve(os.tmpdir(), 'stunt-build');
await build({
  configFile: false, root: resolve(root, 'stunt'), logLevel: 'warn',
  build: {
    outDir: out, emptyOutDir: true, minify: true, target: 'es2022', chunkSizeWarningLimit: 5000,
    lib: { entry: resolve(root, 'stunt/stunt.js'), formats: ['iife'], name: 'StuntBike', fileName: () => 'stunt.js' },
  },
});
const js = readFileSync(resolve(out, 'stunt.js'), 'utf8').replaceAll('</script', '<\\/script');
let html = readFileSync(resolve(root, 'stunt/index.html'), 'utf8');
html = html.replace('<script type="module" src="./stunt.js"></script>', () => `<script>\n${js}\n</script>`);
const back = `<a id="tg-back" href="../index.html" style="position:fixed;left:50%;transform:translateX(-50%);bottom:6px;z-index:2147483647;font:12px 'Courier New',monospace;padding:6px 10px;background:#000b;color:#fff;border:1px solid #fff6;border-radius:4px;text-decoration:none;opacity:.6" onmouseover="this.style.opacity=1" onmouseout="this.style.opacity=.6" onclick="if(parent!==window){parent.postMessage('tg-back','*');return false}">&larr; MENU</a>\n`;
const i = html.lastIndexOf('</body>');
html = html.slice(0, i) + back + html.slice(i);
writeFileSync(resolve(root, 'public/games/stunt-bike-race.html'), html);
rmSync(out, { recursive: true, force: true });
console.log('wrote public/games/stunt-bike-race.html', Math.round(html.length / 1024), 'KB');
