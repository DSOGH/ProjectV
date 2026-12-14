// Real-render screenshots in headless Chrome (SwiftShader WebGL). Usage: node scripts/shots.mjs [WxH ...]
import { chromium } from 'playwright';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.env.SHOT_DIR ?? '/tmp/shots';
const sizes = (process.argv.slice(2).length ? process.argv.slice(2) : ['1280x720']).map((s) => s.split('x').map(Number));
const steps = (process.env.SHOT_STEPS ?? 'menu,buy,live').split(',');
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
for (const [w, h] of sizes) {
  const touch = w < 1000;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${w}x${h} ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${w}x${h} pageerror: ${e.message}`));
  await page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const t0 = Date.now();
  await page.goto('file://' + resolve(root, 'dist/index.html') + '?debug');
  await page.waitForTimeout(2500);
  if (steps.includes('menu')) await page.screenshot({ path: `${out}/menu-${w}x${h}.png` });
  await page.evaluate(() => (document.querySelector('[data-play]'))?.click());
  const t1 = Date.now();
  await page.waitForFunction(() => !!window.__pvGame, null, { timeout: 60000 });
  console.log(`${w}x${h}: match ready ${Date.now() - t1} ms after PLAY`);
  await page.evaluate(() => { const g = window.__pvGame; g.setManual(true); g.advance(1.5); });
  if (steps.includes('buy')) {
    await page.evaluate(() => window.__pvGame.setBuyOpen(true));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/buy-${w}x${h}.png` });
    await page.evaluate(() => { const g = window.__pvGame; g.match.economy.set(g.match.player.id, 9000); g.buy('ironclad'); g.buy('heavy'); g.setBuyOpen(false); });
  }
  if (steps.includes('live')) {
    await page.evaluate(() => { const g = window.__pvGame; g.ready(); g.advance(4); });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/live-${w}x${h}.png` });
    // Look at the closest enemy for a model close-up.
    await page.evaluate(() => {
      const g = window.__pvGame; const m = g.match; const p = m.player;
      const e = m.actors.filter((a) => a.team !== p.team).sort((a, b) => Math.hypot(a.body.x - p.body.x, a.body.z - p.body.z) - Math.hypot(b.body.x - p.body.x, b.body.z - p.body.z))[0];
      const tm = m.actors.find((a) => a.team === p.team && a !== p);
      const t = tm ?? e;
      p.body.x = t.body.x + 2.2; p.body.z = t.body.z - 2.2; p.body.y = t.body.y; p.savePrev();
      g.look(Math.atan2(-(t.body.x - p.body.x), -(t.body.z - p.body.z)), -0.12);
      g.advance(0.05);
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/model-${w}x${h}.png` });
  }
  if (steps.includes('places')) {
    const places = { asite: [-21, -31, -35, -43], bsite: [33, -31, 23, -41], mid: [-1, -15, -3, -29], hall: [19, 1, 29, -17] };
    for (const [name, [x, z, lx, lz]] of Object.entries(places)) {
      await page.evaluate(([x, z, lx, lz]) => {
        const g = window.__pvGame; const p = g.match.player;
        p.body.x = x; p.body.z = z; p.body.y = 0.05; p.body.vx = p.body.vz = 0; p.savePrev();
        g.look(Math.atan2(-(lx - x), -(lz - z)), -0.06);
        g.advance(0.05);
      }, [x, z, lx, lz]);
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${out}/${name}-${w}x${h}.png` });
    }
  }
  await ctx.close();
}
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no console errors');
