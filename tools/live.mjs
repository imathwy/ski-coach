// 发布以后在真实地址上验收：node tools/live.mjs [地址]
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'https://imathwy.github.io/ski-coach/';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const b = await chromium.launch({ ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' }), args });
const out = [];
const add = (to) => (name, pass, more = '') => to.push([pass, name, more]);
const ok = add(out);

/* 地址、状态码、分享信息 */
const get = (path) => fetch(url + path, { redirect: 'follow' });
const pages = [['', 200], ['s/stork/', 200], ['d/cradle/', 200], ['d/cradle', 200], ['moves/', 200], ['d/hop-turn/', 200], ['posters/hop-turn.webp', 200], ['voice/f/stork.mp3', 200], ['voice/m/stork.mp3', 200], ['go/cradle/', 200], ['fix/tails-wash/', 200], ['about/', 200], ['sw.js', 200], ['manifest.webmanifest', 200], ['share.jpg', 200], ['share-en.jpg', 200], ['sitemap.xml', 200], ['没有这一页/', 404], ['en/', 200], ['en/d/cradle/', 200], ['en/go/stork/', 200], ['en/voice/f/stork.mp3', 200], ['en/voice/m/stork.mp3', 200], ['en/sw.js', 200], ['en/manifest.webmanifest', 200], ['en/nowhere/', 404]];
const got = await Promise.all(pages.map(([path]) => get(path)));
pages.forEach(([path, want], i) => ok(`/${path}`, got[i].status === want, `${got[i].status} ${got[i].headers.get('content-type')}`));
const html = await (await get('d/cradle/')).text();
ok('分享信息指向正式地址', html.includes(`<meta property="og:url" content="${url}d/cradle/"`) && html.includes(`${url}share.jpg`));
const english = await (await get('en/d/cradle/')).text();
ok('英文版的分享信息', english.includes(`<meta property="og:url" content="${url}en/d/cradle/"`) && english.includes(`${url}share-en.jpg`) && english.includes('<html lang="en">'));

/* 手机和桌面：3D 能出来，没有报错；断网以后还能打开没看过的页 */
async function visit(name, viewport, mobile) {
  const lines = [];
  const ok = add(lines);
  const ctx = await b.newContext({ viewport, isMobile: mobile, hasTouch: mobile, locale: 'zh-CN' });
  const p = await ctx.newPage();
  const errors = [];
  let off = false;
  const offline = async (on) => {
    off = on;
    await ctx.setOffline(on);
  };
  p.on('console', (m) => {
    if (!['error', 'warning'].includes(m.type()) || /GPU stall|GL Driver Message/i.test(m.text())) return;
    // 断网那一刻，别的动作的声音可能正下到一半，下不来是应该的
    if (off && m.location().url.includes('/voice/')) return;
    errors.push(`${m.text()} ${m.location().url}`);
  });
  p.on('pageerror', (e) => errors.push(String(e)));
  const t = Date.now();
  await p.goto(url);
  await p.waitForSelector('.viewer.is-ready', { timeout: 60_000 });
  ok(`${name}：首页 3D`, true, `${Date.now() - t} ms`);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `.work/shots/live-${mobile ? 'm' : 'd'}.png` });
  await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60_000 });
  await offline(true);
  await p.goto(`${url}d/gs-carve/`);
  await p.waitForSelector('.viewer.is-ready', { timeout: 30_000 });
  ok(`${name}：断网打开没看过的练习`, (await p.locator('h1').innerText()) === '大弯刻滑');
  await p.goto(`${url}s/stork/#tap`);
  await p.waitForSelector('#tap.on');
  await p.waitForSelector('.viewer.is-ready', { timeout: 30_000 });
  ok(`${name}：断网打开更多动作`, /内脚点雪/.test((await p.locator('.viewer canvas').getAttribute('aria-label')) ?? ''));
  await offline(false);
  // 打开语音，当场念一句；断了网，滑的时候照样念
  await p.goto(`${url}go/stork/`);
  const hear = (what) => p.waitForFunction((old) => window.player && window.player.src !== old && window.player.currentTime > 0.3, what ?? '').then(() => p.evaluate(() => window.player.src));
  await p.evaluate(() => {
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      window.player = this;
      return play.call(this);
    };
  });
  await p.locator('.switch input').check();
  const sample = await hear();
  await offline(true);
  await p.locator('.go-foot .go-main').last().click();
  await p.locator('.go-ready .go-main').click();
  ok(`${name}：语音试听、断网念要点`, (await hear(sample)) !== sample);
  await offline(false);
  await p.goto(`${url}about/`);
  const version = await p.locator('.foot span').innerText();
  // 换成英文版，再断网打开一页没看过的
  await p.click('.top .lang');
  await p.waitForFunction(() => document.documentElement.lang === 'en' && location.pathname.endsWith('/en/about/'));
  for (let i = 0; i < 300 && !(await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).some((r) => r.scope.endsWith('/en/') && r.active?.state === 'activated'))); i++) await p.waitForTimeout(200);
  await offline(true);
  await p.goto(`${url}en/d/gs-carve/`);
  await p.waitForSelector('.viewer.is-ready', { timeout: 30_000 });
  ok(`${name}：换成英文版，断网也能开`, (await p.locator('h1').innerText()) === 'Long carved turns');
  await offline(false);
  ok(`${name}：没有报错`, errors.length === 0, `${version}${errors.length ? ` ${errors.join(' | ').slice(0, 300)}` : ''}`);
  await ctx.close();
  return lines;
}
/* 有的 App 把链接里的 # 写成 %23：要靠 GitHub 给的 404 页改回来 */
async function repair(page) {
  const p = await (await b.newContext()).newPage();
  await p.goto(`${url}${page}%23install`);
  const pass = await p.waitForURL(`${url}${page}#install`, { timeout: 15_000 }).then(() => p.waitForSelector('#install'), () => null);
  ok(`/${page}%23install 改回 #install`, !!pass, p.url());
  await p.context().close();
}
const both = [['手机', { width: 390, height: 844 }, true], ['桌面', { width: 1440, height: 900 }, false]];
const [phone, desktop] = await Promise.all([...both.map((one) => visit(...one)), repair('about/'), repair('en/about/')]);
out.push(...phone, ...desktop);
await b.close();
for (const [pass, name, more] of out) console.log(pass ? '✔' : '✖', name, more);
if (out.some(([pass]) => !pass)) process.exit(1);
