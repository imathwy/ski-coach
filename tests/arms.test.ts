import { describe, expect, it } from 'vitest';
import { drillById, drillMotion, mistakeMotion } from '../src/content';
import { dot, headingFwd, sub } from '../src/engine/math';
import { Motion, sampleMotion } from '../src/engine/motion';
import { Pose, Side, lowerOf, solvePose } from '../src/engine/pose';

const poses = (m: Motion) => Array.from({ length: 48 }, (_, i) => solvePose(sampleMotion(m, i / 48)));
const right = (id: string) => poses(drillMotion(drillById(id)!));
const wrong = (id: string, name: string) => {
  const d = drillById(id)!;
  return poses(mistakeMotion(d, d.mistakes.findIndex((m) => m.name === name)));
};
const other = (s: Side): Side => (s === 'L' ? 'R' : 'L');
/** 杖尖离雪多高 */
const tip = (p: Pose, s: Side) => p.arm[s].poleTip[1] + p.ch.air;
/** 手在胯前面多远，负的就是在身后 */
const ahead = (p: Pose, s: Side) => dot(sub(p.arm[s].hand, p.pelvis), headingFwd(p.ch.torsoYaw));
/** 每个弯里的一段：0 = 换弯，1 = 下一次换弯 */
const part = (list: Pose[], from: number, to: number) => list.filter((_, i) => i % 24 >= from * 24 && i % 24 <= to * 24);

describe('手和杖演的，就是文字说的', () => {
  it('拖杖弯：两根杖尖一直在雪上；错的那个，外侧杖在弯里悬空', () => {
    for (const p of right('pole-drag')) for (const s of ['L', 'R'] as const) expect(tip(p, s)).toBeLessThan(0.03);
    for (const p of part(wrong('pole-drag', '只有内侧杖碰雪'), 0.25, 0.7)) {
      expect(tip(p, p.outer)).toBeGreaterThan(0.15);
      expect(tip(p, other(p.outer))).toBeLessThan(0.03);
    }
  });

  it('点杖：手一直在身前；错的那个，点完就留在身后', () => {
    for (const p of right('pole-plant')) for (const s of ['L', 'R'] as const) expect(ahead(p, s)).toBeGreaterThan(0.1);
    // 每个弯的中间到后半段。前半段手还在从点杖的地方往后走
    for (const p of part(wrong('pole-plant', '手被甩到身后'), 0.4, 0.75)) expect(ahead(p, other(p.outer))).toBeLessThan(0.05);
  });

  it('团身：两只手并在下巴前面', () => {
    for (const p of right('tuck'))
      for (const s of ['L', 'R'] as const) {
        const v = sub(p.arm[s].hand, p.head);
        expect(dot(v, headingFwd(p.ch.torsoYaw))).toBeGreaterThan(0.05);
        expect(v[1]).toBeGreaterThan(-0.42);
        expect(v[1]).toBeLessThan(-0.05);
      }
  });

  it('花环和斜滑降：山下脚从头到尾是同一只，放平板子也不换', () => {
    for (const id of ['traverse', 'garland', 'carve-garland']) expect(new Set(right(id).map(lowerOf)).size, id).toBe(1);
  });
});
