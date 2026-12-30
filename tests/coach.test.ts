import { describe, expect, it } from 'vitest';
import { ALL, drillById, drillMotion } from '../src/content';
import { DEG } from '../src/engine/math';
import { sampleMotion } from '../src/engine/motion';
import { solvePose } from '../src/engine/pose';
import { tune } from '../src/engine/tuning';
import { KNOBS, NO_DIAL, judge, knobsFor, toTuning } from '../src/session/coach';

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
