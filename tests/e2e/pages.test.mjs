/** 每一页：五种宽度不横向溢出，按钮上的字不折行，没有报错，通过 axe 无障碍检查 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { describe, it } from 'node:test';
import { EN, env, launch, open, ready, SAFARI, setup, t } from './browser.mjs';

setup();
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
/** 无障碍检查：WCAG A 和 AA */
async function audit(page) {
  await page.evaluate(readFileSync(AXE, 'utf8'));
  const { violations } = await page.evaluate(() => axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }));
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
}
/** 名字和菜单排在一行里 */
const oneRow = (page) =>
  page.evaluate(() => {
    const [a, b] = ['.brand', '.top nav'].map((s) => document.querySelector(s)?.getBoundingClientRect());
    return !a || (Math.abs(a.top + a.height / 2 - b.top - b.height / 2) < 4 && a.right <= b.left + 1);
  });
/** 平常的字号下，菜单和按钮上的字都是一行 */
const folded = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.top a, .btn, .btn-snow, .go-main, .go-side')]
      .filter((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top / 12))).size > 1;
      })
      .map((el) => el.innerText),
  );
const base = process.env.BASE_PATH ?? '/ski-coach/';
const all = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname.slice(base.length));
const paths = EN ? all.filter((p) => p.startsWith('en/')).map((p) => p.slice(3)) : all.filter((p) => !p.startsWith('en/'));
const drills = paths.filter((p) => p.startsWith('d/'));

/** 页面分成几份同时检查，核多的机器多分几份。每份用自己的浏览器：同一个浏览器里，3D 画面要排队等同一个显卡进程 */
const LANES = Math.min(8, Math.max(4, availableParallelism() >> 3));
const share = (list, n) => Array.from({ length: n }, (_, i) => list.filter((_, j) => j % n === i));

it('教练的声音：每一句都解得开，长短对得上，没有哑的', { skip: SAFARI && '测试用的 Safari 内核在 Linux 上不一定能解 MP3' }, async () => {
  const { page, ctx } = await open('about/');
  const files = Object.entries(JSON.parse(readFileSync(t('src/content/voice-files.json', 'src/en/content/voice-files.json'), 'utf8'))).flatMap(([who, ids]) => Object.entries(ids).map(([id, { v, cut }]) => ({ url: `${env.site.url}voice/${who}/${id}.mp3?${v}`, cut })));
  const { count, bad } = await page.evaluate(async (list) => {
    const audio = new OfflineAudioContext(1, 1, 24_000);
    const bad = [];
    let count = 0;
    for (const { url, cut } of list) {
      const all = await (await fetch(url)).arrayBuffer();
      let at = 0;
      await Promise.all(
        cut.map(async (n, i) => {
          const sound = await audio.decodeAudioData(all.slice(at, (at += n)));
          const wave = sound.getChannelData(0);
          const loud = Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length);
          count++;
          // 一帧 120 字节、24 毫秒。解码器会掐掉头尾一两帧
          if (Math.abs(sound.duration - (n / 120) * 0.024) > 0.1 || loud < 0.02) bad.push(`${url} 第 ${i + 1} 句：${sound.duration.toFixed(2)} 秒，响度 ${loud.toFixed(3)}`);
        }),
      );
    }
    return { count, bad };
  }, files);
  assert.deepEqual(bad, []);
  assert.ok(count > 1800, `只有 ${count} 句`);
  await ctx.close();
});

describe('每一页', { concurrency: LANES }, () => {
  const lost = t('不存在/', 'nowhere/');
  share([...paths, ...drills.map((d) => d.replace('d/', 'go/')), lost], LANES).forEach((list, i) =>
    it(`不溢出、不报错、无障碍（${i + 1}/${LANES}，${list.length} 页）`, async (test) => {
      const b = await launch();
      test.after(() => b.close());
      for (const path of list) {
        const { page, ctx, errors } = await open(encodeURI(path), {}, b);
        await page.waitForSelector('h1');
        if (/^(d|s|fix)\/.+/.test(path) || path === '') await ready(page);
        // 动起来没报错，就先停住：后面量宽度、查无障碍跟动画无关，软件渲染又很费时间
        const play = page.locator('.play');
        if ((await play.count()) && (await play.getAttribute('aria-label')) === t('停住', 'Pause')) await play.click();
        // 打开时就是 390 宽，先在这个宽度查，再换别的。少换几次：Safari 的内核换一次要等半秒
        const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok((await over()) <= 0, `${path || '首页'} 在 390px 溢出 ${await over()}px`);
        assert.ok(await oneRow(page), `${path || '首页'} 在 390px，菜单掉到了第二行`);
        assert.deepEqual(await audit(page), [], `${path || '首页'} 的无障碍问题`);
        for (const width of [320, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          assert.ok((await over()) <= 0, `${path || '首页'} 在 ${width}px 溢出 ${await over()}px`);
          assert.deepEqual(await folded(page), [], `${path || '首页'} 在 ${width}px 折行的按钮`);
          assert.ok(await oneRow(page), `${path || '首页'} 在 ${width}px，菜单掉到了第二行`);
        }
        const bad = errors.filter((e) => !(path === lost && /404/.test(e)));
        assert.deepEqual(bad, [], path);
        await ctx.close();
      }
    }),
  );
});

