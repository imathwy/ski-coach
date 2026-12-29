import { ClipSpec, Motion, TurnSpec, clip, turns } from '../engine/motion';
import { CARVE } from './drills/carve';
import { DYNAMIC } from './drills/dynamic';
import { PARALLEL } from './drills/parallel';
import { STEM } from './drills/stem';
import { STORK } from './drills/stork';
import { TRANSITION } from './drills/transition';
import { WEDGE } from './drills/wedge';
import { STAGES, stageById } from './stages';
import type { Drill, Mistake, Stage, StageId } from './types';

export * from './types';
export { STAGES, stageById };

/** 全部练习，按路线顺序 */
export const DRILLS: Drill[] = [...WEDGE, ...STEM, ...PARALLEL, ...STORK, ...TRANSITION, ...CARVE, ...DYNAMIC];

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

/** 同一个动作只算一次。界面靠“是不是同一个对象”来判断动作换没换 */
const made = new Map<string, Motion>();
function once(key: string, make: () => Motion): Motion {
  let m = made.get(key);
  if (!m) made.set(key, (m = make()));
  return m;
}

export const drillMotion = (d: Drill): Motion => once(d.id, () => (d.motion.kind === 'turns' ? turns(d.motion.spec) : clip(d.motion.spec)));

/** 某一步的示范；没有单独示范的，就是完整动作 */
export function runMotion(d: Drill, i: number): Motion {
  const { turn, clip: whole } = d.runs[i].demo ?? {};
  if (whole) return once(`${d.id}/${i}`, () => clip(whole));
  if (turn && d.motion.kind === 'turns') {
    const { spec } = d.motion;
    return once(`${d.id}/${i}`, () => turns({ ...spec, ...turn }));
  }
  return drillMotion(d);
}

/** 把错误动作的参数叠到正确动作上。路径不变，才能在同一个位置对比 */
export const mistakeMotion = (d: Drill, i: number): Motion =>
  once(`${d.id}!${i}`, () => {
    const m: Mistake = d.mistakes[i];
    return d.motion.kind === 'turns'
      ? turns({ ...d.motion.spec, ...m.turn } as Partial<TurnSpec>)
      : clip({ ...d.motion.spec, ...m.clip } as ClipSpec);
  });

/** 演的是连续弯，还是单段动作 */
export const kindOf = (d: Drill, run?: number | null) => (run != null && d.runs[run].demo?.clip ? 'clip' : d.motion.kind);

export type Beats = [number, string][];

/** 口令。连续弯只写了半个循环，另一半镜像重复 */
export function beatsOf(d: Drill, run?: number | null): Beats {
  const list = (run == null ? undefined : d.runs[run].demo?.beats) ?? d.beats;
  return kindOf(d, run) === 'clip' ? list : [...list, ...list.map(([p, t]) => [p + 0.5, t] as [number, string])];
}

export function beatAt(b: Beats, phase: number): string {
  let cur = b[b.length - 1][1];
  for (const [p, t] of b) if (phase >= p - 1e-6) cur = t;
  return cur;
}

/** 自查问题去掉问号，就是“做到的样子” */
export const doneWhen = (check: string) => check.replace(/？$/, '');

/** 一级里的每一步，按先后排成一条 */
export interface Rung {
  drill: Drill;
  /** 是这个练习的第几步，从 0 数 */
  run: number;
}
export const rungsOf = (stage: StageId): Rung[] => drillsOf(stage).flatMap((drill) => drill.runs.map((_, run) => ({ drill, run })));
