// 生成 public/posters/*.webp。需要先起开发服务器：npm run dev -- --port 5199
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const url = `${process.argv[2] ?? 'http://127.0.0.1:5199/ski-coach/'}tools/make/poster.html`;
const b = await chromium.launch({ executablePath: process.env.CHROME_BIN, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
mkdirSync('public/posters', { recursive: true });
let bytes = 0;
const save = (name, data) => {
  const buf = Buffer.from(data.split(',')[1], 'base64');
  bytes += buf.length;
  writeFileSync(`public/posters/${name}.webp`, buf);
};
const open = async () => {
  const p = await b.newPage({ viewport: { width: 1200, height: 750 } });
  await p.goto(url);
  await p.waitForFunction(() => window.ids);
  return p;
};
const first = await open();
const ids = await first.evaluate(() => window.ids);
const half = Math.ceil(ids.drills.length / 2);
await Promise.all([
  (async () => {
    for (const id of ids.drills.slice(0, half)) save(id, await first.evaluate((i) => window.drill(i), id));
  })(),
  (async () => {
    const p = await open();
    for (const id of ids.drills.slice(half)) save(id, await p.evaluate((i) => window.drill(i), id));
  })(),
  (async () => {
    const p = await open();
    for (const id of ids.levels) save(`stage-${id}`, await p.evaluate((i) => window.level(i), id));
  })(),
]);
await b.close();
console.log(`${ids.drills.length + ids.levels.length} 张，共 ${(bytes / 1024).toFixed(0)} KB`);
