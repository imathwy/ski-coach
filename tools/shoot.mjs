// 用法：node tools/shoot.mjs out.png '{"turn":{},"phases":[0,0.25],"views":["front"]}' [更多 out json 对，会并行拍]
import { chromium } from 'playwright-core';
const base = process.env.SHEET_URL ?? 'http://127.0.0.1:5199/ski-coach/tools/sheet.html';
const args = process.argv.slice(2);
const jobs = [];
for (let i = 0; i < args.length; i += 2) jobs.push([args[i], JSON.parse(args[i + 1])]);
const b = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_BIN,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
await Promise.all(jobs.map(async ([out, o]) => {
  const list = Array.isArray(o) ? o : [o];
  const w = Math.max(...list.map((x) => (x.mistakes ? (x.w ?? 200) * 6 + 28 : (x.w ?? 300) * x.phases.length + 4 * (x.phases.length + 1))));
  const p = await b.newPage({ viewport: { width: w, height: 400 } });
  p.on('pageerror', (e) => console.log('PAGEERROR', out, e.message));
  p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', out, m.text()));
  await p.goto(base, { timeout: 15000 });
  await p.waitForFunction(() => window.ready, null, { timeout: 8000 });
  for (const s of list) await p.evaluate((x) => (x.mistakes ? window.mistakes(x.mistakes, x.w ?? 200) : window.sheet(x)), s);
  await p.screenshot({ path: out, fullPage: true });
  await p.close();
}));
await b.close();
