/** 英文版自己的流程：换语言、共用进度、英文的声音、两种语言各自离线、没有漏翻的字 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { env, hear, hold, open, ready, settled, setup, text, until } from './browser.mjs';

setup();
const HAN = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]+/g;
/** 页面归离线脚本管了，说明它已经装好 */
const installed = (page) => page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');

describe('英文版', { concurrency: 4 }, () => {
  it('网页里没有漏翻的字', () => {
    // 换语言的按钮，和 YouTube 上频道自己的名字
    const known = ['中文', '切换到中文', ...[...readFileSync('src/content/videos.ts', 'utf8').matchAll(/by: '([^']+)'/g)].flatMap((m) => m[1].match(HAN) ?? [])];
    const files = readdirSync('dist/en', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(html|js|css|webmanifest)$/.test(f));
    assert.ok(files.length > 180);
    // 离线脚本没压缩，里面的注释是给改代码的人看的，不算
    const read = (f) => (f === 'sw.js' ? readFileSync(join('dist/en', f), 'utf8').replace(/\/\*[^]*?\*\/|(?<=^|\s)\/\/.*$/gm, '') : readFileSync(join('dist/en', f), 'utf8'));
    const bad = files.flatMap((f) => (read(f).match(HAN) ?? []).filter((s) => !known.includes(s)).map((s) => `${f}：${s}`));
    assert.deepEqual([...new Set(bad)], []);
  });

  it('换语言：还是这一页，还在原来的位置，来回都一样', async () => {
    const { page, ctx, errors } = await open('d/cradle/#wrong');
    await ready(page);
    assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
    await page.click('.top .lang');
    await page.waitForURL('**/ski-coach/en/d/cradle/#wrong'.replace('/ski-coach/', process.env.BASE_PATH ?? '/ski-coach/'));
    await ready(page);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(await text(page, 'h1'), 'Pole cradle turn');
    assert.equal(await page.locator('[role=tab][aria-selected=true]').getAttribute('id'), 'tab-wrong');
    // 站内的链接留在英文版里
    await page.click('.top nav a[href$="/moves/"]');
    await page.waitForFunction(() => location.pathname.endsWith('/en/moves/'));
    assert.match(await page.title(), /Turn by Turn$/);
    await page.click('.top .lang');
    await page.waitForFunction(() => document.documentElement.lang === 'zh-CN' && location.pathname.endsWith('/moves/') && !location.pathname.includes('/en/'));
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('进度是共用的：中文版里做到的，英文版里也算', async () => {
    const { page, ctx } = await open('s/stork/');
    await ready(page);
    await page.locator('#one-foot-1 .did input').check();
    await page.click('.top .lang');
    await page.locator('html[lang=en] #one-foot-1.is-done').waitFor();
    assert.match(await text(page, 'h1'), /Stork turn/);
    await ctx.close();
  });

  it('上雪：英文的声音，做到、没做到都走得通，最后过关', async () => {
    const { page, ctx, errors } = await open('about/', { locale: 'en-US' });
    await hear(ctx);
    await page.goto(`${env.site.url}en/go/tap/`);
    await page.locator('.switch input').check();
    await page.waitForFunction(() => window.heard.length === 1);
    assert.match((await page.evaluate(() => window.heard))[0], /^m\/tap \d+$/, '英文版先用母语是英语的那个声音');
    const seen = [];
    const been = [];
    // 第一次自查答没做到，照着改法再滑一次；后面每一步都做到，一直走到过关
    while (been.at(-1) !== 'end' && been.length < 30) {
      await settled(page);
      const kind = await page.locator('.go').getAttribute('class');
      const screen = /go-([a-z]+)/.exec(kind)[1];
      seen.push(await page.locator('.go').innerText());
      been.push(screen);
      if (screen === 'end') break;
      if (screen === 'ride') await hold(page);
      else if (screen === 'check' && !been.includes('fix')) await page.click('.go-no');
      else {
        for (const box of await page.locator('.go-ticks input').all()) await box.check();
        await page.locator('.go-foot .go-main').first().click();
      }
      await page.waitForFunction((x) => !document.querySelector('.go').classList.contains(x), `go-${screen}`);
    }
    assert.deepEqual(been.slice(0, 7), ['start', 'ready', 'ride', 'check', 'fix', 'ready', 'ride']);
    assert.deepEqual(been.slice(-3), ['ride', 'pass', 'end']);
    assert.equal(await text(page, '.go h1'), 'You passed');
    assert.deepEqual(seen.filter((s) => s.match(HAN)), []);
    assert.ok((await page.evaluate(() => window.heard)).every((s) => /^m\/tap/.test(s)));
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('没选过声音的，中文先用女声，英文先用男声；自己选过的，两边都用它', async () => {
    const { page, ctx } = await open('about/');
    await hear(ctx);
    const picked = (n) => page.locator('.go-who button').nth(n).getAttribute('aria-pressed');
    await page.goto(`${env.site.url}go/tap/`);
    await page.locator('.switch input').check();
    await page.waitForFunction(() => window.heard[0]?.startsWith('f/tap'));
    await page.goto(`${env.site.url}en/go/tap/`);
    await page.locator('.go-who').waitFor();
    assert.deepEqual([await picked(0), await picked(1)], ['false', 'true'], '在中文版里只是打开了语音，没有选过');
    await page.click('.go-who button:nth-child(1)');
    await page.waitForFunction(() => window.heard[0]?.startsWith('f/tap'));
    await page.reload();
    await page.locator('.go-who').waitFor();
    assert.deepEqual([await picked(0), await picked(1)], ['true', 'false']);
    await ctx.close();
  });

  it('两种语言各自离线：中文版的离线脚本不会拿中文页面顶掉英文的，断网以后两边都能开', async () => {
    const { page, ctx } = await open('');
    await installed(page);
    // 英文版还没打开过：没信号时说一声，人还留在这一页
    await ctx.setOffline(true);
    await page.click('.top .lang');
    await page.locator('.update-lang', { hasText: '英文版要联网打开过一次' }).waitFor();
    await page.click('.update-lang button');
    assert.equal(await page.locator('.update').count(), 0);
    assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
    await ctx.setOffline(false);
    await page.click('.top .lang');
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    const both = () => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).filter((r) => r.active?.state === 'activated').length === 2);
    await until(both, '两种语言的离线脚本都装好', 30_000);
    await page.reload();
    await installed(page);
    assert.match(await page.evaluate(() => navigator.serviceWorker.controller.scriptURL), /\/en\/sw\.js$/);
    await ctx.setOffline(true);
    await page.goto(`${env.site.url}en/d/gs-carve/`);
    await ready(page);
    assert.equal(await text(page, 'h1'), 'Long carved turns');
    // 两边都存过了，没信号也换得过去
    await page.click('.top .lang');
    await page.waitForFunction(() => document.documentElement.lang === 'zh-CN');
    await ready(page);
    assert.equal(await text(page, 'h1'), '大弯刻滑');
    assert.deepEqual((await page.evaluate(() => caches.keys())).map((k) => k.replace(/-.*/, '')).sort(), ['turns', 'yitang']);
    await ctx.close();
  });

  it('英文版里打错的地址：给英文的说明', async () => {
    const { page, ctx } = await open('en/nowhere/');
    await page.locator('html[lang=en] .missing').waitFor();
    assert.equal(await text(page, 'h1'), 'This run is closed');
    await page.click('.missing .btn');
    await page.waitForFunction(() => location.pathname.endsWith('/en/'));
    await ctx.close();
  });
});
