import { Motion, TurnSpec, clip, line, turns } from '../engine/motion';
import { t } from '../lang';
import { CARVE } from './drills/carve';
import { DYNAMIC } from './drills/dynamic';
import { PARALLEL } from './drills/parallel';
import { STEM } from './drills/stem';
import { STORK } from './drills/stork';
import { TRANSITION } from './drills/transition';
import { WEDGE } from './drills/wedge';
import { MORE_CARVE } from './more/carve';
import { MORE_DYNAMIC } from './more/dynamic';
import { MORE_PARALLEL } from './more/parallel';
import { MORE_STEM } from './more/stem';
import { MORE_STORK } from './more/stork';
import { MORE_TRANSITION } from './more/transition';
import { MORE_WEDGE } from './more/wedge';
import { EASIER } from './easier';
import { STAGES, stageById } from './stages';
import type { Aim, Drill, MotionDef, Stage, StageId } from './types';
import { VIDEOS } from './videos';

export * from './types';
export { STAGES, stageById };

/** 主线：每一级必练的，按路线顺序。练完就能过关 */
export const DRILLS: Drill[] = [...WEDGE, ...STEM, ...PARALLEL, ...STORK, ...TRANSITION, ...CARVE, ...DYNAMIC];
/** 更多动作：每一级另外能练的，挑着练 */
export const EXTRAS: Drill[] = [...MORE_WEDGE, ...MORE_STEM, ...MORE_PARALLEL, ...MORE_STORK, ...MORE_TRANSITION, ...MORE_CARVE, ...MORE_DYNAMIC];
/** 全部动作，按级别排，每一级先主线后更多 */
export const ALL: Drill[] = STAGES.flatMap((s) => [...DRILLS, ...EXTRAS].filter((d) => d.stage === s.id));

/** 练什么，按这个顺序列 */
export const AIMS: { id: Aim; name: string }[] = [
  { id: 'stand', name: '站得稳' },
  { id: 'outside', name: '踩住外脚' },
  { id: 'steer', name: '腿转身不转' },
  { id: 'edge', name: '立刃' },
  { id: 'rhythm', name: '换弯和节奏' },
  { id: 'speed', name: '收住速度' },
  { id: 'agile', name: '脚下灵活' },
];
export const aimName = (d: Drill) => AIMS.find((a) => a.id === d.aim)!.name;

const byId = new Map(ALL.map((d) => [d.id, d]));
/** 文字里用引号提到的那个动作 */
export const drillIn = (text: string): Drill | undefined => ALL.find((d) => text.includes(`“${d.title}”`));
export const drillById = (id: string) => byId.get(id);
export const drillsOf = (stage: StageId) => DRILLS.filter((d) => d.stage === stage);
export const extrasOf = (stage: StageId) => EXTRAS.filter((d) => d.stage === stage);
export const stageOf = (d: Drill): Stage => stageById(d.stage)!;
export const videosOf = (d: Drill) => VIDEOS[d.id] ?? [];
/** 退回去练的：整个练习，或者只是它的一步（从 0 数） */
export interface Easier {
  drill: Drill;
  run?: number;
  /** 哪个练习、第几步 */
  name: string;
}
/** 第 1 步连着做不到时，退到哪里。没有更容易的可退，就是 null */
export function easierThan(d: Drill): Easier | null {
  if (EASIER[d.id] === null) return null;
  const [id, step] = EASIER[d.id] ?? [d.back];
  const drill = id ? byId.get(id) : undefined;
  return drill ? (step ? { drill, run: step - 1, name: t(`“${drill.title}”第 ${step} 步`, `step ${step} of “${drill.title}”`) } : { drill, name: `“${drill.title}”` }) : null;
}

/** 主线一路往下走；更多动作只在这一级里前后翻 */
const row = (d: Drill) => (d.extra ? extrasOf(d.stage) : DRILLS);
export function nextOf(d: Drill): Drill | undefined {
  return row(d)[row(d).indexOf(d) + 1];
}
export function prevOf(d: Drill): Drill | undefined {
  return row(d)[row(d).indexOf(d) - 1];
}

/** 同一个动作只算一次。界面靠“是不是同一个对象”来判断动作换没换 */
const made = new Map<string, Motion>();
function once(key: string, make: () => Motion): Motion {
  let m = made.get(key);
  if (!m) made.set(key, (m = make()));
  return m;
}

const play = (m: MotionDef): Motion => (m.kind === 'turns' ? turns(m.spec) : m.kind === 'line' ? line(m.spec, m.seq) : clip(m.spec));

export const drillMotion = (d: Drill): Motion => once(d.id, () => play(d.motion));

/** 某一步的示范；没有单独示范的，就是完整动作 */
export function runDef(d: Drill, i: number): MotionDef {
  const { turn, clip: whole, move } = d.runs[i].demo ?? {};
  if (move) return move;
  if (whole) return { kind: 'clip', spec: whole };
  return turn && d.motion.kind !== 'clip' ? { kind: 'turns', spec: { ...d.motion.spec, ...turn } } : d.motion;
}
export function runMotion(d: Drill, i: number): Motion {
  const def = runDef(d, i);
  return def === d.motion ? drillMotion(d) : once(`${d.id}/${i}`, () => play(def));
}

/** 把错误动作的参数叠到正确动作上。除了 reroute 那一种，路径都不变，才能在同一个位置对比 */
export const mistakeMotion = (d: Drill, i: number): Motion =>
  once(`${d.id}!${i}`, () => {
    const { turn, clip: over, legs } = d.mistakes[i];
    if (d.motion.kind === 'clip') return clip({ ...d.motion.spec, ...over });
    // 平时每个弯都一样，错了就一个弯比一个弯糟
    if (d.motion.kind === 'turns' && legs) return line(d.motion.spec, legs, turn);
    return d.motion.kind === 'line' ? line(d.motion.spec, d.motion.seq.map((leg, k) => ({ ...leg, ...legs?.[k] })), turn) : turns({ ...d.motion.spec, ...turn } as Partial<TurnSpec>);
  });

/** 演的是连续弯，还是从头到尾只走一遍的动作 */
export const kindOf = (d: Drill, run?: number | null): MotionDef['kind'] => (run == null ? d.motion : runDef(d, run)).kind;

export type Beats = [number, string][];

/** 口令。连续弯只写了半个循环，另一半镜像重复 */
export function beatsOf(d: Drill, run?: number | null): Beats {
  const list = (run == null ? undefined : d.runs[run].demo?.beats) ?? d.beats;
  return kindOf(d, run) === 'turns' ? [...list, ...list.map(([p, t]) => [p + 0.5, t] as [number, string])] : list;
}

export function beatAt(b: Beats, phase: number): string {
  let cur = b[b.length - 1][1];
  for (const [p, t] of b) if (phase >= p - 1e-6) cur = t;
  return cur;
}

/** 自查问题去掉问号，就是“做到的样子” */
export const doneWhen = (check: string) => check.replace(t(/？$/, /\?$/), '');

/** 一级里的每一步，按先后排成一条 */
export interface Rung {
  drill: Drill;
  /** 是这个练习的第几步，从 0 数 */
  run: number;
}
export const rungsOf = (stage: StageId): Rung[] => drillsOf(stage).flatMap((drill) => drill.runs.map((_, run) => ({ drill, run })));
