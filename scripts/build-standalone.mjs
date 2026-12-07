// Builds drive.html into one self-contained file: standalone/drive-sim.html
import { build } from 'vite';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'dist-standalone');
await build({
  configFile: false,
  root,
  logLevel: 'warn',
  build: {
    outDir: out,
    emptyOutDir: true,
    modulePreload: false,
    chunkSizeWarningLimit: 5000,
    rollupOptions: { input: resolve(root, 'drive.html'), output: { codeSplitting: false } },
  },
});

let html = readFileSync(resolve(out, 'drive.html'), 'utf8');
const scripts = [...html.matchAll(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g)];
if (scripts.length !== 1) throw new Error(`expected 1 module script, found ${scripts.length}`);
const js = readFileSync(resolve(out, '.' + scripts[0][1]), 'utf8').replaceAll('</script', '<\\/script');
html = html.replace(scripts[0][0], '').replace(/<link rel="modulepreload"[^>]*>/g, '');
html = html.replace('</body>', () => `<script type="module">${js}</script></body>`);
if (/(src|href)="\/?assets\//.test(html)) throw new Error('external asset reference left in output');
mkdirSync(resolve(root, 'standalone'), { recursive: true });
writeFileSync(resolve(root, 'standalone/drive-sim.html'), html);
rmSync(out, { recursive: true, force: true });
console.log('wrote standalone/drive-sim.html', html.length, 'bytes');
