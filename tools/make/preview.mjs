// 生成 README 里的预览图：docs/preview.webp 是中文版，docs/preview-en.webp 是英文版。先 npm run build
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { serve } from '../../scripts/serve.mjs';

const site = await serve();
const b = await chromium.launch({ ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const shot = async (path, act) => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true })).newPage();
  await p.goto(site.url + path);
  await p.waitForSelector('.viewer.is-ready, .go');
  await act?.(p);
  const png = await p.screenshot();
  await p.close();
  return png.toString('base64');
};
/** 停在弯中，画面每次都一样 */
const pause = (at) => async (p) => {
  await p.locator('.rail input').evaluate((el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, at);
  await p.waitForTimeout(900);
};
/** 一种语言的五张画面拼成一张图。at：这种语言在网站的哪个目录下 */
async function preview(at, file) {
  const shots = await Promise.all([
    shot(at, async (p) => {
      await p.click('.levels-names button:nth-child(4)');
      await p.waitForTimeout(1600);
    }),
    shot(`${at}s/stork/`, async (p) => {
      await p.click('#stork-3 .run-name');
      await pause(260)(p);
    }),
    shot(`${at}s/stork/`, async (p) => {
      await p.click('#tab-more');
      await p.click('#stork-bar .extra-name');
      await pause(260)(p);
    }),
    shot(`${at}d/stork/`, async (p) => {
      await p.click('#tab-wrong');
      await pause(240)(p);
    }),
    shot(`${at}go/stork/`, (p) => p.click('.go-main')),
  ]);
  const page = await (await b.newContext({ viewport: { width: 1720, height: 772 }, deviceScaleFactor: 1 })).newPage();
  await page.setContent(
    `<body style="margin:0;background:#C5D6E1"><div style="display:flex;gap:20px;padding:20px">${shots.map((s) => `<img style="width:320px;border-radius:18px;display:block" src="data:image/png;base64,${s}">`).join('')}</div>`,
  );
  await page.waitForTimeout(200);
  // 用画布转成 WebP，比 PNG 小得多
  const png = (await page.screenshot({ clip: { x: 0, y: 0, width: 1720, height: 732 } })).toString('base64');
  const webp = await page.evaluate(async (d) => {
    const img = new Image();
    img.src = `data:image/png;base64,${d}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.86);
  }, png);
  await page.close();
  writeFileSync(file, Buffer.from(webp.split(',')[1], 'base64'));
}

mkdirSync('docs', { recursive: true });
await preview('', 'docs/preview.webp');
await preview('en/', 'docs/preview-en.webp');
await b.close();
site.close();
