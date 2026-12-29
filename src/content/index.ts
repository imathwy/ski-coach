import { ClipSpec, Motion, TurnSpec, clip, turns } from '../engine/motion';
import { CARVE } from './drills/carve';
import { DYNAMIC } from './drills/dynamic';
import { PARALLEL } from './drills/parallel';
import { STEM } from './drills/stem';
import { TRANSITION } from './drills/transition';
import { WEDGE } from './drills/wedge';
import { STAGES, stageById } from './stages';
import type { Drill, Mistake, Stage, StageId } from './types';

export * from './types';
export { STAGES, stageById };

/** 全部练习，按路线顺序 */
export const DRILLS: Drill[] = [...WEDGE, ...STEM, ...PARALLEL, ...TRANSITION, ...CARVE, ...DYNAMIC];

const byId = new Map(DRILLS.map((d) => [d.id, d]));
export const drillById = (id: string) => byId.get(id);
export const drillsOf = (stage: StageId) => DRILLS.filter((d) => d.stage === stage);
export const stageOf = (d: Drill): Stage => stageById(d.stage)!;

export function nextOf(d: Drill): Drill | undefined {
  return DRILLS[DRILLS.indexOf(d) + 1];
}
export function prevOf(d: Drill): Drill | undefined {
  return DRILLS[DRILLS.indexOf(d) - 1];
}

export function drillMotion(d: Drill): Motion {
  return d.motion.kind === 'turns' ? turns(d.motion.spec) : clip(d.motion.spec);
}

/** 把错误动作的参数叠到正确动作上。路径不变，才能在同一个位置对比 */
export function mistakeMotion(d: Drill, i: number): Motion {
  const m: Mistake = d.mistakes[i];
  return d.motion.kind === 'turns'
    ? turns({ ...d.motion.spec, ...m.turn } as Partial<TurnSpec>)
    : clip({ ...d.motion.spec, ...m.clip } as ClipSpec);
}

/** 连续弯只写了半个循环的口令，另一半镜像重复 */
export function beatsOf(d: Drill): [number, string][] {
  if (d.motion.kind === 'clip') return d.beats;
  return [...d.beats, ...d.beats.map(([p, t]) => [p + 0.5, t] as [number, string])];
}

export function beatAt(d: Drill, phase: number): string {
  const b = beatsOf(d);
  let cur = b[b.length - 1][1];
  for (const [p, t] of b) if (phase >= p - 1e-6) cur = t;
  return phase < b[0][0] ? b[b.length - 1][1] : cur;
}
