// Bundles striker/ (three.js) into the single self-contained page public/games/striker-3d.html
import { build } from 'vite';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import os from 'node:os';

const root = resolve(import.meta.dirname, '..');
const out = resolve(os.tmpdir(), 'striker-build');
await build({
  configFile: false, root: resolve(root, 'striker'), logLevel: 'warn',
  build: {
    outDir: out, emptyOutDir: true, minify: true, target: 'es2022', chunkSizeWarningLimit: 5000,
    lib: { entry: resolve(root, 'striker/striker.js'), formats: ['iife'], name: 'Striker', fileName: () => 'striker.js' },
  },
});
const js = readFileSync(resolve(out, 'striker.js'), 'utf8').replaceAll('</script', '<\\/script');
let html = readFileSync(resolve(root, 'striker/index.html'), 'utf8');
html = html.replace('<script type="module" src="./striker.js"></script>', () => `<script>\n${js}\n</script>`);
const back = `<a id="tg-back" href="../index.html" style="position:fixed;right:6px;bottom:6px;z-index:2147483647;font:12px 'Courier New',monospace;padding:6px 10px;background:#000b;color:#fff;border:1px solid #fff6;border-radius:4px;text-decoration:none;opacity:.6" onmouseover="this.style.opacity=1" onmouseout="this.style.opacity=.6" onclick="if(parent!==window){parent.postMessage('tg-back','*');return false}">&larr; MENU</a>\n`;
const i = html.lastIndexOf('</body>');
html = html.slice(0, i) + back + html.slice(i);
writeFileSync(resolve(root, 'public/games/striker-3d.html'), html);
rmSync(out, { recursive: true, force: true });
console.log('wrote public/games/striker-3d.html', Math.round(html.length / 1024), 'KB');
