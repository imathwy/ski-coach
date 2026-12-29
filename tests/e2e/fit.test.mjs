/** 上雪页面在矮屏上：每个练习的每一步都走一遍，要紧的内容不用滚动就能看全 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { env, open, setup } from './browser.mjs';

setup();
const ids = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/\/d\/([\w-]+)\//g)].map((m) => m[1]);
/** 小手机的浏览器窗口、最小的手机、常见手机的浏览器窗口、两种横屏 */
const SIZES = [[375, 553], [320, 568], [390, 664], [844, 390], [667, 375]];

/** 从上往下看，seen 这一块的底边不能低于底部按钮的顶边。最小的手机上放宽到一行字 */
async function fits(page, seen, where) {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    const hidden = await page.evaluate((sel) => {
      scrollTo(0, 0);
      const foot = document.querySelector('.go-foot');
      return document.querySelector(sel).getBoundingClientRect().bottom - foot.getBoundingClientRect().top;
    }, seen);
    assert.ok(hidden <= (width === 320 ? 32 : 1), `${where}，${width}×${height}：被按钮挡住 ${Math.round(hidden)}px`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

describe('矮屏', { concurrency: 4 }, () => {
  for (let k = 0; k < 4; k++) {
    const mine = ids.filter((_, i) => i % 4 === k);
    it(`上雪时要紧的话一眼看全（${k + 1}/4，${mine.length} 个练习）`, async () => {
      const { page, ctx } = await open('about/');
      await page.clock.install(); // 按住一秒的按钮不用真等
      const on = (screen) => page.waitForSelector(`.go-${screen}`);
      for (const id of mine) {
        await page.goto(`${env.site.url}go/${id}/`);
        await on('start');
        await fits(page, '.go-warn', `${id} 开始`);
        await page.click('.go-main');
        for (let n = 1; ; n++) {
          await on('ready');
          await fits(page, '.go-dose', `${id} 准备 ${n}`);
          await page.click('.go-main');
          await on('ride');
          await fits(page, '.go-body > :last-child', `${id} 在滑 ${n}`);
          const box = await page.locator('.hold').boundingBox();
          await page.mouse.move(box.x + 40, box.y + 40);
          await page.mouse.down();
          await page.clock.fastForward(1500);
          await page.waitForSelector('.go-ride', { state: 'detached' });
          await page.mouse.up();
          const now = await page.locator('.go').getAttribute('class');
          if (/go-ready/.test(now)) continue; // 热身趟，不用自查
          if (!/go-check/.test(now)) break; // 最后一趟滑完了
          await fits(page, '.go h1', `${id} 自查 ${n}`);
          await page.click('.go-side');
          await on('unsure');
          await fits(page, '.go-trace', `${id} 说不准 ${n}`);
          await page.click('.go-no');
          await on('fix');
          await fits(page, '.go .lead', `${id} 改法 ${n}`);
          // 连着两次没做到：多出一段劝退一步的话
          await page.evaluate(() => {
            const s = JSON.parse(localStorage.getItem('yitang.session'));
            localStorage.setItem('yitang.session', JSON.stringify({ ...s, misses: 2 }));
          });
          await page.reload();
          await on('fix');
          await fits(page, '.go .lead', `${id} 两次没做到 ${n}`);
          await page.locator('.go-text', { hasText: '不像' }).click();
          await on('which');
          await page.locator('.go-pick button').nth(n % 3).click();
          await on('fix');
          await fits(page, '.go .lead', `${id} 自己认的错误 ${n}`);
          await page.locator('.go-side, .go-text', { hasText: '先往下练' }).click();
          await page.waitForSelector('.go-fix', { state: 'detached' });
        }
      }
      await ctx.close();
    });
  }
});
