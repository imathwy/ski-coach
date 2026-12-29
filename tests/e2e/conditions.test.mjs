/** 条件不好的时候：断网、没有 WebGL、没有脚本、减弱动态效果 */
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { serve } from '../../scripts/serve.mjs';
import { env, open, ready, setup, text } from './browser.mjs';

setup();

describe('条件不好的设备', { concurrency: 4 }, () => {
  it('断网：打开过一次以后，没信号也能用', async () => {
    const { page, ctx, errors } = await open('');
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15_000 });
    await ctx.setOffline(true);
    // 直接打开一个从没看过的练习
    await page.goto(`${env.site.url}d/gs-carve/`);
    await ready(page);
    assert.equal(await text(page, 'h1'), '大弯刻滑');
    await page.goto(`${env.site.url}go/gs-carve/`);
    await page.click('.go-main');
    assert.equal(await page.locator('.go-ready').count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('第一次打开：离线缓存装好了，不会误报“有新版本”', async () => {
    const { page, ctx } = await open('icon.svg');
    // Safari 有时先让页面归离线脚本管，再报“装好了”。这里让它次次如此
    await ctx.addInitScript(() => Object.defineProperty(ServiceWorkerContainer.prototype, 'controller', { get: () => ({}) }));
    await page.goto(`${env.site.url}about/`);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.waitForTimeout(500);
    assert.equal(await page.locator('.update').count(), 0);
    await ctx.close();
  });

  /** 打开过一次以后又发了新版本：外壳和离线脚本都变了 */
  async function released(t) {
    mkdirSync('.work', { recursive: true });
    const dir = mkdtempSync('.work/e2e-');
    cpSync('dist', dir, { recursive: true });
    const edit = (f, a, b) => writeFileSync(`${dir}/${f}`, readFileSync(`${dir}/${f}`, 'utf8').replace(a, b));
    const site = await serve({ dir });
    // 中途失败也要关，不然整个测试进程不会退出
    t.after(() => {
      site.close();
      rmSync(dir, { recursive: true, force: true });
    });
    const { page, ctx } = await open(site.url + 'about/');
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15_000 });
    assert.equal((await page.evaluate(() => caches.keys())).length, 1);
    edit('shell.html', '<title>', '<meta name="release" content="next" /><title>');
    edit('sw.js', /yitang-[0-9a-f]+/, 'yitang-next');
    return { page, ctx, site };
  }

  it('发了新版本：提示一句，点“更新”就换过去，旧缓存清干净', async (t) => {
    const { page, ctx } = await released(t);
    await page.reload();
    await page.locator('.update', { hasText: '有新版本' }).waitFor();
    assert.equal(await page.locator('meta[name="release"]').count(), 0, '点更新之前还是旧版本');

    // 窄屏上提示只占一行；上雪时不出来挡“开始”按钮，离开以后再出现
    await page.setViewportSize({ width: 320, height: 568 });
    const { height } = await page.locator('.update').boundingBox();
    assert.ok(height <= 61, `提示条折行了，高 ${height}`);
    await page.click('.brand');
    await page.click('.next-act .btn-snow');
    await page.waitForSelector('.go');
    assert.equal(await page.locator('.update').count(), 1);
    assert.equal(await page.locator('.update').isVisible(), false, '上雪时不该有提示');
    await page.click('.go-close');
    await page.locator('.update').waitFor();

    await page.click('.update button');
    await page.waitForSelector('meta[name="release"]', { state: 'attached' });
    assert.deepEqual(await page.evaluate(() => caches.keys()), ['yitang-next']);
    await ctx.close();
  });

  it('打开新版本才有的页面：不停在“没开放”，直接换到新版本', async (t) => {
    const { page, ctx, site } = await released(t);
    await page.goto(`${site.url}s/moguls/`);
    await page.waitForSelector('meta[name="release"]', { state: 'attached' });
    assert.equal(await page.locator('.update').count(), 0);
    await ctx.close();
  });

  it('系统要求减弱动态效果：小人先停着', async () => {
    const { page, ctx } = await open('d/carve/', { reducedMotion: 'reduce' });
    await ready(page);
    assert.equal(await page.locator('.play').getAttribute('aria-label'), '播放');
    await ctx.close();
  });

  it('脚本没有加载：文字和图都在', async () => {
    const { page, ctx } = await open('d/cradle/', { javaScriptEnabled: false });
    assert.equal(await text(page, 'h1'), '双手抱杖弯');
    assert.equal(await page.locator('.steps li').count(), 4);
    assert.equal(await page.locator('.runs li').count(), 4);
    assert.ok(await page.locator('.viewer img').isVisible());
    await ctx.close();
  });

  it('打不开 WebGL：改用静态图，要领照样能看', async () => {
    const { page, ctx } = await open('about/');
    await ctx.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
    await page.goto(`${env.site.url}d/cradle/`);
    await page.waitForSelector('.viewer.is-failed');
    assert.ok(await page.locator('.viewer img').isVisible());
    await page.click('#tab-cues');
    assert.equal(await page.locator('.rows li').count(), 4);
    await ctx.close();
  });
});
