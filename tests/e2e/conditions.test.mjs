/** 条件不好的时候：断网、网慢、旧标签页没关、存不了、夜间模式、字号调大、没有 WebGL、没有脚本、减弱动态效果 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createSecure } from 'node:https';
import { describe, it } from 'node:test';
import { serve } from '../../scripts/serve.mjs';
import { SAFARI, env, hear, hold, launch, open, ready, settled, setup, text } from './browser.mjs';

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

  it('断网：看过的动作，照样是教练的声音；没看过的，换手机自己的声音念同一句', async () => {
    const { page, ctx } = await open('about/');
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15_000 });
    await page.evaluate(() => localStorage.setItem('yitang.progress', '{"v":1,"drills":{},"voice":true}'));
    await hear(ctx);
    await page.goto(`${env.site.url}d/tap/`);
    const kept = () => page.evaluate(async () => (await (await caches.open('yitang-voice')).keys()).map((r) => r.url));
    for (let i = 0; i < 100 && !(await kept()).length; i++) await page.waitForTimeout(200);
    assert.match((await kept()).join(), /^[^,]+\/voice\/f\/tap\.mp3\?\w{8}$/);
    await ctx.setOffline(true);
    for (const [id, first] of [['tap', 'f/tap 2'], ['railroad', '直着滑，脚踝往左压一点，再往右压一点。']]) {
      await page.goto(`${env.site.url}go/${id}/`);
      await page.click('.go-main');
      await page.click('.go-main');
      await page.waitForFunction(() => window.heard.length);
      assert.equal(await page.evaluate(() => window.heard[0]), first);
    }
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
    // 说明里告诉人：离线要用的存好了
    await page.locator('.stored', { hasText: '已经存好了' }).waitFor();
    await ctx.close();
  });

  /** 打开过一次以后又发了新版本：外壳和离线脚本都变了 */
  async function released(t, b) {
    mkdirSync('.work', { recursive: true });
    const dir = mkdtempSync('.work/e2e-');
    cpSync('dist', dir, { recursive: true });
    const shell = readdirSync(dir).find((f) => /^shell-/.test(f));
    const copy = (from, to, edit) => writeFileSync(`${dir}/${to}`, edit(readFileSync(`${dir}/${from}`, 'utf8')));
    const site = await serve({ dir });
    // 中途失败也要关，不然整个测试进程不会退出
    t.after(() => {
      site.close();
      rmSync(dir, { recursive: true, force: true });
    });
    const { page, ctx } = await open(site.url + 'about/', {}, b);
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15_000 });
    assert.equal((await page.evaluate(() => caches.keys())).length, 1);
    copy(shell, 'shell-next.html', (s) => s.replace('<title>', '<meta name="release" content="next" /><title>'));
    copy('sw.js', 'sw.js', (s) => s.replace(/(NAME \+ '-)[0-9a-f]+/, '$1next').replaceAll(shell, 'shell-next.html'));
    return { page, ctx, site };
  }

  /** 1.2.0 和更早的页面，自己不会换到新版本，要靠新的离线脚本替它打开 */
  async function oldPage(ctx) {
    const page = await ctx.newPage();
    page.setDefaultTimeout(15_000);
    await page.addInitScript(() => {
      const listen = ServiceWorkerContainer.prototype.addEventListener;
      ServiceWorkerContainer.prototype.addEventListener = function (name, ...rest) {
        if (name !== 'controllerchange') listen.call(this, name, ...rest);
      };
    });
    return page;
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

    // 按钮点下去变成什么样，先记下来：页面马上要重新打开。
    // 要用真的点击：在页面里直接触发，会正好撞上刚回到这一页时要的图，挂着调试器的浏览器有时就要等 30 秒才换
    await page.evaluate(() => {
      const yes = document.querySelector('.update button');
      yes.addEventListener('click', () => (sessionStorage.said = `${yes.textContent}，${yes.disabled}`));
    });
    await page.click('.update button');
    await page.waitForSelector('meta[name="release"]', { state: 'attached' });
    assert.equal(await page.evaluate(() => sessionStorage.said), '正在换，true', '点了马上有反应，不能再点');
    assert.deepEqual(await page.evaluate(() => caches.keys()), ['yitang-next']);
    await ctx.close();
  });

  it('打开新版本才有的页面：不停在“没开放”，直接换到新版本', async (t) => {
    const { page, ctx, site } = await released(t);
    await page.goto(`${site.url}s/moguls/`);
    await page.waitForSelector('meta[name="release"]', { state: 'attached' });
    // 网页里自带一条藏着的“还在下载”，脚本跑起来才删。真要误报“有新版本”，也在那以后
    await page.waitForSelector('#waiting', { state: 'detached' });
    await page.waitForTimeout(500);
    assert.equal(await page.locator('.update').count(), 0);
    await ctx.close();
  });

  it('别的标签页点了更新：没关的旧页面也换过去，不会拿旧内容盖掉进度', async (t) => {
    const { page, ctx, site } = await released(t);
    const old = await oldPage(ctx);
    const now = await ctx.newPage();
    for (const p of [old, now]) await p.goto(`${site.url}s/wedge/`);
    await page.reload();
    // 三个 3D 页面同时开着，机器忙的时候新版本要多装一会儿
    await page.locator('.update button', { hasText: '更新' }).click({ timeout: 30_000 });
    for (const p of [page, old, now]) await p.waitForSelector('meta[name="release"]', { state: 'attached' });
    await ctx.close();
  });

  it('换了域名：新网站能用了才说，连不上就不走，过去以后进度自动并好；旧地址还打得开，还能再带一次', async (t) => {
    mkdirSync('.work', { recursive: true });
    const dir = mkdtempSync('.work/e2e-');
    const [key, cert] = [`${dir}/key.pem`, `${dir}/cert.pem`];
    execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '2', '-subj', '/CN=127.0.0.1', '-keyout', key, '-out', cert], { stdio: 'ignore' });
    const tls = { key: readFileSync(key), cert: readFileSync(cert) };
    const [old, plain, next] = [await serve(), await serve(), await serve({ tls })];
    const servers = [old, plain, next];
    // 新网站要用另一个主机名，和真的一样：主机名相同时，Safari 不再打开旧网站离线存着的那一份
    const there = next.url.replace('127.0.0.1', 'localhost');
    // 中途失败也要关，不然整个测试进程不会退出
    t.after(() => {
      for (const s of servers) s.close();
      rmSync(dir, { recursive: true, force: true });
    });
    // 域名绑好了，Site 还没重新跑：新地址上还是照旧地址做的那一份
    const stale = createSecure(tls, (_, res) => res.writeHead(200, { 'access-control-allow-origin': '*' }).end("const BASE = '/old/';"));
    await new Promise((done) => stale.listen(0, '127.0.0.1', done));
    servers.push(stale);

    const { page, ctx, errors } = await open(old.url + 'about/', { ignoreHTTPSErrors: true });
    await ctx.addInitScript(() => {
      if (location.protocol === 'about:' || !sessionStorage.icon) return;
      Object.defineProperty(Navigator.prototype, 'standalone', { get: () => sessionStorage.icon === 'iPhone' });
      Object.defineProperty(Clipboard.prototype, 'writeText', { value: async (s) => (window.copied = s) });
      const ask = window.matchMedia;
      window.matchMedia = (q) => (q.includes('standalone') ? { matches: true } : ask.call(window, q));
    });
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15_000 });
    await page.evaluate(() => localStorage.setItem('yitang.progress', '{"v":1,"drills":{"tap":{"last":"2026-12-30","times":2,"runs":["y","y",null]}}}'));
    /** 重新打开旧地址，等它问完有没有搬家 */
    const back = async (path = 'about/') => {
      const asked = page.waitForRequest((r) => r.method() === 'HEAD');
      await page.goto('about:blank');
      await page.goto(old.url + path);
      await asked;
    };
    const quiet = async (why) => {
      await back();
      await page.waitForTimeout(700);
      assert.equal(await page.locator('.update').count(), 0, why);
    };
    const bar = (hasText) => page.locator('.update', { hasText }).waitFor();
    await quiet('没搬家');
    assert.deepEqual(errors, []);

    // 绑了域名以后，GitHub 把旧地址整个转走，路径和参数原样带着
    let to = plain.url;
    const { port } = new URL(old.url);
    old.close();
    const hop = createServer((req, res) => to && res.writeHead(301, { location: new URL(req.url, to).href }).end());
    await new Promise((done) => hop.listen(port, '127.0.0.1', done));
    servers.push(hop);
    await quiet('还没有 HTTPS，过去记的进度以后会丢');
    to = `https://127.0.0.1:${stale.address().port}`;
    await quiet('新网站还没重新生成，页面是坏的');

    to = there;
    await back();
    await bar('网站换地址了');
    // 提示出来以后没信号了：人留在这里，不会撞上报错页
    await ctx.setOffline(true);
    await page.click('.update button');
    await bar('还连不上');
    await ctx.setOffline(false);
    // 网卡住，一直没有回音：过一会儿也算连不上，按钮还能再点
    to = '';
    await page.click('.update button');
    await bar('正在过去');
    await page.locator('.update button:enabled', { hasText: '过去' }).waitFor();
    to = there;
    hop.closeAllConnections();
    await page.click('.update button');
    /** 到了新网站，进度已经并好，地址里不留搬家的记号：转发给别人，不能一打开就并进去 */
    const arrived = async () => {
      await page.waitForURL(`${there}about/#data`);
      await page.locator('.keep', { hasText: '并好了。现在练过 1 个' }).waitFor();
      const { drills } = await page.evaluate(() => JSON.parse(localStorage.getItem('yitang.progress')));
      assert.deepEqual(drills.tap.runs, ['y', 'y', null]);
    };
    await arrived();
    await back('d/tap/');
    await ready(page);
    await bar('网站换地址了');
    await page.click('.update button');
    await arrived();

    // 旧版本里没有的页，直接换到新网站。按“返回”是回到前一页，不会又被带过来
    await back();
    await page.goto(old.url + 'later/');
    await page.waitForURL(`${there}later/`);
    await page.goBack();
    await page.waitForURL(`${old.url}about/`);

    // 从主屏幕的图标打开的：安卓过去以后重新加一个图标；iPhone 的图标各存各的，要把进度复制过去
    await back();
    await page.evaluate(() => (sessionStorage.icon = '安卓'));
    await back();
    await bar('重新添加到主屏幕');
    await page.evaluate(() => (sessionStorage.icon = 'iPhone'));
    await back();
    await page.click('.update button:text-is("怎么搬")');
    await bar('新地址复制好了，带着进度');
    assert.ok((await page.evaluate(() => window.copied)).startsWith(`${there}about/#p=1~~.`));
    await page.click('.update button');
    assert.equal(await page.locator('.update').count(), 0);
    await ctx.close();
  });

  it('旧页面被重新打开：还停在滑到一半的那一屏，按“返回”也不会回到旧版本', { skip: SAFARI && '要浏览器有 navigation，Safari 26.2 起才有' }, async (t) => {
    // 测试时默认关着往返缓存，手机上是开着的：按“返回”，离开的页面会原样回来
    const b = await launch({ ignoreDefaultArgs: ['--disable-back-forward-cache'] });
    t.after(() => b.close());
    const { page, ctx, site } = await released(t, b);
    // 从首页点进去滑。离线脚本只知道这个标签页最初打开的是首页
    const old = await oldPage(ctx);
    await old.goto(site.url);
    await old.click('.next-act .btn-snow');
    for (let i = 0; i < 2; i++) {
      await settled(old);
      await old.click('.go-main');
    }
    await old.waitForSelector('.go-ride');
    const was = [old.url(), await text(old, 'h1')];

    await page.reload();
    await page.locator('.update button', { hasText: '更新' }).click({ timeout: 30_000 });
    await old.waitForSelector('meta[name="release"]', { state: 'attached' });
    await old.waitForSelector('.go-ride');
    assert.deepEqual([old.url(), await text(old, 'h1')], was);
    await old.goBack();
    await old.waitForSelector('meta[name="release"]', { state: 'attached' });
    assert.equal(old.url(), was[0]);
    await ctx.close();
  });

  it('3D 引擎没下载下来：说清楚是网的问题，网好了再试一次就有了', async () => {
    const { page, ctx } = await open('about/', { serviceWorkers: 'block' });
    await page.route('**/stage-*.js', (r) => r.abort());
    // 小人没来，换了步子，大字也跟着换
    await page.goto(`${env.site.url}s/wedge/`);
    await page.waitForSelector('.viewer.is-cut');
    await page.click('#straight-1 .run-name');
    await page.locator('.caption', { hasText: '先压住鞋舌，再放板子走' }).waitFor();

    await page.goto(`${env.site.url}d/cradle/`);
    await page.waitForSelector('.viewer.is-cut');
    assert.match(await text(page, '.viewer-note'), /没下载下来/);
    // 网还断着就重新打开，连文字都会变成浏览器的断网页
    await ctx.setOffline(true);
    await page.click('.viewer-note button');
    await page.locator('.viewer-note', { hasText: '还没网' }).waitFor();
    assert.equal(await text(page, 'h1'), '双手抱杖弯');
    // 静态图摆的是对的姿势，小人来了才挂“错的”
    await page.click('#tab-wrong');
    assert.match(await text(page, '.viewer-note'), /^图上是对的样子/);
    assert.equal(await page.locator('.signs').count(), 0);
    await ctx.setOffline(false);
    await page.unroute('**/stage-*.js');
    await page.click('.viewer-note button');
    await ready(page);
    assert.equal(await page.locator('.viewer-note').count(), 0);
    assert.equal(await text(page, '.pin-wrong'), '杖跟着板头转');
    await ctx.close();
  });

  it('小人还没来就拖进度：黄点跟着走，小人来了停在那儿', async () => {
    const { page, ctx } = await open('about/', { serviceWorkers: 'block' });
    let let3D;
    const gate = new Promise((ok) => (let3D = ok));
    await page.route('**/stage-*.js', async (r) => {
      await gate;
      await r.continue();
    });
    await page.goto(`${env.site.url}d/cradle/`);
    await page.locator('.rail input').fill('600');
    assert.equal(await page.locator('.dot').evaluate((x) => x.style.left), '60%');
    let3D();
    await ready(page);
    assert.equal(await page.locator('.rail input').inputValue(), '600');
    assert.equal(await page.locator('.play').getAttribute('aria-label'), '播放');
    await ctx.close();
  });

  it('脚本一直没到：过几秒说一声，给出重新打开的路；正常时不出现', async () => {
    const { page, ctx } = await open('d/cradle/', { serviceWorkers: 'block' });
    assert.equal(await page.locator('#waiting').count(), 0);
    await page.route('**/index-*.js', (r) => r.abort());
    await page.goto(`${env.site.url}s/wedge/`);
    assert.equal(await page.locator('#waiting').isVisible(), false);
    await page.addStyleTag({ content: '.waiting, .waiting a { animation-delay: 0.1s !important; }' });
    await page.locator('#waiting', { hasText: '重新打开' }).waitFor();
    await page.unroute('**/index-*.js');
    await page.click('#waiting a');
    await page.waitForSelector('#waiting', { state: 'detached' });
    assert.equal(page.url(), `${env.site.url}s/wedge/`);
    await ctx.close();
  });

  it('脚本没到就打了勾：接手以后补存，正开着的那一步不动，原来的进度还在', async () => {
    const { page, ctx } = await open('about/', { serviceWorkers: 'block' });
    await page.evaluate(() => localStorage.setItem('yitang.progress', '{"v":1,"drills":{"tap":{"last":"2026-12-30","times":2,"runs":["y","y",null]}}}'));
    let go;
    const held = new Promise((ok) => (go = ok));
    await page.route('**/index-*.js', async (r) => {
      await held;
      await r.continue();
    });
    await page.goto(`${env.site.url}s/wedge/`, { waitUntil: 'commit' });
    await page.locator('#glide-1 .did input').check();
    await page.locator('.ticks input').nth(1).check();
    go();
    await page.locator('#glide-1.on.is-done').waitFor();
    await page.reload();
    await page.locator('#glide-1.is-done').waitFor();
    assert.deepEqual(await page.locator('.ticks input').evaluateAll((all) => all.map((x) => x.checked)), [false, true, false, false]);
    const { drills } = await page.evaluate(() => JSON.parse(localStorage.getItem('yitang.progress')));
    assert.deepEqual(drills.tap, { last: '2026-12-30', times: 2, runs: ['y', 'y', null] });
    await ctx.close();
  });

  it('脚本没到时点“重新打开”：链接里带着的进度还在', { skip: SAFARI && '要浏览器有 navigation，Safari 26.2 起才有' }, async () => {
    const { page, ctx } = await open('icon.svg', { serviceWorkers: 'block' });
    const url = `${env.site.url}about/#p=1~wedge~glide.20270109.1.yyyy.20270109`;
    await page.route('**/index-*.js', (r) => r.abort());
    await page.goto(url);
    await page.addStyleTag({ content: '.waiting, .waiting a { animation-delay: 0.1s !important; }' });
    // 再打开一次还是没到，就再点一次
    await page.click('#waiting a');
    await page.waitForLoadState();
    await page.addStyleTag({ content: '.waiting, .waiting a { animation-delay: 0.1s !important; }' });
    await page.unroute('**/index-*.js');
    await page.click('#waiting a');
    await page.locator('.keep', { hasText: '并进这台设备吗' }).waitFor();
    assert.equal(page.url(), url);
    await ctx.close();
  });

  it('粘贴旧版本复制的链接：看不出全不全，先报数目，点了才并', async () => {
    const { page, ctx } = await open('about/');
    await page.click('button:text-is("粘贴进度")');
    await page.fill('.keep-field textarea', `${env.site.url}about/#p=1~wedge~glide.20270109.1.yyyy.20270109`);
    await page.click('button:text-is("并进来")');
    await page.locator('.keep', { hasText: '练过 1 个，过关 1 个' }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('yitang.progress')), null, '没点之前不能写进去');
    assert.match(await text(page, '.keep'), /旧版/);
    await page.click('button:text-is("并进来")');
    await page.locator('.keep', { hasText: '并好了' }).waitFor();
    await ctx.close();
  });

  it('拖条：上一根手指没说“抬起来”，换一根手指照样能拖', async () => {
    const { page, ctx } = await open('');
    const level = await page.evaluate(() => {
      const bar = document.querySelector('.levels .slider');
      const { left, top, width } = bar.getBoundingClientRect();
      const send = (type, pointerId, at) => bar.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: left + width * at, clientY: top + 5 }));
      send('pointerdown', 1, 0.1);
      send('pointerdown', 2, 0.1);
      for (const at of [0.3, 0.6, 0.95]) send('pointermove', 2, at);
      send('pointerup', 2, 0.95);
      return bar.querySelector('input').value;
    });
    assert.equal(level, '7');
    await ctx.close();
  });

  it('停着的时候显存被系统收走：先露出静态图，还回来以后画面还在', async () => {
    const { page, ctx } = await open('d/cradle/', { reducedMotion: 'reduce' });
    await ready(page);
    const shot = async () => (await page.locator('.viewer').screenshot()).length;
    const full = await shot();
    await page.evaluate(() => (window.gone = document.querySelector('.viewer canvas').getContext('webgl2').getExtension('WEBGL_lose_context')).loseContext());
    await page.locator('.viewer.is-loading img').waitFor(); // 看得见才算
    await page.evaluate(() => window.gone.restoreContext());
    await ready(page);
    assert.ok((await shot()) > full * 0.8, '恢复以后画面是空的');
    await ctx.close();
  });

  it('浏览器不让存：第一次没存进去就说，并入进度时也不说“并好了”', async () => {
    const { page, ctx } = await open('icon.svg');
    await ctx.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('满了', 'QuotaExceededError');
      };
    });
    await page.goto(`${env.site.url}s/wedge/`);
    await page.click('.exam li label');
    await page.locator('.update', { hasText: '不让保存' }).waitFor();
    await page.click('.update button');
    assert.equal(await page.locator('.update').count(), 0);
    await page.goto(`${env.site.url}about/#p=1~wedge~glide.20270109.1.yyyy.20270109`);
    await page.reload();
    await page.click('button:text-is("并进来")');
    assert.match(await text(page, '.keep'), /关掉页面就没了/);
    await ctx.close();
  });

  /** 两张截图差在哪：几个点、在哪一块、头一个点的颜色。一样就是空的。零星几个点不算，Safari 的内核有时在角上画一个灰点 */
  const differ = (page, ...pair) =>
    page.evaluate(
      async (both) => {
        const [a, b] = await Promise.all(
          both.map(async (s) => {
            const img = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]));
            const g = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d');
            g.drawImage(img, 0, 0);
            return g.getImageData(0, 0, img.width, img.height);
          }),
        );
        if (a.width !== b.width || a.height !== b.height) return `大小不同：${a.width}×${a.height}，${b.width}×${b.height}`;
        const off = [];
        for (let i = 0; i < a.data.length; i += 4) if ([0, 1, 2].some((k) => a.data[i + k] !== b.data[i + k])) off.push(i / 4);
        if (off.length < 20) return '';
        const [xs, ys] = [off.map((i) => i % a.width), off.map((i) => Math.floor(i / a.width))];
        const rgb = (d) => d.data.slice(off[0] * 4, off[0] * 4 + 3).join();
        const [lo, hi] = [(v) => v.reduce((m, x) => Math.min(m, x)), (v) => v.reduce((m, x) => Math.max(m, x))];
        return `${off.length} 个点，横 ${lo(xs)}–${hi(xs)}、竖 ${lo(ys)}–${hi(ys)}，头一个 ${rgb(a)} → ${rgb(b)}`;
      },
      pair.map((s) => s.toString('base64')),
    );

  it('手机开着夜间模式，浏览器还要强行反色：颜色一点不变，雪上看得清', async () => {
    const shots = [];
    for (const dark of [false, true]) {
      const { page, ctx } = await open('icon.svg', { colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce' });
      if (dark && !SAFARI) await (await ctx.newCDPSession(page)).send('Emulation.setAutoDarkModeOverride', { enabled: true });
      for (const [i, path] of ['go/stork/', 'about/'].entries()) {
        await page.goto(env.site.url + path);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        if (path === 'about/') {
          // 不用鼠标点：指针会正好停在新出来的“取消”上，按钮有时变色有时不变
          await page.locator('button:text-is("粘贴进度")').dispatchEvent('click');
          // 光标过一会儿才落进输入框，还会一闪一闪。等它落好再移开，两张图才能逐点比
          await page.waitForFunction(() => document.activeElement?.matches('.keep-field textarea'));
          await page.locator('.keep-field textarea').blur();
        }
        (shots[i] ??= []).push(await page.screenshot());
        if (dark) shots[i] = `${path} ${await differ(page, ...shots[i])}`.trim();
      }
      await ctx.close();
    }
    assert.deepEqual(shots, ['go/stork/', 'about/'], '夜间模式下颜色变了');
  });

  it('浏览器的字号调到最大：页面不撑宽，菜单不拆字', { skip: SAFARI && '只有 Chrome 能在测试里调字号' }, async () => {
    const { page, ctx } = await open('icon.svg', { viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
    await (await ctx.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24, fixed: 20 } });
    const fits = async (where) => {
      const [wide, menu] = await page.evaluate(() => [
        Math.max(innerWidth, document.documentElement.scrollWidth),
        [...document.querySelectorAll('.top a')].filter((a) => a.getBoundingClientRect().height > 80).map((a) => a.innerText),
      ]);
      assert.ok(wide <= 360, `${where} 被撑宽到 ${wide}`);
      assert.deepEqual(menu, [], `${where} 的菜单拆成了几行`);
    };
    for (const path of ['', 's/stork/', 'd/stork/', 'moves/', 'fix/', 'about/', 'go/stork/']) {
      await page.goto(env.site.url + path);
      await page.waitForSelector('h1');
      await fits(path || '首页');
    }
    for (const at of ['准备', '收好手机']) {
      await settled(page);
      await page.click('.go-main');
      await fits(at);
    }
    await hold(page);
    await fits('自查');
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
