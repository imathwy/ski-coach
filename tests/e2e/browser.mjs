/** 端到端测试共用：本地服务器、浏览器、报错收集 */
import { after, before } from 'node:test';
import { chromium, webkit } from 'playwright-core';
import { serve } from '../../scripts/serve.mjs';

const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
/** 测哪种语言的网站。英文的在 -en 结尾的文件里 */
export const EN = process.env.E2E_LANG === 'en';
export const t = (zh, en) => (EN ? en : zh);
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: t('zh-CN', 'en-US') };

/** E2E_BROWSER=webkit 换成 Safari 的内核，先装好：npx playwright-core install --with-deps webkit */
export const SAFARI = process.env.E2E_BROWSER === 'webkit';
/** 默认用系统里的 Chrome；也可以用 CHROME_BIN 指定 */
export const launch = (more = {}) =>
  SAFARI ? webkit.launch() : chromium.launch({ ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' }), args: GL, ...more });

export const env = { site: null, browser: null };

/** 在测试文件开头调用一次 */
export function setup() {
  before(async () => {
    env.site = await serve();
    if (EN) env.site.url += 'en/';
    env.browser = await launch();
  });
  after(async () => {
    await env.browser?.close();
    env.site?.close();
  });
}

/** 打开一页，顺便收集控制台报错 */
export async function open(path, opts = {}, b = env.browser) {
  const ctx = await b.newContext({ ...PHONE, ...opts });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver Message/i.test(m.text())) errors.push(`${m.text()} ${m.location().url ?? ''}`.trim());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(path.startsWith('http') ? path : env.site.url + path);
  return { page, ctx, errors };
}

export const ready = (page) => page.waitForSelector('.viewer.is-ready', { timeout: 30_000 });
/** 等到 check 说行。waitForFunction 等不了 Promise */
export async function until(check, what, ms = 15_000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((ok) => setTimeout(ok, 200))) if (await check()) return;
  throw new Error(`等不到：${what}`);
}
export const text = (page, sel) => page.locator(sel).first().innerText();

/** 上雪模式刚换一屏时不收点击，等到能点 */
export const settled = (page) => page.waitForSelector('.go:not(.is-settling)');

/** 上雪模式里“按住”的按钮 */
export async function hold(page) {
  await settled(page);
  const box = await page.locator('.hold').boundingBox();
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down();
  await page.waitForSelector('.hold', { state: 'detached', timeout: 5000 });
  await page.mouse.up();
}

/**
 * 记下教练说了什么，放在页面的 heard 里：合成好的记成“谁/练习 第几句”，手机自己的声音记成那句话。
 * Chrome 真的解码、真的放；测试用的 Safari 内核在 Linux 上不一定能解 MP3，那边只看网页要放哪一段
 */
export const hear = (ctx) =>
  ctx.addInitScript((real) => {
    window.heard = [];
    const names = new Map();
    const get = window.fetch;
    window.fetch = async (u, o) => {
      const r = await get(u, o);
      const file = /voice\/(.+)\.mp3/.exec(String(u))?.[1];
      if (file)
        r.blob = async () => {
          const all = await Response.prototype.blob.call(r);
          let i = 0;
          all.slice = (...at) => {
            const part = Blob.prototype.slice.apply(all, at);
            names.set(part, `${file} ${i++}`);
            return part;
          };
          return all;
        };
      return r;
    };
    const make = URL.createObjectURL;
    URL.createObjectURL = (b) => {
      const url = make.call(URL, b);
      names.set(url, names.get(b));
      return url;
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.player = this;
      if (names.get(this.src)) window.heard.push(names.get(this.src));
      return real ? play.call(this) : Promise.resolve();
    };
    if (window.speechSynthesis) window.speechSynthesis.speak = (u) => u.text.trim() && (window.heard.push(u.text), u.onstart?.());
  }, !SAFARI);
