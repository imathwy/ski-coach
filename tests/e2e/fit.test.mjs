/** 上雪页面在矮屏上：每个练习的每一步都走一遍，要紧的内容不用滚动就能看全 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { describe, it } from 'node:test';
import { env, open, setup } from './browser.mjs';

setup();
/** 只改了几个练习时，ONLY="stork tap" 就只走这几个 */
const only = process.env.ONLY?.split(' ');
const ids = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/\/d\/([\w-]+)\//g)].map((m) => m[1]).filter((id) => !only || only.includes(id));
/** 小手机的浏览器窗口、最小的手机、常见手机的浏览器窗口、两种横屏 */
const SIZES = [[375, 553], [320, 568], [390, 664], [844, 390], [667, 375]];

/** 从上往下看，seen 这一块的底边不能低于底部按钮的顶边。最小的手机上放宽到一行字 */
async function fits(page, seen, where) {
  const hidden = await page.evaluate((sel) => {
    scrollTo(0, 0);
    const foot = document.querySelector('.go-foot');
    return document.querySelector(sel).getBoundingClientRect().bottom - foot.getBoundingClientRect().top;
  }, seen);
  assert.ok(hidden <= (page.viewportSize().width === 320 ? 32 : 1), `${where}：被按钮挡住 ${Math.round(hidden)}px`);
}

/** 每种屏幕开一页，从头走到尾：来回改窗口大小在 Safari 的内核里很慢。核多的机器再把练习分成几份 */
const PARTS = !only && availableParallelism() >= 16 ? 3 : 1;
const JOBS = SIZES.flatMap((size) => Array.from({ length: PARTS }, (_, i) => [...size, ids.filter((_, j) => j % PARTS === i)]));
describe('矮屏', { concurrency: JOBS.length }, () => {
  it('首页：小屏、横屏，第一屏就看得到“上雪练”，两个按钮并排', async () => {
    const { page, ctx } = await open('');
    for (const [width, height] of [...SIZES, [360, 560], [360, 640], [412, 732], [740, 360], [1024, 600]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(100);
      const r = await page.evaluate(() => ({ act: document.querySelector('.next-act').getBoundingClientRect(), snow: document.querySelector('.next-act .btn-snow').getBoundingClientRect(), view: document.querySelector('.hero-view').getBoundingClientRect(), wide: document.documentElement.scrollWidth }));
      assert.ok(r.act.bottom <= height, `${width}×${height}：低了 ${Math.round(r.act.bottom - height)}px`);
      assert.ok(r.snow.top - r.act.top < 2, `${width}×${height}：按钮折成了两行`);
      assert.ok(r.view.height >= 100 && r.wide <= width, `${width}×${height}`);
    }
    await ctx.close();
  });
  it('手机上，画面里的牌子和按钮只待在下面两角，图例靠边，不挡小人的头', async () => {
    const { page, ctx } = await open('about/');
    for (const path of ['d/stork/#wrong', 'd/inside-foot/#cues', 'fix/burning-thighs/']) {
      await page.goto(env.site.url + path);
      await page.locator('.pin').waitFor();
      for (const [width, height] of [...SIZES, [360, 640], [412, 732]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(100);
        const bad = await page.evaluate(() => {
          const view = document.querySelector('.viewer').getBoundingClientRect();
          const low = (r) => r.top >= view.top + view.height * 0.7;
          const corner = (r) => r.left >= view.left + view.width * 0.6 && r.bottom <= view.top + 56;
          return ['.pin', '.compare', '.legend'].filter((sel) => {
            const r = document.querySelector(sel)?.getBoundingClientRect();
            return r?.width && !low(r) && !(sel === '.legend' && corner(r));
          });
        });
        assert.deepEqual(bad, [], `${path} ${width}×${height}`);
      }
    }
    await ctx.close();
  });
  for (const [width, height, list] of JOBS) {
    it(`${width}×${height}：上雪时要紧的话一眼看全，${list.length} 个练习`, async () => {
      const { page, ctx } = await open('about/', { viewport: { width, height } });
      const on = (screen) => page.waitForSelector(`.go-${screen}`);
      // 这里只看排版，直接触发点击，不等按钮停稳；真手指怎么点由 flows 测
      const tap = (sel, hasText) => page.locator(sel, { hasText }).first().dispatchEvent('click');
      for (const id of list) {
        await page.goto(`${env.site.url}go/${id}/`);
        await on('start');
        await fits(page, '.go-warn', `${id} 开始`);
        await tap('.go-main');
        for (let n = 1; ; n++) {
          await on('ready');
          await fits(page, '.go-dose', `${id} 准备 ${n}`);
          await tap('.go-main');
          await on('ride');
          await fits(page, '.go-body > :last-child', `${id} 在滑 ${n}`);
          await tap('.hold');
          await page.waitForSelector('.go-ride', { state: 'detached' });
          const now = await page.locator('.go').getAttribute('class');
          if (/go-ready/.test(now)) continue; // 热身趟，不用自查
          if (!/go-check/.test(now)) break; // 最后一趟滑完了
          await fits(page, '.go h1', `${id} 自查 ${n}`);
          await tap('.go-side');
          await on('unsure');
          await fits(page, (await page.locator('.go-trace').count()) ? '.go-trace' : '.go .lead', `${id} 说不准 ${n}`);
          await tap('.go-no');
          await on('fix');
          await fits(page, '.go .lead', `${id} 改法 ${n}`);
          await tap('.go-foot button', '再滑这一步');
          await on('ready');
          await fits(page, '.go-dose', `${id} 记住改法 ${n}`);
          await tap('.go-main');
          await on('ride');
          await tap('.hold');
          await on('check');
          await tap('.go-no');
          await on('fix');
          await fits(page, '.go .lead', `${id} 两次没做到 ${n}`);
          await tap('.go-text', '不像');
          await on('which');
          await page.locator('.go-pick button').nth(n % 3).dispatchEvent('click');
          await on('fix');
          await fits(page, '.go .lead', `${id} 自己认的错误 ${n}`);
          await tap('.go-foot button', '再滑这一步');
          await on('ready');
          await fits(page, '.go-dose', `${id} 记住自己认的错误 ${n}`);
          const at = await page.locator('.go-at').textContent();
          await tap('.go-side', '跳过');
          await page.waitForFunction((x) => document.querySelector('.go-at')?.textContent !== x, at);
        }
      }
      await ctx.close();
    });
  }
});
