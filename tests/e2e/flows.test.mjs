/** 主要流程：选级别、看动作、上雪练、前进后退 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { env, hear, hold, open, ready, SAFARI, settled, setup, text } from './browser.mjs';

setup();

/** 点下去离开这一页的时候，页面滚到了哪，记在 window.left 里 */
const noteLeft = (page) => page.evaluate(() => addEventListener('click', () => (window.left = scrollY), { capture: true, once: true }));

describe('功能', { concurrency: 4 }, () => {
  it('首页：键盘选级别，内容跟着换，刷新后还记得', async () => {
    const { page, ctx } = await open('');
    await ready(page);
    assert.equal(await text(page, '.hero-info h2'), '平行式');
    await page.locator('.levels input').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await text(page, '.hero-info h2'), '鹤弯');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    assert.equal(await text(page, '.hero-info h2'), '卡宾入门');
    assert.match(await text(page, '.next-drill strong'), /滚刃双轨/);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('.hero-info h2')?.textContent === '卡宾入门');
    assert.equal(await page.locator('.levels input').getAttribute('aria-valuetext'), '卡宾入门，高级');
    await page.click('.next-act .btn');
    await page.waitForFunction(() => location.pathname.endsWith('/s/carve/'));
    await ctx.close();
  });

  it('级别页：点哪一步就演哪一步，做到了往下走，不行就退回去，过关标准记得住', async () => {
    const { page, ctx, errors } = await open('s/stork/');
    await ready(page);
    const label = () => page.locator('.viewer canvas').getAttribute('aria-label');
    const on = () => page.locator('.runs > .on').getAttribute('id');
    assert.equal(await text(page, 'h1'), '鹤弯');
    assert.equal(await on(), 'one-foot-1');
    assert.equal(await page.locator('.now').textContent(), '1平地单脚站');

    // 鹤弯：外脚吃满，内脚离地
    await page.click('#stork-3 .run-name');
    assert.equal(await on(), 'stork-3');
    await page.waitForFunction(() => document.querySelector('.gauge .off span')?.textContent === '内脚');
    const run = page.locator('#stork-3 .run');
    for (const word of ['滑多少', '算做到', '做不到', '改法']) assert.ok(await run.locator('dt', { hasText: word }).first().isVisible(), word);

    // 看错的样子，再看对的
    await page.click('#stork-1 .run-name');
    const right = await label();
    const see = page.locator('#stork-1 .run-act .btn-line');
    await see.click();
    assert.match(await label(), /常见错误/);
    await page.locator('.pin-wrong').waitFor();
    await see.click();
    assert.equal(await label(), right);

    // 只往下看，不算做到；自己勾了才记，勾错了能取消
    const count = () => text(page, '.ladder .panel > p');
    await page.click('#stork-1 .run-act .btn');
    assert.equal(await on(), 'stork-2');
    assert.equal(await page.locator('.run-mark').count(), 0);
    // 还是不行：退回上一步
    await page.click('#stork-2 .step-back');
    assert.equal(await on(), 'stork-1');
    await page.check('#stork-1 .did input');
    assert.match(await text(page, '#stork-1 .run-mark'), /做到了/);
    assert.match(await count(), /做到了 1 步/);
    await page.uncheck('#stork-1 .did input');
    assert.match(await count(), /点哪一步/);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('yitang.progress')).drills), {});

    // 做不到：上面就有入口。从问题直接退回对应的那一步，再按返回，还回到那些问题
    const seen = (id) =>
      page.waitForFunction((x) => {
        const box = document.getElementById(x).getBoundingClientRect();
        return box.top > 0 && box.top < innerHeight;
      }, id);
    await page.click('.ladder .panel > p a');
    await seen('stuck');
    // 比正在看的那一步靠前，才叫“退回”
    const words = () => page.locator('.stuck .step-back').allInnerTexts();
    assert.ok((await words()).includes('退回“单脚直滑”第 3 步'));
    await page.locator('.stuck .step-back').first().click();
    assert.equal(await on(), 'one-foot-3');
    assert.ok((await words()).includes('去练“鹤弯”第 1 步'));
    await seen('one-foot-3');
    await page.goBack();
    await seen('stuck');
    await page.goForward();
    await seen('one-foot-3');

    // 过关标准：全勾上才有下一级的入口，刷新还在
    assert.equal(await page.locator('.exam .btn').count(), 0);
    for (const box of await page.locator('.ticks input').all()) await box.check();
    assert.match(await text(page, '.exam-done'), /鹤弯过关了/);
    await page.reload();
    await ready(page);
    assert.equal(await page.locator('.ticks input:checked').count(), await page.locator('.ticks input').count());
    assert.equal(await on(), 'one-foot-3', '刷新以后还在刚才那一步');
    await page.click('.exam .btn');
    await page.waitForFunction(() => location.pathname.endsWith('/s/transition/'));

    // 回首页：停在下一级，过了关的那一级打上标记
    await page.click('.brand');
    await page.waitForSelector('.hero-info');
    assert.equal(await text(page, '.hero-info h2'), '换弯与小弯');
    assert.match(await text(page, '#stork .level-name'), /鹤弯\s*过关/);
    assert.equal(await page.locator('.level-name .tag').count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('级别页的更多动作：点一个演一个，看完退回来还在原处，做不到能回到一步一步练', async () => {
    const { page, ctx, errors } = await open('s/wedge/');
    await ready(page);
    const label = () => page.locator('.viewer canvas').getAttribute('aria-label');
    const on = () => page.locator('.extras > .on').getAttribute('id');
    assert.equal(await page.locator('.extras').count(), 0, '先看一步一步练');
    await page.click('#tab-more');
    assert.equal(await on(), 'side-step');
    assert.match(await label(), /侧踏步/);
    assert.equal(await page.locator('.runs').count(), 0);

    await page.click('#herringbone .extra-name');
    assert.equal(await on(), 'herringbone');
    assert.match(await label(), /八字爬坡/);
    assert.equal(await page.locator('.now').textContent(), '八字爬坡');
    assert.equal(await page.locator('#side-step .extra').isVisible(), false, '一次只展开一个');

    // 看细节，用页面里的返回和浏览器的后退都回到这一个
    await page.click('#herringbone .btn-line');
    await page.waitForFunction(() => location.pathname.endsWith('/d/herringbone/'));
    await page.click('.crumb');
    await page.locator('#herringbone.on').waitFor();
    await page.click('#herringbone .btn-line');
    await page.waitForFunction(() => location.pathname.endsWith('/d/herringbone/'));
    await page.goBack();
    await page.locator('#herringbone.on').waitFor();

    // 键盘换标签；从“做不到”退回某一步，也回到一步一步练
    await page.locator('#tab-more').focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('#tab-steps').getAttribute('aria-selected'), 'true');
    assert.equal(await page.evaluate(() => location.hash), '#glide-1');
    await page.click('.ladder-more');
    assert.equal(await on(), 'herringbone');
    await page.locator('.stuck .step-back').first().click();
    assert.equal(await page.locator('.runs > .on').count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('叫人去练的那一步就算正开着，也滚过去；上一步反而更难的，退到更容易的；出去再回来，停在原来的地方', async () => {
    const { page, ctx, errors } = await open('s/parallel/');
    await ready(page);
    const on = () => page.locator('.runs > .on').getAttribute('id');
    const seen = (id) => page.waitForFunction((x) => ((r) => r.top >= 0 && r.top < innerHeight - 60)(document.getElementById(x).getBoundingClientRect()), id);
    const first = await on();
    await page.locator('.stuck .step-back').first().click();
    assert.equal(await on(), first, '平行式第一条，指的就是正开着的那一步');
    await seen(first);

    await page.click('#cradle-4 .run-name');
    assert.equal(await text(page, '#cradle-4 .step-back'), '还是不行，退回第 2 步');
    await page.click('#tab-more');
    await page.click('#tab-steps');
    await page.click('#rung-cradle a');
    await page.waitForFunction(() => location.pathname.endsWith('/d/cradle/'));
    await page.goBack();
    await page.locator('#cradle-4.on').waitFor();

    await page.goto(`${env.site.url}d/cradle/#cradle-4`);
    await ready(page);
    assert.equal(await text(page, '#cradle-4 .step-back'), '还是不行，退回第 2 步');
    await noteLeft(page);
    await page.locator('main a[href*="/fix/"]').last().click();
    await page.waitForFunction(() => location.pathname.includes('/fix/'));
    await page.goBack();
    await page.locator('#cradle-4.on').waitFor();
    await page.waitForFunction(() => Math.abs(scrollY - window.left) < 3);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('全部动作：按想练的东西筛，看完一个退回来还是筛好的', async () => {
    const { page, ctx, errors } = await open('');
    await page.click('.top nav a:nth-child(2)');
    await page.waitForFunction(() => location.pathname.endsWith('/moves/'));
    const rows = () => page.locator('.row').count();
    const all = await rows();
    assert.ok(all >= 75, `只有 ${all} 个动作`);
    await page.click('.aims button:text-is("踩住外脚")');
    const some = await rows();
    assert.ok(some > 5 && some < all / 2, `筛完有 ${some} 个`);
    assert.equal(await text(page, '.aims-count'), `${some} 个动作`);
    // 主线和更多动作都在里面
    assert.ok((await page.locator('.row small').count()) > 0);
    assert.ok((await page.locator('.row small').count()) < some);
    await page.locator('a[href$="/d/tap/"]').click();
    await page.waitForFunction(() => location.pathname.endsWith('/d/tap/'));
    await page.goBack();
    await page.waitForFunction(() => location.pathname.endsWith('/moves/'));
    assert.equal(await rows(), some);
    assert.equal(await page.locator('.aims [aria-pressed="true"]').innerText(), '踩住外脚');
    await page.click('.aims button:text-is("全部")');
    assert.equal(await rows(), all);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('动作页：播放、拖动进度、要领、对错对比、自己摆', async () => {
    const { page, ctx, errors } = await open('d/cradle/');
    await ready(page);
    const at = () => page.locator('.rail input').inputValue().then(Number);
    const a = await at();
    await page.waitForFunction((v) => Number(document.querySelector('.rail input').value) !== v, a);
    await page.locator('.rail input').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('.play').getAttribute('aria-label'), '播放');
    const held = await at();
    await page.waitForTimeout(250);
    assert.equal(await at(), held, '拖动以后应该停住');
    const spoken = () => page.locator('.rail input').getAttribute('aria-valuetext');
    assert.match(await spoken(), /(左|右)弯，(换弯|入弯|弯中|出弯)：.+/);
    // 大字没换，读屏念的位置也跟着走
    await page.keyboard.press('End');
    assert.match(await spoken(), /^右弯，换弯/);
    await page.keyboard.press('PageDown');
    assert.match(await spoken(), /^右弯，出弯/);

    await page.click('#tab-cues');
    assert.equal(await text(page, '.pin'), '杖对准山下');
    await page.click('.rows li:nth-child(2) button');
    assert.equal(await text(page, '.pin'), '杖端平');
    await page.locator('.views [aria-pressed="true"]', { hasText: '正面' }).waitFor();

    // 分步：点开一步演一步，再点一下回到完整动作
    await page.click('#tab-how');
    await page.click('#cradle-2 .run-name');
    assert.match(await text(page, '.now'), /^2/);
    await page.click('#cradle-2 .run-name');
    assert.equal(await page.locator('.now').count(), 0);

    await page.click('#tab-cues');
    await page.locator('#tab-cues').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#tab-wrong').getAttribute('aria-selected'), 'true');
    assert.equal(await text(page, '.pin'), '杖跟着板头转');
    await page.click('.compare button:nth-child(2)');
    assert.equal(await text(page, '.pin'), '这样才对');
    // 换一个错误，又从“错的”演起
    await page.click('.rows li:nth-child(2) button');
    assert.equal(await text(page, '.pin-wrong'), await text(page, '.rows .on strong'));

    await page.click('#tab-tune');
    assert.equal(await text(page, '.verdict strong'), '这是示范动作');
    const fore = page.locator('.knob', { hasText: '前后重心' }).locator('input');
    await fore.focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft');
    assert.equal(await text(page, '.verdict strong'), '坐到后面去了');
    // 拖最下面那根，讲原因的那句也露在小人下面
    await page.locator('.knob input').last().press('Home');
    const seen = await page.locator('.verdict span').evaluate((el) => {
      const { left, top } = el.getClientRects()[0];
      return el.contains(document.elementFromPoint(left + 4, top + 4));
    });
    assert.ok(seen, '原因被小人挡住了');
    await page.click('.tune .btn-line');
    assert.equal(await text(page, '.verdict strong'), '这是示范动作');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('动作页：停在哪个标签，刷新、从别处退回来都还在那儿，不多占一次返回', async () => {
    const { page, ctx, errors } = await open('s/parallel/');
    const on = (t) => page.locator(`#tab-${t}[aria-selected="true"]`).waitFor();
    const at = () => page.evaluate(() => location.pathname.split('/').slice(-3).join('/') + location.hash);
    await page.locator('.rung h2 a').first().click();
    await on('how');
    const home = await at();
    const depth = await page.evaluate(() => history.length);
    for (const t of ['cues', 'tune', 'wrong']) {
      await page.click(`#tab-${t}`);
      await page.reload();
      await on(t);
    }
    await page.locator('.compare').waitFor();
    // 点改法里的链接去看别的动作，也是从“怎么做”看起；退回来还在“做不到？”
    await page.click('.easier a');
    await page.waitForFunction((x) => !location.pathname.endsWith(x), home);
    await on('how');
    await page.goBack();
    await on('wrong');
    // 换了几次标签，返回只要一步
    await page.click('#tab-how');
    assert.equal(await at(), home);
    assert.equal(await page.evaluate(() => history.length), depth + 1, '只多了去看别的动作那一站');
    await page.goBack();
    await page.waitForFunction(() => location.pathname.endsWith('/s/parallel/'));

    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('动作页：地址里写着第几步，就翻到那一步，小人演那一步；退回来还在那一步', async () => {
    const { page, ctx, errors } = await open('s/stem/#sideslip-1');
    /** 展开的是这一步，标题在小人下面、看得见 */
    const at = async (id) => {
      await page.locator(`#${id}.on`).waitFor();
      await page.waitForFunction((x) => {
        const { top } = document.getElementById(x).getBoundingClientRect();
        return top >= document.querySelector('.learn-stage').getBoundingClientRect().bottom - 1 && top < innerHeight - 48;
      }, id);
      assert.equal(await page.locator('.runs > .on').count(), 1);
      assert.equal(await page.evaluate(() => location.hash), `#${id}`);
      assert.equal(await text(page, '.now b'), id.split('-').pop());
    };
    // 横滑降第 1 步不行，退回更多动作里的一步
    await page.locator('#sideslip-1 .step-back').last().click();
    await page.waitForFunction(() => location.pathname.endsWith('/d/side-step/'));
    await at('side-step-1');
    await page.reload();
    await at('side-step-1');

    // “看下一步”和“退回”，换过去的那一步也不会被小人挡住
    await page.click('#side-step-1 .run-act .btn');
    await at('side-step-2');
    await page.click('#side-step-2 .step-back');
    await at('side-step-1');

    // 换一步也记着：上雪看一眼再退回来，还开着这一步，页面停在刚才离开的地方。收起来就不记了
    await page.click('#side-step-2 .run-name');
    await noteLeft(page);
    await page.click('.btn-snow-big');
    await page.waitForSelector('.go');
    await page.goBack();
    await page.locator('#side-step-2.on').waitFor();
    await page.waitForFunction(() => Math.abs(scrollY - window.left) < 3);
    await page.click('#side-step-2 .run-name');
    assert.equal(await page.evaluate(() => location.hash), '');
    assert.equal(await page.locator('.runs > .on').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('镜头转到一半就暂停：也会转到位，不会冻在半路', async () => {
    const { page, ctx } = await open('d/cradle/');
    await ready(page);
    const scrub = (v) =>
      page.locator('.rail input').evaluate((el, x) => {
        el.value = x;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, v);
    const state = () => page.locator('.play').getAttribute('aria-label');
    /** 引线末端指着身体，能反映镜头的位置。连续 15 帧不动才算停下，按帧数而不是按时间，机器再慢也不会误判 */
    const rest = async () => {
      await page.locator('.leader circle[cx]').waitFor({ state: 'attached' });
      return page.locator('.leader circle').evaluate(
        (c) =>
          new Promise((done) => {
            let last = '';
            let same = 0;
            const tick = () => {
              const now = `${c.getAttribute('cx')},${c.getAttribute('cy')}`;
              same = now === last ? same + 1 : 0;
              last = now;
              if (same < 15) requestAnimationFrame(tick);
              else done(now.split(',').map(Number));
            };
            tick();
          }),
      );
    };
    // 标准答案：先停住，等镜头转好，再拖到那个时刻
    await page.click('.play');
    await page.click('#tab-cues');
    await rest();
    await scrub(230);
    const want = await rest();
    assert.equal(await state(), '播放', '这一段应该一直是停着的');
    // 回到别的视角接着播放，再点一次要领，镜头转到一半时拖
    await page.click('#tab-how');
    await page.click('.play');
    await page.waitForTimeout(1500);
    assert.equal(await state(), '停住');
    // 镜头一开始转（引线出现）就只等一帧，保证每次都卡在半路
    await page.evaluate(async (x) => {
      const frame = () => new Promise(requestAnimationFrame);
      document.querySelector('#tab-cues').click();
      while (!document.querySelector('.leader circle[cx]')) await frame();
      await frame();
      const el = document.querySelector('.rail input');
      el.value = x;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, 230);
    const got = await rest();
    assert.ok(Math.hypot(got[0] - want[0], got[1] - want[1]) < 3, `应该指着 ${want}，实际在 ${got}`);
    await ctx.close();
  });

  it('上雪：没做到就说问题在哪、怎么改，页面被关掉能接着练，全部做到就过关', async () => {
    const { page, ctx, errors } = await open('go/cradle/');
    await page.click('.go-main');
    assert.equal(await text(page, '.go h1'), '杖端平');
    await page.click('.go-main');

    // 口袋里：点一下没有反应，按住才算
    await page.click('.hold');
    assert.equal(await page.locator('.go-ride').count(), 1);

    // 系统关掉页面，再打开还在滑这一步
    await page.reload();
    await page.waitForSelector('.go-ride');
    await hold(page);
    assert.match(await text(page, '.go h1'), /杖都是平的？/);
    // 没做到：先给这一步最常见的问题；不像，再自己认
    await page.click('.go-no');
    assert.match(await text(page, '.go-fix .lead'), /多半是这样/);
    await page.click('.go-text');
    await page.click('.go-pick li:nth-child(2) button');
    assert.match(await text(page, '.go h1'), /内侧手抬高/);
    await page.click('.go-main');
    assert.match(await text(page, '.go .lead'), /记住改法/);

    for (let i = 0; i < 4; i++) {
      await page.click('.go-main');
      await hold(page);
      await page.click('.go-main');
    }
    assert.match(await text(page, '.go-at'), /最后一趟/);
    await page.click('.go-main');
    await hold(page);
    assert.equal(await text(page, '.go-foot .go-main'), '先到这里，下次接着练');
    for (const box of await page.locator('.go-ticks input').all()) await box.check();
    await page.click('.go-main');
    assert.equal(await text(page, '.go h1'), '过关了');
    await page.click('.go-side');
    await page.waitForFunction(() => location.pathname.endsWith('/s/parallel/'));
    assert.match(await text(page, '.rung:has(#cradle-1) header'), /双手抱杖弯[\s\S]*过关/);
    assert.equal(await page.locator('#cradle-1.is-done, #cradle-2.is-done, #cradle-3.is-done, #cradle-4.is-done').count(), 4);
    // 动作页的过关标准，过了关才打勾
    await page.click('.rung:has(#cradle-1) h2 a');
    await page.locator('.pass li svg').first().waitFor();
    await page.goto(`${env.site.url}d/tap/`);
    await page.locator('.pass .todo').first().waitFor();
    assert.equal(await page.locator('.pass li svg').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('上雪滑到一半退出来：动作页的按钮写着接着滑，点进去就在刚才那一步', async () => {
    const { page, ctx, errors } = await open('go/parallel/');
    const big = () => text(page, '.btn-snow-big');
    await page.click('.go-main');
    await page.click('.go-main');
    await hold(page);
    await page.click('.go-no');
    await page.click('.go-foot .go-side:has-text("先往下练")');
    assert.match(await text(page, '.go-at'), /第 2 步/);
    await page.click('.go-close');
    await page.waitForFunction(() => location.pathname.endsWith('/d/parallel/'));
    // 第 1 步还没做到，但是点进去不是第 1 步
    assert.equal(await big(), '接着刚才的地方滑');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('.btn-snow-big').textContent.includes('接着刚才的地方滑'));
    await page.click('.btn-snow-big');
    assert.match(await text(page, '.go-at'), /第 2 步/);
    // 换一天再来，从没做到的那一步练起
    await page.evaluate(() => localStorage.removeItem('yitang.session'));
    await page.goto(`${env.site.url}d/parallel/`);
    assert.equal(await big(), '上雪，从第 1 步开始');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('上雪：打开语音当场念一句，能换声音；出发就念，每 20 秒换一句，停下就不念了', async () => {
    const { page, ctx, errors } = await open('about/');
    await hear(ctx);
    await page.clock.install();
    await page.goto(env.site.url + 'go/cradle/');
    /** 等教练说到第 n 句，再看一共说了哪些 */
    const heard = async (n) => {
      await page.waitForFunction((k) => window.heard.length >= k, n);
      return page.evaluate(() => window.heard);
    };
    /** 只有 Chrome 真的在放 */
    const sounds = async () => SAFARI || (await page.waitForFunction(() => window.player.currentTime > 0.2 && !window.player.error));
    assert.equal(await page.locator('.go-who').count(), 0);
    await page.check('.switch input');
    assert.deepEqual(await heard(1), ['f/cradle 0']);
    await sounds();
    await page.click('.go-who button:has-text("男声")');
    assert.deepEqual(await heard(2), ['f/cradle 0', 'm/cradle 0']);
    await sounds();
    assert.match(await text(page, '.go-who p'), /听听看/);

    // 选过的记得住。一出发就念这一步的，不等
    await page.reload();
    assert.equal(await text(page, '.go-who [aria-pressed="true"]'), '男声');
    await page.click('.go-main');
    await page.click('.go-main');
    assert.deepEqual(await heard(1), ['m/cradle 2']);
    await sounds();
    await page.clock.runFor(20_000);
    await heard(2);
    await page.clock.runFor(20_000);
    await heard(3);
    await page.clock.runFor(20_000);
    assert.deepEqual(await heard(4), ['m/cradle 2', 'm/cradle 3', 'm/cradle 4', 'm/cradle 2']);

    // 停下就闭嘴；没做到再滑一次，先说怎么改
    await hold(page);
    assert.equal(await page.evaluate(() => window.player.paused), true);
    await page.click('.go-no');
    await page.click('.go-main');
    await page.click('.go-main');
    assert.equal((await heard(5)).at(-1), 'm/cradle 4');
    await hold(page);
    await page.click('.go-voice');
    await page.click('.go-main');
    await page.click('.go-main');
    await page.clock.runFor(60_000);
    assert.equal((await heard(5)).length, 5, '关了就不念');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('上雪：滑到一半页面重新打开，手机不让自己出声，点一下接着念；屏幕不肯一直亮着就说清楚', async () => {
    const { page, ctx } = await open('about/');
    await page.evaluate(() => localStorage.setItem('yitang.progress', '{"v":1,"drills":{},"voice":true}'));
    await hear(ctx);
    await ctx.addInitScript(() => {
      // 手指点过才准出声。系统不肯让屏幕一直亮着
      let tapped = false;
      window.addEventListener('click', () => (tapped = true), true);
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        return tapped ? play.call(this) : Promise.reject(new DOMException('', 'NotAllowedError'));
      };
      // iPhone 上，页面打开以后没点过，屏幕常亮也不给
      const request = async () => {
        if (localStorage.dim || !tapped) throw new DOMException('', 'NotAllowedError');
        return { release: async () => {} };
      };
      Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get: () => ({ request }) });
    });
    await page.goto(env.site.url + 'go/tap/');
    assert.match(await text(page, '.switch'), /屏幕会一直亮着，别锁它[^]*会打断别的 App 放的音乐/);
    await page.click('.go-main');
    await page.click('.go-main');
    await page.waitForFunction(() => window.heard.length === 1);
    assert.equal(await text(page, '.go-lit'), '别锁屏，锁了就不念了');

    await page.reload();
    await page.click('.go-ride .go-text:has-text("点一下这里，教练才能一直念")');
    await page.waitForFunction(() => window.heard.length === 1);
    assert.equal(await page.evaluate(() => window.heard[0]), 'f/tap 2');
    await page.locator('.go-lit', { hasText: '别锁屏' }).waitFor();
    assert.equal(await page.locator('.go-text').count(), 0);

    // 点过了还是不给，多半是电量低：直说，不再叫人点
    await page.evaluate(() => (localStorage.dim = '1'));
    await page.reload();
    await page.click('.go-ride .go-text');
    await page.locator('.go-lit', { hasText: '屏幕会自己熄，熄了就不念了' }).waitFor();
    // 锁了屏再打开，会重新要一次
    await page.waitForFunction(() => !navigator.userActivation?.isActive);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.go-text').count(), 0);
    await ctx.close();

    // iOS 18.4 以前，从主屏幕的图标打开的，要到了也不管用，还不报错
    const old = await open('about/', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' });
    await old.ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true }));
    await old.page.goto(env.site.url + 'go/tap/');
    await old.page.locator('.switch', { hasText: '先把自动锁屏调长' }).waitFor();
    await old.ctx.close();
  });

  it('上雪：声音没存下来，手机自己又不会念，出发前和滑的时候都直说；有信号了，再念就好了', async () => {
    const { page, ctx } = await open('about/', { serviceWorkers: 'block' });
    await page.evaluate(() => localStorage.setItem('yitang.progress', '{"v":1,"drills":{},"voice":true}'));
    let cut = true;
    await hear(ctx);
    await ctx.route(/\/voice\/.+\.mp3/, (r) => (cut ? r.abort() : r.fallback()));
    // 有这个功能，却一个声音都没装：一念就报错
    await ctx.addInitScript(() => {
      window.SpeechSynthesisUtterance ??= class { constructor(text) { this.text = text; } };
      const mute = { speaking: false, cancel() {}, getVoices: () => [], speak: (u) => setTimeout(() => u.onerror?.({ error: 'synthesis-failed' })) };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: mute });
    });
    await page.goto(env.site.url + 'go/tap/');
    await page.locator('.go-who p', { hasText: '声音还没存下来' }).waitFor();
    await page.click('.go-main');
    await page.locator('.go-ready .go-back', { hasText: '教练这次不会念' }).waitFor();
    await page.click('.go-main');
    await page.locator('.go-lit', { hasText: '教练念不了' }).waitFor();
    cut = false;
    await hold(page);
    await page.click('.go-main');
    await page.waitForSelector('.go-ready');
    await page.waitForFunction(() => !document.querySelector('.go-ready .go-back'));

    // 开始页上再点一次，放出来了，那句话就收掉
    cut = true;
    await page.goto(env.site.url + 'go/parallel/');
    // 还没念过，不知道手机自己会不会，先不许诺
    await page.locator('.go-who p', { hasText: /再点上面试试。$/ }).waitFor();
    await page.click('.go-who button');
    await page.locator('.go-who p', { hasText: '存好以前不会念' }).waitFor();
    cut = false;
    await page.click('.go-who button');
    await page.locator('.go-who p', { hasText: '点一下，听听看' }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.heard), ['f/parallel 0']);
    await ctx.close();
  });

  it('上雪：每一步都做到了，只差过关标准，直接滑最后一趟就去对', async () => {
    const { page, ctx } = await open('about/');
    await page.evaluate(() => localStorage.setItem('yitang.progress', '{"v":1,"drills":{"tap":{"last":"2026-01-01","times":1,"runs":["y","y","y"]}}}'));
    await page.goto(env.site.url + 'go/tap/');
    await page.click('.go-main:has-text("滑最后一趟，再对标准")');
    assert.match(await text(page, '.go-at'), /最后一趟/);
    await settled(page);
    await page.click('.go-main');
    await hold(page);
    assert.match(await text(page, '.go h1'), /今天都做到了吗/);
    await ctx.close();
  });

  it('首页：第一次来的，一点就到犁式；选过级别就不再提', async () => {
    const { page, ctx } = await open('');
    await page.click('.next-how button:has-text("第一次上雪？从犁式开始")');
    assert.equal(await text(page, '.hero-info h2'), '犁式');
    assert.equal(await page.locator('.next-how button').count(), 0);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('.hero-info h2').textContent === '犁式');
    await ctx.close();
  });

  it('浏览器不让存进度：上雪滑完，结束那一屏就说清楚', async () => {
    const { page, ctx } = await open('about/');
    await page.addInitScript(() => (Storage.prototype.setItem = () => { throw new DOMException('满了', 'QuotaExceededError'); }));
    await page.goto(env.site.url + 'go/tap/');
    await page.click('.go-main');
    while (!(await page.locator('.go-ready .go-at').innerText()).includes('最后一趟')) {
      await page.click('.go-ready .go-side:last-child'); // 跳过
      await settled(page);
    }
    await page.click('.go-main');
    await hold(page);
    await page.click('.go-main');
    await page.waitForSelector('.go-end');
    assert.match(await text(page, '.go-end .go-note'), /关掉页面就没了/);
    await ctx.close();
  });

  it('上雪练更多动作：过了关记在这个动作上，不算进主线，回去还在更多动作里', async () => {
    const { page, ctx, errors } = await open('go/tap/');
    const steps = await page.locator('.go-list li').count();
    await page.click('.go-main');
    // 每一步加最后一趟；没有练过主线，所以没有热身
    for (let i = 0; i < steps; i++) {
      await page.click('.go-main');
      await hold(page);
      await page.click('.go-main');
    }
    assert.match(await text(page, '.go-at'), /最后一趟/);
    await page.click('.go-main');
    await hold(page);
    for (const box of await page.locator('.go-ticks input').all()) await box.check();
    await page.click('.go-main');
    assert.equal(await text(page, '.go h1'), '过关了');
    await page.click('.go-side');
    await page.locator('#tap.on').waitFor();
    assert.match(await text(page, '#tap .extra-name'), /过关/);
    await page.click('.brand');
    await page.waitForSelector('.hero-info');
    assert.equal(await text(page, '.hero-info h2'), '鹤弯');
    assert.equal(await text(page, '.next-how'), '先练这个', '更多动作不算进主线的进度');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('手指往下翻页，经过级别、进度条、滑块都不会改掉它们；横着拖才改', { skip: SAFARI && '只有 Chrome 能模拟真的手指' }, async () => {
    const { page, ctx, errors } = await open('', { viewport: { width: 390, height: 664 } });
    await ready(page);
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    /** 从元素里 at（0..1）的地方按下去，挪 dx、dy */
    const swipe = async (sel, at, dx, dy) => {
      const b = await page.locator(sel).first().boundingBox();
      const [x, y] = [b.x + b.width * at, b.y + b.height / 2];
      await touch('touchStart', x, y);
      for (let i = 1; i <= 10; i++) {
        await touch('touchMove', x + (dx * i) / 10, y + (dy * i) / 10);
        await page.waitForTimeout(16);
      }
      await touch('touchEnd');
      await page.waitForTimeout(150);
    };
    const stage = () => text(page, '.hero-info h2');
    const saved = () => page.evaluate(() => localStorage.getItem('yitang.progress'));
    await swipe('.levels .slider', 0.8, 4, -160);
    assert.ok((await page.evaluate(() => scrollY)) > 60, '页面应该滚下去');
    assert.equal(await stage(), '平行式');
    assert.equal(await saved(), null);
    await page.evaluate(() => scrollTo(0, 0));
    await swipe('.levels .slider', 0.36, 100, 6);
    assert.equal(await stage(), '换弯与小弯');
    // 点一下也行
    const b = await page.locator('.levels .slider').boundingBox();
    await page.touchscreen.tap(b.x + b.width * 0.92, b.y + b.height / 2);
    assert.equal(await stage(), '动态刻滑');

    await page.goto(new URL('d/cradle/', page.url()).href);
    await ready(page);
    const playing = () => page.locator('.play').getAttribute('aria-label');
    assert.equal(await playing(), '停住');
    await swipe('.rail .slider', 0.8, 3, -120);
    assert.equal(await playing(), '停住', '翻页经过，小人应该接着动');
    await page.evaluate(() => scrollTo(0, 0));
    await swipe('.rail .slider', 0.3, 80, 4);
    assert.equal(await playing(), '播放', '横着拖就停下来看');
    await page.click('#tab-tune');
    // 小人贴在屏幕上方，滑块要露在它下面才碰得到
    const show = () => page.locator('.knob').first().evaluate((el) => el.scrollIntoView({ block: 'end' }));
    await show();
    await swipe('.knob .slider', 0.9, 3, -60);
    assert.equal(await text(page, '.verdict strong'), '这是示范动作');
    await show();
    await swipe('.knob .slider', 0.5, -110, 4);
    assert.notEqual(await text(page, '.verdict strong'), '这是示范动作');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('练到一半被打断：首页第一个就给它，点一下接着滑；只练到一半的更多动作也一样', async () => {
    const { page, ctx, errors } = await open('go/stork/');
    await page.click('.go-main');
    await page.click('.go-main');
    await hold(page);
    await page.click('.go-main');
    assert.match(await text(page, '.go-at'), /第 2 步/);
    // 手机收起来，浏览器把页面关了
    await page.goto(new URL('../../', page.url()).href);
    await page.waitForSelector('.next-how:has-text("今天没滑完")');
    assert.match(await text(page, '.next-drill'), /鹤弯[\s\S]*第 2 步/);
    // 别的标签页接着滑，滑到了第 3 步：这里跟着变
    const other = await ctx.newPage();
    await other.goto(`${env.site.url}go/stork/`);
    await other.click('.go-ready .go-side:has-text("跳过")');
    assert.match(await text(other, '.go-at'), /第 3 步/);
    await page.waitForFunction(() => /鹤弯[\s\S]*第 3 步/.test(document.querySelector('.next-drill').innerText));
    await other.click('.go-prev');
    await other.close();
    await page.waitForFunction(() => /鹤弯[\s\S]*第 2 步/.test(document.querySelector('.next-drill').innerText));
    await page.click('.next-act .btn-snow');
    await page.waitForSelector('.go-ready');
    assert.match(await text(page, '.go-at'), /第 2 步/);

    // 第二天再来：不是同一次了，但还是先接着练它
    await page.evaluate(() => localStorage.removeItem('yitang.session'));
    await page.goto(new URL('../../', page.url()).href);
    await page.waitForSelector('.next-how:has-text("上次练到一半")');
    // 自己换一级看看，就给那一级的
    await page.locator('.levels input').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await text(page, '.next-how'), '先练这个');
    await page.keyboard.press('ArrowLeft');
    assert.match(await text(page, '.next-drill'), /鹤弯[\s\S]*第 2 步/);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('首页：标题、小人、卡片说的总是同一级；练习都过了，就去对过关标准', async () => {
    const { page, ctx, errors } = await open('go/stork/');
    // 站点放在哪个地址下都要对：绑了自己的域名，前面就没有 /ski-coach/
    const base = new URL(env.site.url).pathname;
    const seen = async () => ({ level: await text(page, '.hero-info h2'), at: await page.locator('.levels input').inputValue(), card: await text(page, '.next-drill strong'), go: await page.locator('.next-act .btn').getAttribute('href') });
    const keep = (p) => page.evaluate((p) => localStorage.setItem('yitang.progress', JSON.stringify(p)), p);
    const log = (last, runs, passed) => ({ last, times: 1, runs, ...(passed ? { passed: last } : {}) });

    // 选的是平行式，今天却在练鹤弯：整页都到鹤弯
    await page.click('.go-main');
    await keep({ v: 1, stage: 'parallel', drills: {} });
    await page.goto(env.site.url);
    await page.waitForSelector('.next-how:has-text("今天没滑完")');
    assert.deepEqual(await seen(), { level: '鹤弯', at: '4', card: '鹤弯', go: `${base}s/stork/` });
    // 自己拨到别的级别，就听自己的
    await page.locator('.levels input').focus();
    await page.keyboard.press('ArrowRight');
    assert.deepEqual(await seen(), { level: '换弯与小弯', at: '5', card: '换弯平板一拍', go: `${base}s/transition/` });

    // 前几天练的：最近的那个看日期，不看存在哪
    await page.evaluate(() => localStorage.removeItem('yitang.session'));
    await keep({ v: 1, stage: 'stork', drills: { stork: log('2026-01-09', ['y', null, null, null]), 'one-foot': log('2026-01-02', ['y', null, null]), glide: log('2026-01-03', ['y', null, null, null]) } });
    await page.reload();
    await page.waitForSelector('.next-how:has-text("上次练到一半")');
    assert.deepEqual(await seen(), { level: '鹤弯', at: '4', card: '鹤弯', go: `${base}s/stork/` });

    // 四个练习都过了，标准还没对：先对标准，不推下一级的练习
    const done = Object.fromEntries(['parallel', 'cradle', 'thousand-steps', 'hockey-stop'].map((id) => [id, log('2026-01-09', ['y', 'y', 'y', 'y'], true)]));
    await keep({ v: 1, stage: 'parallel', drills: done });
    await page.reload();
    await page.waitForSelector('.next-how:has-text("都过了")');
    assert.deepEqual(await seen(), { level: '平行式', at: '3', card: '对一遍过关标准', go: `${base}s/parallel/#exam` });
    await page.click('.next-act .btn');
    await page.waitForSelector('#exam');
    // 标准也对完了：首页跟着到下一级。再拨回来，会说这一级过关了，往上练哪一级
    for (const box of await page.locator('.ticks input').all()) await box.check();
    await page.goto(env.site.url);
    await page.waitForSelector('.next-how:has-text("先练这个")');
    const up = { card: '单脚直滑', go: `${base}s/stork/` };
    assert.deepEqual(await seen(), { level: '鹤弯', at: '4', ...up });
    await page.locator('.levels input').focus();
    await page.keyboard.press('ArrowLeft');
    await page.waitForSelector('.next-how:has-text("这一级过关了，往上练“鹤弯”")');
    assert.deepEqual(await seen(), { level: '平行式', at: '3', ...up });
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('上雪点错了：连点两下不会跳过，上一步能回去改；按住时碰到第二根手指不算滑完', async () => {
    const { page, ctx } = await open('go/cradle/');
    await page.waitForTimeout(500);
    await settled(page);
    const box = await page.locator('.go-main').boundingBox();
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForSelector('.go-ready:not(.is-settling)');
    assert.match(await text(page, '.go-at'), /第 1 步/);
    assert.equal(await page.locator('.go-prev').count(), 0, '第一步没有上一步');
    await page.evaluate(() => localStorage.removeItem('yitang.session'));
    await page.reload();
    await page.waitForSelector('.go-start');
    await settled(page);
    if (SAFARI) await page.click('.go-main');
    else {
      // 第二下按下去就换了屏，过一会儿才抬手：手指是冲着上一屏去的，还是不算
      const cdp = await ctx.newCDPSession(page);
      const finger = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchStart' ? [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] : [] });
      await finger('touchStart');
      await finger('touchEnd');
      await page.waitForTimeout(80);
      await finger('touchStart');
      await page.waitForTimeout(380);
      await finger('touchEnd');
      await page.waitForTimeout(300);
    }
    assert.equal(await page.locator('.go-ready').count(), 1, '第二下跳过了一屏');
    // 有的读屏软件只发一个点击，没有手指按下：照样能用
    const poke = () => page.evaluate(() => document.querySelector('.go-main').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
    await poke();
    await page.waitForSelector('.go-ride');
    await page.evaluate(() => localStorage.removeItem('yitang.session'));
    await page.reload();
    await settled(page);
    await poke();
    await page.waitForSelector('.go-ready:not(.is-settling)');

    // 两根手指同时碰一下，不到一秒就抬起来
    await page.click('.go-main');
    await page.waitForSelector('.go-ride');
    await page.evaluate(async () => {
      const el = document.querySelector('.hold');
      const r = el.getBoundingClientRect();
      const fire = (type, pointerId, x = r.left + 40) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, clientX: x, clientY: r.top + 40 }));
      for (const id of [1, 2]) fire('pointerdown', id);
      await new Promise((done) => setTimeout(done, 200));
      for (const id of [1, 2]) fire('pointerup', id);
      // 按着滑到按钮外面，也不算
      fire('pointerdown', 3);
      fire('pointermove', 3, r.left - 30);
    });
    await page.waitForTimeout(1300);
    assert.equal(await page.locator('.go-ride').count(), 1, '没按够一秒，不该算滑完');

    // 误点了“做到了”：退回去改成没做到
    await hold(page);
    await page.click('.go-main');
    assert.match(await text(page, '.go-at'), /第 2 步/);
    await page.click('.go-prev');
    assert.match(await text(page, '.go h1'), /杖都是平的？/);
    await page.click('.go-no');
    await page.waitForSelector('.go-fix');
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('yitang.progress')).drills.cradle);
    assert.deepEqual((await saved()).runs, ['n', null, null, null]);

    // 页面开着过了夜：第二天滑的记在第二天。中途在别处记过的那一步，不会被这里的旧答案盖掉
    await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem('yitang.progress'));
      p.drills.cradle.runs[0] = 'y';
      localStorage.setItem('yitang.progress', JSON.stringify(p));
      window.dispatchEvent(new StorageEvent('storage', { key: 'yitang.progress' }));
    });
    await page.evaluate(() => {
      const Real = Date;
      const ahead = 86_400_000;
      globalThis.Date = class extends Real {
        constructor(...a) {
          super(...(a.length ? a : [Real.now() + ahead]));
        }
        static now = () => Real.now() + ahead;
      };
    });
    // 按浏览器的时区算：和跑测试的机器不一定在同一个时区
    const tomorrow = await page.evaluate(() => {
      const [d, two] = [new Date(), (n) => String(n).padStart(2, '0')];
      return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
    });
    await page.click('.go-side'); // 先往下练
    await page.click('.go-main');
    await hold(page);
    await page.click('.go-main');
    await page.waitForSelector('.go-ready');
    assert.deepEqual(await saved(), { last: tomorrow, times: 2, runs: ['y', 'y', null, null] });
    await ctx.close();
  });

  it('上雪：同一步连着两次没做到，就劝退一步；整条路线的第一步没得退', async () => {
    const miss = async (page) => {
      await page.click('.go-main');
      await hold(page);
      await page.click('.go-no');
      await page.waitForSelector('.go-fix');
    };
    const { page, ctx } = await open('go/stork/');
    await page.click('.go-main');
    await page.click('.go-side'); // 跳过第 1 步
    assert.match(await text(page, '.go-at'), /第 2 步/);
    await miss(page);
    assert.equal(await text(page, '.go-foot .go-main'), '再滑这一步');
    await page.click('.go-main');
    await miss(page);
    assert.equal(await text(page, '.go-foot .go-main'), '退回第 1 步');
    await page.click('.go-main');
    assert.match(await text(page, '.go-at'), /第 1 步/);
    // 第 1 步也不行：先练更简单的那个
    await miss(page);
    await page.click('.go-main');
    await miss(page);
    // 只退到缺的那一步，不热身，直接站上去
    assert.equal(await text(page, '.go-foot .go-main'), '先练“单脚直滑”第 3 步');
    await page.click('.go-foot .go-main');
    await page.waitForFunction(() => location.pathname.endsWith('/go/one-foot/'));
    await page.waitForSelector('.go-ready');
    assert.match(await text(page, '.go-at'), /第 3 步/);
    assert.equal(await text(page, '.go-back'), '只练这一步，做到了就回去滑“鹤弯”。');
    // 按手机的“返回”，回到刚才说改法的那一屏；再往前，退过来的还在
    await page.goBack();
    await page.waitForSelector('.go-fix');
    assert.equal(await text(page, '.go-foot .go-main'), '先练“单脚直滑”第 3 步');
    await page.goForward();
    await page.waitForSelector('.go-ready');
    assert.match(await text(page, '.go-at'), /“单脚直滑”第 3 步/);
    // 退过来的这一步还是不行，再退一步：说清楚要练到哪一步才回去
    await miss(page);
    await page.click('.go-main');
    await miss(page);
    await page.click('.go-foot .go-main');
    assert.match(await text(page, '.go-at'), /“单脚直滑”第 2 步/);
    assert.equal(await text(page, '.go-back'), '从这一步练到第 3 步，再回去滑“鹤弯”。');
    // 做到了就回去，接着刚才没做到的那一步
    for (const n of [2, 3]) {
      await settled(page);
      assert.match(await text(page, '.go-at'), new RegExp(`第 ${n} 步`));
      await page.click('.go-main');
      await hold(page);
      await page.click('.go-main');
    }
    assert.equal(await text(page, '.go-end .go-main'), '回去滑“鹤弯”');
    // 手机把页面关了再打开，回去的路还在；首页也说接着滑原来那个
    await page.reload();
    assert.equal(await text(page, '.go-end .go-main'), '回去滑“鹤弯”');
    await page.click('.go-end .go-main');
    await page.waitForFunction(() => location.pathname.endsWith('/go/stork/'));
    await page.waitForSelector('.go-ready');
    assert.match(await text(page, '.go-at'), /第 1 步/);
    // 说不准：只再滑一趟，只盯自查的那一条
    await settled(page);
    await page.click('.go-main');
    await hold(page);
    const asked = await text(page, '.go h1');
    await page.click('.go-side:has-text("说不准")');
    // 叫人再滑一趟，大按钮就是再滑一趟，不是“做到了”
    assert.equal(await text(page, '.go-foot .go-main'), '再滑这一步');
    await settled(page);
    await page.click('.go-foot .go-main');
    await page.waitForSelector('.go-ready');
    assert.ok((await text(page, '.go .lead')).includes(asked));
    await ctx.close();

    const first = await open('go/glide/');
    await first.page.click('.go-main');
    await miss(first.page);
    await first.page.click('.go-main');
    await miss(first.page);
    assert.equal(await text(first.page, '.go-foot .go-main'), '再滑这一步');
    assert.equal(await first.page.locator('.go-note').count(), 0);
    // 摔倒再站起来，和前面几步不相干，也没得退
    for (let n = 2; n <= 4; n++) await first.page.click('.go-side:has-text("往下练"), .go-ready .go-side:has-text("跳过")');
    assert.match(await text(first.page, '.go-at'), /第 4 步/);
    await miss(first.page);
    await first.page.click('.go-main');
    await miss(first.page);
    assert.equal(await text(first.page, '.go-foot .go-main'), '再滑这一步');
    assert.equal(await first.page.locator('.go-note').count(), 0);
    await first.ctx.close();

    // 退回去要把整个练习练完的，开始页就说清楚练完回哪
    const whole = await open('go/cradle/');
    await whole.page.click('.go-main');
    await miss(whole.page);
    await whole.page.click('.go-main');
    await miss(whole.page);
    await whole.page.click('.go-foot .go-main');
    await whole.page.waitForSelector('.go-start');
    assert.equal(await text(whole.page, 'h1'), '平行式中弯');
    assert.equal(await text(whole.page, '.go-back'), '练完这个，再回去滑“双手抱杖弯”。');
    await whole.ctx.close();
  });

  it('上雪：改法叫人先练别的动作，就给那个动作的入口；自己挑过的原因，再没做到时还记得', async () => {
    const { page, ctx, errors } = await open('go/parallel/');
    await page.click('.go-main');
    await page.click('.go-main');
    await hold(page);
    await page.click('.go-no');
    await page.click('.go-text:has-text("不像")');
    await page.click('.go-pick li:nth-child(2) button');
    assert.match(await text(page, '.go h1'), /双手抱杖弯/);
    assert.equal(await text(page, '.go-foot .go-main'), '去滑“双手抱杖弯”');
    await page.click('.go-side'); // 先不去，再滑这一步
    await page.click('.go-main');
    await hold(page);
    await page.click('.go-no');
    assert.match(await text(page, '.go h1'), /双手抱杖弯/, '不该又回到已经说过不像的那一条');
    await page.click('.go-foot .go-main');
    await page.waitForFunction(() => location.pathname.endsWith('/go/cradle/'));
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('前进后退：回到原来的位置，标题跟着换', async () => {
    const { page, ctx } = await open('');
    await page.waitForLoadState('load');
    const row = page.locator('a[href$="/d/pivot-slip/"]');
    await row.scrollIntoViewIfNeeded();
    const y = await page.evaluate(() => scrollY);
    assert.ok(y > 500);
    await row.click();
    await page.waitForFunction(() => document.title.startsWith('变向横滑降'));
    await page.waitForFunction(() => scrollY === 0);
    await page.goBack();
    await page.waitForFunction((v) => Math.abs(scrollY - v) < 40, y);
    assert.match(await page.title(), /^逐弯/);
    await page.goForward();
    await page.click('.crumb');
    await page.waitForFunction(() => location.pathname.endsWith('/s/transition/'));
    await page.click('.crumb');
    await page.waitForFunction(() => location.hash === '#transition' && Math.abs(document.getElementById('transition').getBoundingClientRect().top) < 60);
    await ctx.close();
  });

  it('不认识的地址：说明情况，给出回去的路', async () => {
    const { page, ctx } = await open('d/nope/');
    assert.equal(await text(page, 'h1'), '这条道没开放');
    await page.click('.missing .btn');
    await page.waitForSelector('.hero');
    await ctx.close();
  });

  it('进度：复制成链接，在另一台手机上打开就并进去；清除要确认', async () => {
    const saved = { v: 1, stage: 'transition', drills: { cradle: { last: '2027-01-09', times: 2, runs: ['y', 'y', 'y', 'y'], passed: '2027-01-09' } }, exams: { stork: [true, false, true, false] } };
    const { page, ctx, errors } = await open('about/', SAFARI ? {} : { permissions: ['clipboard-read', 'clipboard-write'] });
    // Safari 的内核不让测试读剪贴板：照样真的写进去，另外记一份来核对
    if (SAFARI)
      await ctx.addInitScript(() => {
        const write = navigator.clipboard.writeText.bind(navigator.clipboard);
        navigator.clipboard.writeText = (s) => write((window.copied = s));
        navigator.clipboard.readText = async () => window.copied;
      });
    await page.evaluate((p) => localStorage.setItem('yitang.progress', JSON.stringify(p)), saved);
    await page.reload();
    await page.click('button:text-is("复制进度")');
    await page.locator('.keep', { hasText: '复制好了' }).waitFor();
    const url = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(url, /\/about\/#p=1~transition~\.\d+~cradle\./);

    // 另一台手机：直接打开链接
    const other = await open(url.slice(url.indexOf('about/')));
    await other.page.locator('.keep', { hasText: '练过 1 个，过关 1 个' }).waitFor();
    assert.equal(await other.page.evaluate(() => localStorage.getItem('yitang.progress')), null, '没点之前不能写进去');
    await other.page.click('button:text-is("并进来")');
    assert.deepEqual(await other.page.evaluate(() => JSON.parse(localStorage.getItem('yitang.progress'))), saved);
    assert.ok(!other.page.url().includes('#p='));
    await other.ctx.close();

    // 链接被截断：说清楚少了一截。先不回答，刷新以后还会问
    const cut = await open(url.slice(url.indexOf('about/'), -4));
    await cut.page.locator('.keep', { hasText: '少了一截' }).waitFor();
    await cut.page.reload();
    await cut.page.locator('.keep', { hasText: '少了一截' }).waitFor();
    await cut.page.click('button:text-is("取消")');
    assert.ok(!cut.page.url().includes('#p='));
    await cut.ctx.close();

    // 在微信里打开：提醒换到手机浏览器再并
    const chat = await open(url.slice(url.indexOf('about/')), { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 MicroMessenger/8.0.50' });
    await chat.page.locator('.keep', { hasText: '在浏览器打开' }).waitFor();
    // 先并了也不要紧：链接还在，再换到手机浏览器，进度照样跟过去
    await chat.page.click('button:text-is("并进来")');
    await chat.page.locator('.keep', { hasText: '并好了' }).waitFor();
    assert.ok(chat.page.url().includes('#p='));
    await chat.ctx.close();

    // 有的 App 把 # 写成 %23
    const odd = await open(url.slice(url.indexOf('about/')).replace('#', '%23'));
    await odd.page.locator('.keep', { hasText: '练过 1 个，过关 1 个' }).waitFor();
    assert.ok(odd.page.url().includes('about/#p='));
    await odd.ctx.close();

    // 主屏幕里的那一个：粘贴
    const home = await open('about/');
    await home.page.click('button:text-is("粘贴进度")');
    await home.page.fill('.keep-field textarea', '随便一段话');
    await home.page.click('button:text-is("并进来")');
    assert.match(await text(home.page, '#keep-bad'), /没有认得的进度/);
    await home.page.fill('.keep-field textarea', url);
    await home.page.click('button:text-is("并进来")');
    await home.page.locator('.keep', { hasText: '并好了' }).waitFor();
    await home.ctx.close();

    await page.click('button:text-is("清除进度")');
    await page.click('button:text-is("取消")');
    assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('yitang.progress')).drills.cradle));
    await page.evaluate(() => localStorage.setItem('yitang.session', '{}'));
    await page.click('button:text-is("清除进度")');
    await page.click('button:text-is("清掉")');
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('yitang.progress')).drills), {});
    assert.equal(await page.evaluate(() => localStorage.getItem('yitang.session')), null, '练到一半的那次也要清掉');
    assert.equal(await text(page, '.keep'), '进度清掉了。');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('iPhone：首页提示放到主屏幕，在别的 App 里点开的就叫人换到浏览器，关掉以后不再出现', async () => {
    const { page, ctx } = await open('');
    await page.waitForSelector('.next-act');
    assert.equal(await page.locator('.tip').count(), 0, '不是 iPhone 就不提示');
    await ctx.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'standalone', { get: () => false });
      if (localStorage.app) delete Navigator.prototype.serviceWorker;
    });
    await page.evaluate(() => (localStorage.app = '1'));
    await page.reload();
    assert.match(await text(page, '.tip'), /现在是在 App 里打开的[^]*在浏览器打开/);
    await page.evaluate(() => delete localStorage.app);
    await page.reload();
    assert.match(await text(page, '.tip'), /添加到主屏幕/);
    await page.click('.tip button');
    await page.reload();
    await page.waitForSelector('.next-act');
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.tip').count(), 0);
    await ctx.close();
  });
});

