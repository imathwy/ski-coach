// 截一张页面：node tools/page.mjs <url|file> out.png [宽] [高] [full]
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
const [target, out, w = '1240', h = '900', full = 'full'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME_BIN, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
await p.goto(/^https?:/.test(target) ? target : 'file://' + resolve(target));
await p.screenshot({ path: out, fullPage: full === 'full' });
await b.close();
