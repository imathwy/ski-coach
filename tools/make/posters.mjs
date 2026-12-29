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
/** 一张张领活干，开几页就同时画几张。只画点名的：node tools/make/posters.mjs 网址 编号 编号… */
const only = process.argv.slice(3);
const jobs = [...ids.drills.map((id) => [id, 'drill', id]), ...ids.levels.map((id) => [`stage-${id}`, 'level', id])].filter(([name]) => !only.length || only.includes(name));
const total = jobs.length;
const work = async (p) => {
  for (let j; (j = jobs.shift()); ) save(j[0], await p.evaluate(([fn, id]) => window[fn](id), j.slice(1)));
};
await Promise.all([work(first), ...Array.from({ length: Math.min(5, total - 1) }, async () => work(await open()))]);
await b.close();
console.log(`${total} 张，共 ${(bytes / 1024).toFixed(0)} KB`);
