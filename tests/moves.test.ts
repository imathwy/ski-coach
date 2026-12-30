/** 单个动作有没有演对。通用的检查（骨长、脚不滑、两块板不叠）在 engine.test.ts */
import { describe, expect, it } from 'vitest';
import { drillById, drillMotion, runMotion } from '../src/content';
import { DEG, dist } from '../src/engine/math';
import { Motion, sampleMotion } from '../src/engine/motion';
import { solvePose } from '../src/engine/pose';

const full = (id: string) => drillMotion(drillById(id)!);
const step = (id: string, n: number) => runMotion(drillById(id)!, n - 1);
const pose = (m: Motion, p: number) => solvePose(sampleMotion(m, p));
/** 从 a 到 b 取 n+1 个时刻 */
const span = (a: number, b: number, n = 40) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

describe('内脚先倾，第 1 步', () => {
  const m = step('phantom', 1);
  it.each([['L', 0.24, 0.33], ['R', 0.74, 0.83]] as const)('%s 脚：倾的是脚踝，膝盖不动，脚往另一只靴子收', (s, a, b) => {
    const [before, tipped] = [pose(m, a - 0.14), pose(m, (a + b) / 2)];
    const edge = Math.abs(tipped.ski[s].edge) / DEG;
    expect(edge).toBeGreaterThan(8);
    expect(edge).toBeLessThan(12);
    for (const p of span(a - 0.14, b)) expect(Math.abs(pose(m, p).leg[s].knee[0] - before.leg[s].knee[0])).toBeLessThan(0.01);
    const boots = (q: typeof before) => dist(q.leg.L.ankle, q.leg.R.ankle);
    expect(boots(tipped)).toBeLessThan(boots(before) - 0.05);
  });
});

describe('跳转：落地就咬住', () => {
  it.each([['完整动作', full('hop-turn')], ['第 2 步', step('hop-turn', 2)], ['第 3 步', step('hop-turn', 3)]])('%s', (_, m) => {
    const ps = span(0, 1, 400);
    const air = ps.map((p) => sampleMotion(m, p).air > 0.001);
    const landings = ps.filter((_, i) => i > 0 && air[i - 1] && !air[i]);
    expect(landings).toHaveLength(2);
    for (const land of landings) {
      // 十分之一秒里停住，下一次起跳前十分之一秒都不溜
      for (const p of span(land + 0.12 / m.T, land + 0.5 - 0.7 / m.T)) {
        const c = sampleMotion(m, p);
        expect(c.speed).toBeLessThan(0.02);
        expect(Math.abs(c.edgeR) / DEG).toBeGreaterThan(18);
        expect(Math.abs(c.edgeR) / DEG).toBeLessThan(26);
      }
    }
  });
});

describe('J 弯，第 3 步', () => {
  const m = step('j-turn', 3);
  it('立刃一直加到快停下，弧线越收越紧', () => {
    const edge = span(0.16, 0.68).map((p) => sampleMotion(m, p).edgeR / DEG);
    edge.slice(1).forEach((e, i) => expect(e).toBeGreaterThanOrEqual(edge[i] - 0.05));
    expect(edge[edge.length - 1]).toBeGreaterThan(28);
    const at = (dir: number) => span(0, 0.9, 300).find((p) => sampleMotion(m, p).dir / DEG > dir)!;
    const radius = (p: number) => {
      const [a, b] = [sampleMotion(m, p - 0.01), sampleMotion(m, p + 0.01)];
      return (sampleMotion(m, p).speed * 0.02 * m.T) / (b.dir - a.dir);
    };
    const r = [12, 30, 50, 70, 90].map((d) => radius(at(d)));
    r.slice(1).forEach((x, i) => expect(x).toBeLessThan(r[i]));
  });
});

describe('字幕说停，人就真的停', () => {
  it.each([['J 弯', full('j-turn'), 0.86], ['J 弯第 3 步', step('j-turn', 3), 0.86]])('%s', (_, m, from) => {
    for (const p of span(from, 0.999)) expect(sampleMotion(m, p).speed).toBeLessThan(0.02);
  });
});
