// Headless smoke test. three.js cannot be downloaded in this sandbox, so the CDN URL is
// served a Proxy-based stand-in that accepts any scene-graph call. This exercises the whole
// app (React UI, sim, bots, HUD, audio, input) but NOT real WebGL rendering.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const shim = readFileSync(resolve(root, 'src/types/three-shim.d.ts'), 'utf8');
const names = [...shim.matchAll(/export (?:class|const) (\w+)/g)].map((m) => m[1]);
const mock = `
const store = new WeakMap();
function make() {
  const fn = function () {};
  const own = {};
  const p = new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === 'then') return undefined;
      if (k === Symbol.iterator) return function* () {};
      if (k in own) return own[k];
      if (k === 'domElement') { const c = document.createElement('canvas'); own[k] = c; return c; }
      if (k === 'getContext') return () => null;
      const v = make(); own[k] = v; return v;
    },
    set(t, k, v) { own[k] = v; return true; },
    apply() { return make(); },
    construct() { return make(); },
  });
  return p;
}
${names.map((n) => `export const ${n} = make();`).join('\n')}
`;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.route('**/three.module.js', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: mock }));
await page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.goto('file://' + resolve(root, 'dist/index.html'));
await page.waitForTimeout(800);
await page.screenshot({ path: resolve('/tmp', 'smoke-menu.png') });
await page.click('text=Play >> nth=-1');
await page.waitForTimeout(1500);
await page.keyboard.press('KeyB');
await page.waitForTimeout(300);
await page.click('text=Ironclad');
await page.waitForTimeout(200);
await page.screenshot({ path: resolve('/tmp', 'smoke-buy.png') });
await page.click('text=Close');
await page.click('text=Ready');
await page.waitForTimeout(3000);
await page.keyboard.down('Tab');
await page.waitForTimeout(200);
await page.screenshot({ path: resolve('/tmp', 'smoke-match.png') });
const hud = await page.evaluate(() => document.querySelector('.clock')?.textContent);
console.log('clock:', hud);
console.log('errors:', errors.length ? errors.join('\n') : 'none');
await browser.close();
