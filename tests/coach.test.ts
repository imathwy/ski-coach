import { describe, expect, it } from 'vitest';
import { ALL, drillById, drillMotion } from '../src/content';
import { DEG } from '../src/engine/math';
import { sampleMotion } from '../src/engine/motion';
import { solvePose } from '../src/engine/pose';
import { tune } from '../src/engine/tuning';
import { KNOBS, NO_DIAL, judge, knobsFor, stillAt, toTuning } from '../src/session/coach';

describe('自己摆一摆', () => {
  it('滑块在正中，就是教练示范', () => {
    expect(judge(NO_DIAL)).toMatchObject({ ok: true, knob: null });
    expect(Object.values(toTuning(NO_DIAL)).every((v) => v === 0)).toBe(true);
  });
  it('每个旋钮推到两头，教练都会指出来', () => {
    for (const k of KNOBS) {
      expect(judge({ ...NO_DIAL, [k.id]: -1 })).toMatchObject({ ok: false, say: k.tooLow.say, knob: k.id });
      expect(judge({ ...NO_DIAL, [k.id]: 1 })).toMatchObject({ ok: false, say: k.tooHigh.say, knob: k.id });
      expect(toTuning({ ...NO_DIAL, [k.id]: -1 })[k.id]).toBeCloseTo(k.range[0]);
      expect(toTuning({ ...NO_DIAL, [k.id]: 1 })[k.id]).toBeCloseTo(k.range[1]);
    }
  });
  it('一次只说一件事：说最严重的那件', () => {
    expect(judge({ ...NO_DIAL, fore: -0.5, flex: 1 }).knob).toBe('flex');
    expect(judge({ ...NO_DIAL, fore: -1, flex: 0.7 }).knob).toBe('fore');
    // 刚拖的那条过头了，就先说它；它没过头，才说别的
    expect(judge({ ...NO_DIAL, sep: -1, fore: -1 }, undefined, 'fore').knob).toBe('fore');
    expect(judge({ ...NO_DIAL, sep: -1, fore: -0.1 }, undefined, 'fore').knob).toBe('sep');
  });
  it('小幅调整还算合格', () => expect(judge({ ...NO_DIAL, edge: 0.3, fore: -0.1 })).toMatchObject({ ok: true }));

  it('直滑只能调屈膝和前后重心，转弯可以调全部五项', () => {
    const ids = (id: string) => knobsFor(drillMotion(drillById(id)!)).map((k) => k.id);
    expect(ids('straight')).toEqual(['flex', 'fore']);
    expect(ids('cradle')).toEqual(['sep', 'edge', 'flex', 'fore', 'ang']);
  });

  it('示范里胸口一直朝着山下的，拖到头不算拧过头；别处有错照样先说错', () => {
    const say = (id: string, dial: Partial<typeof NO_DIAL>) => judge({ ...NO_DIAL, ...dial }, knobsFor(drillMotion(drillById(id)!), drillById(id)!.downhill), 'sep');
    for (const id of ['cradle', 'pole-behind', 'window', 'short-turn', 'stork-bar', 'sideslip', 'slip-set', 'slip-turn']) expect(say(id, { sep: 1 }).ok, id).toBe(true);
    for (const id of ['parallel', 'carve', 'stork']) expect(say(id, { sep: 1 }).ok, id).toBe(false);
    expect(say('cradle', { sep: 1, fore: -1 })).toMatchObject({ ok: false, knob: 'fore' });
  });

  it('整个人倒进弯里，重量真的往内脚跑；本来就站内脚的练习，不拿这句话说人', () => {
    const inside = (id: string, ang: number) => {
      const m = drillMotion(drillById(id)!);
      const c = tune(sampleMotion(m, 0.27), toTuning({ ...NO_DIAL, ang }));
      return c.lean > 0 ? 1 - c.loadR : c.loadR;
    };
    expect(inside('parallel', 0)).toBeLessThan(0.3);
    expect(inside('parallel', -1)).toBeGreaterThan(0.55);
    expect(inside('stork', -1)).toBe(inside('stork', 0));
    for (const id of ['inside-ski', 'outrigger']) expect(knobsFor(drillMotion(drillById(id)!)).map((k) => k.id), id).not.toContain('ang');
  });

  it('拖“立刃”，连着滑的弯里，外侧板真的放平、立起来', () => {
    for (const d of ALL) {
      const m = drillMotion(d);
      if (!['turns', 'line'].includes(d.motion.kind) || !knobsFor(m).some((k) => k.id === 'edge')) continue;
      const edge = (p: number, v = 0) => {
        const q = solvePose(tune(sampleMotion(m, p), toTuning({ ...NO_DIAL, edge: v })));
        return Math.abs(q.ski[q.outer].edge) / DEG;
      };
      // 板子立得最多的那一刻
      const at = Array.from({ length: 40 }, (_, i) => i / 40).reduce((a, b) => (edge(b) > edge(a) ? b : a));
      expect(edge(at, 1) - edge(at), `${d.id} 立起来`).toBeGreaterThan(7);
      if (d.id !== 'outrigger') expect(edge(at) - edge(at, -1), `${d.id} 放平`).toBeGreaterThan(7); // 伸出去的那条腿是直的，放不平
    }
  });

  it('停下来让人摆的那一刻，“立刃”拖得动', () => {
    for (const d of ALL) {
      const m = drillMotion(d);
      if (!knobsFor(m).some((k) => k.id === 'edge')) continue;
      const c = sampleMotion(m, stillAt(m, d.motion.kind === 'turns' ? 0.26 : 0.55));
      const at = (edge: number) => tune(c, toTuning({ ...NO_DIAL, edge }));
      const moved = Math.max(Math.abs(at(1).edgeL - at(-1).edgeL), Math.abs(at(1).edgeR - at(-1).edgeR));
      expect(moved / DEG, d.id).toBeGreaterThan(12);
    }
  });

  it('旋钮真的改变姿势，而且怎么调都摆得出来', () => {
    const m = drillMotion(drillById('carve')!);
    const at = (dial: Partial<typeof NO_DIAL>) => solvePose(tune(sampleMotion(m, 0.27), toTuning({ ...NO_DIAL, ...dial })));
    const base = at({});
    expect(at({ flex: 1 }).pelvis[1]).toBeLessThan(base.pelvis[1] - 0.05);
    expect(at({ sep: -1 }).ch.torsoYaw).not.toBeCloseTo(base.ch.torsoYaw, 1);
    expect(Math.abs(at({ ang: -1 }).ch.torsoLean)).toBeGreaterThan(Math.abs(base.ch.torsoLean) + 5 * DEG);
    for (const d of ALL) {
      const dm = drillMotion(d);
      for (const k of KNOBS)
        for (const v of [-1, 1])
          for (const p of [0, 0.2, 0.45, 0.8]) {
            const q = solvePose(tune(sampleMotion(dm, p), toTuning({ ...NO_DIAL, [k.id]: v })));
            expect([...q.head, ...q.pelvis, ...q.com].every(Number.isFinite), `${d.id} ${k.id}`).toBe(true);
          }
    }
  });
});
