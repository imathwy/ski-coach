// 生成 public/ 下的图标和分享图。需要先起开发服务器
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const url = `${process.argv[2] ?? 'http://127.0.0.1:5199/ski-coach/'}tools/make/art.html`;
const b = await chromium.launch({ executablePath: process.env.CHROME_BIN, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto(url);
await p.waitForFunction(() => window.icon);
writeFileSync('public/icon.svg', await p.evaluate(() => window.icon(64, 0.12, 0.2)));
for (const [name, size, inset, radius] of [['icon-192', 192, 0.12, 0.2], ['icon-512', 512, 0.12, 0.2], ['icon-maskable', 512, 0.22, 0], ['apple-touch-icon', 180, 0.15, 0]]) {
  const svg = await p.evaluate(([s, i, r]) => window.icon(s, i, r), [size, inset, radius]);
  const q = await b.newPage({ viewport: { width: size, height: size } });
  await q.setContent(`<body style="margin:0;background:transparent">${svg.replace('<svg', '<svg style="display:block"')}</body>`);
  await q.screenshot({ path: `public/${name}.png`, omitBackground: true });
  await q.close();
}
await p.evaluate(() => window.og());
await p.waitForTimeout(400);
await p.screenshot({ path: 'public/share.jpg', type: 'jpeg', quality: 86 });
await b.close();
