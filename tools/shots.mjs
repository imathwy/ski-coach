// 批量截图：node tools/shots.mjs 输出目录 '[{"path":"d/cradle/","w":390,"h":844,"name":"x","do":"js","full":true}]'
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const [dir, spec, base = 'http://127.0.0.1:5199/ski-coach/'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_BIN, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await Promise.all(
  JSON.parse(spec).map(async ({ path = '', w = 390, h = 844, name, steps = [], full = false, wait = 900, touch = w < 800, store }) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 800 ? 2 : 1, hasTouch: touch, isMobile: touch, locale: 'zh-CN' });
    if (store) await c.addInitScript((s) => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))), store);
    const p = await c.newPage();
    const errs = [];
    p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && errs.push(m.text()));
    p.on('pageerror', (e) => errs.push(String(e)));
    try {
      await p.goto(base + path, { timeout: 30000 });
      await p.waitForSelector('.viewer.is-ready, .go, .fix, .about, .missing', { timeout: 25000 });
      for (const s of steps) {
        if (s.click) await p.click(s.click);
        if (s.eval) await p.evaluate(s.eval);
        if (s.key) await p.keyboard.press(s.key);
        if (s.hold) { const e = await p.locator(s.hold).boundingBox(); await p.mouse.move(e.x + 20, e.y + 20); await p.mouse.down(); await p.waitForTimeout(1100); await p.mouse.up(); }
        await p.waitForTimeout(s.wait ?? 250);
      }
      await p.waitForTimeout(wait);
      await p.screenshot({ path: `${dir}/${name}.png`, fullPage: full });
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      console.log(name, over > 0 ? `横向溢出 ${over}px` : 'ok', errs.length ? errs.slice(0, 4) : '');
    } catch (e) {
      console.log(name, 'FAIL', String(e).slice(0, 300), errs.slice(0, 4));
    }
    await c.close();
  }),
);
await b.close();
