/** 上雪页面在矮屏上：每个练习的每一步都走一遍，要紧的内容不用滚动就能看全 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { describe, it } from 'node:test';
import { env, open, ready, settled, setup, t } from './browser.mjs';

setup();
/** 只改了几个练习时，ONLY="stork tap" 就只走这几个 */
const only = process.env.ONLY?.split(' ');
const ids = [...new Set([...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/\/d\/([\w-]+)\//g)].map((m) => m[1]))].filter((id) => !only || only.includes(id));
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
  it('首页：笔记本的矮窗口里，第一屏就看得到七个级别的名字和“上雪练”', async () => {
    for (const [width, height] of [[1280, 593], [1366, 625], [1366, 657], [1440, 764], [1536, 730]]) {
      const { page, ctx } = await open('', { viewport: { width, height } });
      const low = await page.evaluate(() => ['.levels-names', '.next-act'].map((x) => document.querySelector(x).getBoundingClientRect().bottom));
      assert.ok(Math.max(...low) <= height + 1, `${width}×${height}：到了 ${low}`);
      await ctx.close();
    }
  });

  it('上雪：页面放大一倍，三个按钮改成上下排，主按钮不会只剩一条缝', async () => {
    const { page, ctx } = await open('go/stork/', { viewport: { width: 195, height: 332 } });
    await page.click('.go-main');
    await settled(page);
    await page.click('.go-ready .go-side');
    await page.waitForSelector('.go-three');
    const w = await page.evaluate(() => [...document.querySelectorAll('.go-foot > *')].map((x) => Math.round(x.getBoundingClientRect().width)));
    assert.ok(w[0] > 140 && Math.abs(w[1] - w[2]) < 2, `三个按钮宽 ${w}`);
    await ctx.close();
  });

  it('系统字号调大三成：换视角的按钮不和“慢放”叠在一起', async () => {
    const { page, ctx } = await open('d/stork/');
    await page.addStyleTag({ content: 'html{font-size:130%}' });
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      const bad = await page.evaluate(() => {
        const slow = document.querySelector('.speed').getBoundingClientRect();
        return [...document.querySelectorAll('.views button')].filter((x) => ((r) => r.right > slow.left + 1 && r.bottom > slow.top + 1 && r.top < slow.bottom - 1)(x.getBoundingClientRect())).map((x) => x.textContent);
      });
      assert.deepEqual(bad, [], `${width} 宽`);
    }
    await ctx.close();
  });

  it('上雪：连着两次没做到那一屏，小手机上也不用滚动就看得到“不像我的情况”和“先往下练”', async () => {
    const { page, ctx } = await open('about/', { viewport: { width: 375, height: 553 } });
    // 改法、原因最长的几步
    for (const [id, step, runs, pass] of [['wedge-turn', 1, 4, 3], ['garland', 3, 3, 3], ['one-foot', 1, 3, 3], ['cradle', 4, 4, 3], ['pole-plant', 1, 3, 3], ['wedge-stop', 2, 4, 3]]) {
      await page.evaluate(
        (s) => localStorage.setItem('yitang.session', JSON.stringify({ warm: null, screen: 'fix', mistake: 'run', misses: 2, passed: false, day: new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10), ...s })),
        { drill: id, step: step - 1, answers: Array(runs).fill(null), ticks: Array(pass).fill(false) },
      );
      await page.goto(`${env.site.url}go/${id}/`);
      await page.waitForSelector('.go-fix');
      await page.evaluate(() => document.fonts.ready);
      await fits(page, '.go-links', `${id} 第 ${step} 步`);
    }
    await ctx.close();
  });

  it('首页：小屏、横屏，第一屏就看得到“上雪练”，两个按钮并排', async () => {
    const { page, ctx } = await open('');
    const bad = [];
    for (const [width, height] of [...SIZES, [360, 560], [360, 640], [412, 732], [740, 360], [1024, 600]]) {
      await page.setViewportSize({ width, height });
      // 每一级第一个练习的介绍长短不一，长的要写两行
      for (let level = 1; level <= 7; level++) {
        await page.locator('.levels input').fill(String(level));
        await page.locator(`.levels-names .on:nth-child(${level})`).waitFor();
        await page.waitForTimeout(50);
        const r = await page.evaluate(() => {
          const [act, snow, view] = ['.next-act', '.next-act .btn-snow', '.hero-view'].map((sel) => document.querySelector(sel).getBoundingClientRect());
          return { low: Math.round(act.bottom - innerHeight), folded: snow.top - act.top >= 2, small: view.height < 100, wide: document.documentElement.scrollWidth > innerWidth };
        });
        const what = [r.low > 0 && `按钮低了 ${r.low}px`, r.folded && '按钮折成了两行', r.small && '小人太矮', r.wide && '横向溢出'].filter(Boolean);
        if (what.length) bad.push(`${width}×${height} 第 ${level} 级：${what.join('，')}`);
      }
    }
    assert.deepEqual(bad, []);
    await ctx.close();
  });
  it('手机上，画面里的牌子和按钮只待在下面两角，图例靠边，不挡小人的头', async () => {
    const { page, ctx } = await open('about/');
    for (const path of ['d/stork/#wrong', 'd/inside-foot/#cues', 'fix/burning-thighs/']) {
      await page.goto(env.site.url + path);
      await ready(page); // 小人来了才挂“错的”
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
  it('点开每一步，左上角的步名不压右上角的图例', async () => {
    const { page, ctx } = await open('about/');
    for (const id of ['stork-bar', 'inside-foot', 'one-foot', 'skate']) {
      await page.goto(`${env.site.url}d/${id}/`);
      // 只看排版，直接触发点击，不等按钮停稳：机器忙的时候等不到
      await page.locator('.run-name').first().dispatchEvent('click');
      await page.locator('.now').waitFor();
      for (const [width, height] of [...SIZES, [740, 360], [768, 1024], [1024, 768]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(100);
        const over = await page.evaluate(() => {
          const [now, legend] = ['.now', '.legend'].map((sel) => document.querySelector(sel).getBoundingClientRect());
          return Math.round(Math.min(now.right - legend.left, now.bottom - legend.top));
        });
        assert.ok(over <= 1, `${id} ${width}×${height}：压了 ${over}px`);
      }
    }
    await ctx.close();
  });
  for (const [width, height, list] of JOBS) {
    it(`${width}×${height}：上雪时要紧的话一眼看全，${list.length} 个练习`, async () => {
      const { page, ctx } = await open('about/', { viewport: { width, height } });
      // 开着语音，在滑的那一屏多一行字。这里不听声音，不用真的下载
      await ctx.route(/\/voice\/.+\.mp3/, (r) => r.abort());
      await page.evaluate(() => localStorage.setItem('yitang.progress', '{"v":1,"drills":{},"voice":true}'));
      // 手机准不准屏幕一直亮着，由这里说了算：不准的时候，那一行换成“点一下这里”的按钮，占的地方更多
      await ctx.addInitScript(() => {
        const request = async () => {
          if (!window.lit) throw new DOMException('', 'NotAllowedError');
          return { release: async () => {} };
        };
        Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get: () => ({ request }) });
        Object.defineProperty(Navigator.prototype, 'userActivation', { configurable: true, get: () => ({ isActive: false, hasBeenActive: true }) });
      });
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
          await page.waitForSelector('.go-ride .go-text');
          await fits(page, '.go-ride .go-text', `${id} 在滑，要点一下 ${n}`);
          await page.evaluate(() => (window.lit = true));
          await tap('.go-ride .go-text');
          await page.waitForSelector('.go-lit');
          await fits(page, '.go-lit', `${id} 在滑 ${n}`);
          await page.evaluate(() => (window.lit = false));
          await tap('.hold');
          await page.waitForSelector('.go-ride', { state: 'detached' });
          const now = await page.locator('.go').getAttribute('class');
          if (/go-ready/.test(now)) continue; // 热身趟，不用自查
          if (!/go-check/.test(now)) break; // 最后一趟滑完了
          await fits(page, '.go h1', `${id} 自查 ${n}`);
          await tap('.go-side');
          await on('unsure');
          await fits(page, (await page.locator('.go-trace').count()) ? '.go-trace' : '.go .lead', `${id} 说不准 ${n}`);
          await tap('.go-foot button', t('没做到', 'Not yet'));
          await on('fix');
          await fits(page, '.go .lead', `${id} 改法 ${n}`);
          await tap('.go-foot button', t('再滑这一步', 'Do this step again'));
          await on('ready');
          await fits(page, '.go-dose', `${id} 记住改法 ${n}`);
          await tap('.go-main');
          await on('ride');
          await tap('.hold');
          await on('check');
          await tap('.go-no');
          await on('fix');
          await fits(page, '.go .lead', `${id} 两次没做到 ${n}`);
          await tap('.go-text', t('不像', 'That’s not it'));
          await on('which');
          await page.locator('.go-pick button').nth(n % 3).dispatchEvent('click');
          await on('fix');
          await fits(page, '.go .lead', `${id} 自己认的错误 ${n}`);
          await tap('.go-foot button', t('再滑这一步', 'Do this step again'));
          await on('ready');
          await fits(page, '.go-dose', `${id} 记住自己认的错误 ${n}`);
          const at = await page.locator('.go-at').textContent();
          await tap('.go-side', t('跳过', 'Skip'));
          await page.waitForFunction((x) => document.querySelector('.go-at')?.textContent !== x, at);
        }
      }
      await ctx.close();
    });
  }
});
