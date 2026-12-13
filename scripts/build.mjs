// Bundles src/ into one self-contained dist/index.html (inline JS + CSS).
// `three` stays external and is resolved through an import map at runtime.
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const result = await build({
  entryPoints: [resolve(root, 'src/main.tsx')],
  bundle: true,
  write: false,
  format: 'esm',
  target: 'es2020',
  minify: true,
  jsx: 'automatic',
  outdir: resolve(root, 'dist/.tmp'),
  external: ['three'],
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'none',
  logLevel: 'warning',
});

let js = '';
let css = '';
for (const f of result.outputFiles) {
  if (f.path.endsWith('.js')) js += f.text;
  else if (f.path.endsWith('.css')) css += f.text;
}
js = js.replace(/<\/script/gi, '<\\/script');
css = css.replace(/<\/style/gi, '<\\/style');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
<meta name="theme-color" content="#0B1420" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<title>PROJECT V-MOBILE</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&display=swap" />
<script type="importmap">{"imports":{"three":"${THREE_URL}"}}</script>
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<noscript>PROJECT V-MOBILE needs JavaScript.</noscript>
<script type="module">${js}</script>
</body>
</html>
`;
mkdirSync(resolve(root, 'dist'), { recursive: true });
writeFileSync(resolve(root, 'dist/index.html'), html);
console.log(`dist/index.html written (${(html.length / 1024).toFixed(1)} KiB)`);
