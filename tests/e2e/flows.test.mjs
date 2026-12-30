/** 主要流程：选级别、看动作、上雪练、前进后退 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hold, open, ready, SAFARI, settled, setup, text } from './browser.mjs';

setup();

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
    assert.match(await text(page, '.now'), /^1\s*平地单脚站$/);

    // 鹤弯：外脚吃满，内脚离地
    await page.click('#stork-3 .run-name');
    assert.equal(await on(), 'stork-3');
    await page.waitForFunction(() => document.querySelector('.gauge .off span')?.textContent === '内脚');
    const run = page.locator('#stork-3 .run');
    for (const word of ['滑多少', '做到', '没做到', '改法']) assert.ok(await run.locator('dt', { hasText: word }).first().isVisible(), word);

    // 看错的样子，再看对的
    await page.click('#stork-1 .run-name');
    const right = await label();
    const see = page.locator('#stork-1 .run-act .btn-line');
    await see.click();
    assert.match(await label(), /常见错误/);
    await page.locator('.pin-wrong').waitFor();
    await see.click();
    assert.equal(await label(), right);

    // 做到了：记一笔，展开下一步
    await page.click('#stork-1 .run-act .btn');
    assert.equal(await on(), 'stork-2');
    assert.match(await text(page, '#stork-1 .run-mark'), /做到了/);
    assert.match(await text(page, '.ladder .panel > p'), /做到了 1 步/);
    // 还是不行：退回上一步
    await page.click('#stork-2 .step-back');
    assert.equal(await on(), 'stork-1');

    // 做不到：从问题直接退回对应的那一步
    await page.locator('.stuck .step-back').first().click();
    assert.equal(await on(), 'one-foot-3');
    await page.waitForFunction(() => {
      const box = document.getElementById('one-foot-3').getBoundingClientRect();
      return box.top > 0 && box.top < innerHeight;
    });

    // 过关标准：全勾上才有下一级的入口，刷新还在
    assert.equal(await page.locator('.exam .btn').count(), 0);
    for (const box of await page.locator('.ticks input').all()) await box.check();
    assert.match(await text(page, '.exam-done'), /鹤弯过关了/);
    await page.reload();
    await ready(page);
    assert.equal(await page.locator('.ticks input:checked').count(), await page.locator('.ticks input').count());
    assert.equal(await on(), 'one-foot-1', '从还没做到的第一步接着看');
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
    assert.equal(await text(page, '.now'), '八字爬坡');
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
    assert.equal(await page.evaluate(() => location.hash), '');
    await page.click('.ladder-more');
    assert.equal(await on(), 'herringbone');
    await page.locator('.stuck .step-back').first().click();
    assert.equal(await page.locator('.runs > .on').count(), 1);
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
    assert.match(await page.locator('.rail input').getAttribute('aria-valuetext'), /(左|右)弯，(换弯|入弯|弯中|出弯)：.+/);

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

    await page.click('#tab-tune');
    assert.equal(await text(page, '.verdict strong'), '这是示范动作');
    const fore = page.locator('.knob', { hasText: '前后重心' }).locator('input');
    await fore.focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft');
    assert.equal(await text(page, '.verdict strong'), '坐到后面去了');
    await page.click('.tune .btn-line');
    assert.equal(await text(page, '.verdict strong'), '这是示范动作');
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
    assert.match(await text(page, '.go-note'), /记住改法/);

    for (let i = 0; i < 4; i++) {
      await page.click('.go-main');
      await hold(page);
      await page.click('.go-main');
    }
    assert.match(await text(page, '.go-at'), /最后一趟/);
    await page.click('.go-main');
    await hold(page);
    assert.equal(await text(page, '.go-foot .go-main'), '还差一点，下次接着练');
    for (const box of await page.locator('.go-ticks input').all()) await box.check();
    await page.click('.go-main');
    assert.equal(await text(page, '.go h1'), '过关了');
    await page.click('.go-side');
    await page.waitForFunction(() => location.pathname.endsWith('/s/parallel/'));
    assert.match(await text(page, '.rung:has(#cradle-1) header'), /双手抱杖弯[\s\S]*过关/);
    assert.equal(await page.locator('#cradle-1.is-done, #cradle-2.is-done, #cradle-3.is-done, #cradle-4.is-done').count(), 4);
    assert.deepEqual(errors, []);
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

  it('上雪点错了：连点两下不会跳过，上一步能回去改；按住时碰到第二根手指不算滑完', async () => {
    const { page, ctx } = await open('go/cradle/');
    await page.waitForTimeout(500);
    await settled(page);
    const box = await page.locator('.go-main').boundingBox();
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForSelector('.go-ready:not(.is-settling)');
    assert.match(await text(page, '.go-at'), /第 1 步/);
    assert.equal(await page.locator('.go-prev').count(), 0, '第一步没有上一步');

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
    const tomorrow = new Date(Date.now() + 86_400_000);
    await page.clock.setSystemTime(tomorrow);
    await page.click('.go-side'); // 先往下练
    await page.click('.go-main');
    await hold(page);
    await page.click('.go-main');
    await page.waitForSelector('.go-ready');
    const two = (n) => String(n).padStart(2, '0');
    assert.deepEqual(await saved(), { last: `${tomorrow.getFullYear()}-${two(tomorrow.getMonth() + 1)}-${two(tomorrow.getDate())}`, times: 2, runs: ['y', 'y', null, null] });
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
    assert.equal(await text(page, '.go-foot .go-main'), '先练“单脚直滑”');
    await page.click('.go-foot .go-main');
    await page.waitForFunction(() => location.pathname.endsWith('/go/one-foot/'));
    await ctx.close();

    const first = await open('go/glide/');
    await first.page.click('.go-main');
    await miss(first.page);
    await first.page.click('.go-main');
    await miss(first.page);
    assert.equal(await text(first.page, '.go-foot .go-main'), '再滑这一步');
    assert.equal(await first.page.locator('.go-note').count(), 0);
    await first.ctx.close();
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
    assert.match(await page.title(), /^一趟/);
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
    await chat.ctx.close();

    // 主屏幕里的“一趟”：粘贴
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
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('iPhone：首页提示放到主屏幕，关掉以后不再出现', async () => {
    const { page, ctx } = await open('');
    await page.waitForSelector('.next-act');
    assert.equal(await page.locator('.tip').count(), 0, '不是 iPhone 就不提示');
    await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => false }));
    await page.reload();
    await page.click('.tip button');
    await page.reload();
    await page.waitForSelector('.next-act');
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.tip').count(), 0);
    await ctx.close();
  });
});

