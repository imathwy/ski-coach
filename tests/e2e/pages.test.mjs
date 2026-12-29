/** 每一页：五种宽度不横向溢出，没有报错，通过 axe 无障碍检查 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { open, ready, setup } from './browser.mjs';

setup();
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
/** 无障碍检查：WCAG A 和 AA */
async function audit(page) {
  await page.evaluate(readFileSync(AXE, 'utf8'));
  const { violations } = await page.evaluate(() => axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }));
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
}
const base = process.env.BASE_PATH ?? '/ski-coach/';
const paths = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname.slice(base.length));
const drills = paths.filter((p) => p.startsWith('d/'));

/** 页面分成几份同时检查 */
const share = (list, n) => Array.from({ length: n }, (_, i) => list.filter((_, j) => j % n === i));

describe('每一页', { concurrency: 4 }, () => {
  const all = [...paths, ...drills.map((d) => d.replace('d/', 'go/')), '不存在/'];
  share(all, 4).forEach((list, i) =>
    it(`不溢出、不报错、无障碍（${i + 1}/4，${list.length} 页）`, async () => {
      for (const path of list) {
        const { page, ctx, errors } = await open(encodeURI(path));
        await page.waitForSelector('h1');
        if (/^(d|fix)\/.+/.test(path) || path === '') await ready(page);
        for (const width of [320, 390, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          assert.ok(over <= 0, `${path || '首页'} 在 ${width}px 溢出 ${over}px`);
        }
        await page.setViewportSize({ width: 390, height: 844 });
        assert.deepEqual(await audit(page), [], `${path || '首页'} 的无障碍问题`);
        const bad = errors.filter((e) => !(path === '不存在/' && /404/.test(e)));
        assert.deepEqual(bad, [], path);
        await ctx.close();
      }
    }),
  );
});

