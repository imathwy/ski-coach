import { DEG } from '../engine/math';
import type { Motion } from '../engine/motion';
import type { Part } from '../engine/skier';
import type { ViewName } from '../engine/stage';
import { NO_TUNING, Tuning } from '../engine/tuning';

interface Limit {
  /** 滑块走过这个位置（-1..1），教练就开口 */
  at: number;
  say: string;
  why: string;
  /** 拖到这里不是错，正是这个练习要的 */
  right?: true;
}
export interface Knob {
  id: keyof Tuning;
  name: string;
  low: string;
  high: string;
  /** 滑块两端对应的实际量 */
  range: [number, number];
  /** 拖动它时，镜头转到最看得清的角度 */
  view: ViewName;
  part: Part;
  tooLow: Limit;
  tooHigh: Limit;
}

/** “自己摆一摆”的五个旋钮。滑块在正中就是教练示范的动作 */
export const KNOBS: Knob[] = [
  {
    id: 'sep',
    name: '上身朝向',
    low: '跟着板头',
    high: '朝着山下',
    range: [-1, 1],
    view: 'top',
    part: 'chest',
    tooLow: { at: -0.4, say: '上身跟着转了', why: '下一个弯得先把上身转回来，自然慢半拍。' },
    tooHigh: { at: 0.75, say: '拧得太多了', why: '示范这个角度就够了。再往外拧，腰会别住，腿反而转不动。' },
  },
  {
    id: 'edge',
    name: '立刃',
    low: '放平',
    high: '立起来',
    range: [-12, 14],
    view: 'front',
    part: 'shins',
    tooLow: { at: -0.4, say: '板子太平', why: '刃咬不住雪，板子会往旁边滑。' },
    tooHigh: { at: 0.6, say: '立得太猛', why: '速度没到就硬立刃，板子会突然往里拐。先站稳，再加角度。' },
  },
  {
    id: 'flex',
    name: '屈膝',
    low: '站直',
    high: '蹲低',
    range: [-0.4, 0.4],
    view: 'side',
    part: 'knees',
    tooLow: { at: -0.5, say: '腿太直了', why: '雪面一不平，就没有余地吸收，人会被弹起来。' },
    tooHigh: { at: 0.6, say: '蹲得太低', why: '大腿很快就酸，也没有余地再往下压。' },
  },
  {
    id: 'fore',
    name: '前后重心',
    low: '往后坐',
    high: '往前压',
    range: [-0.24, 0.18],
    view: 'side',
    part: 'hips',
    tooLow: { at: -0.3, say: '坐到后面去了', why: '小腿离开了鞋舌，板头会飘，弯尾收不住。' },
    tooHigh: { at: 0.65, say: '压得太靠前', why: '板尾没有重量，容易打滑。把重量放回脚弓。' },
  },
  {
    id: 'ang',
    name: '反弓',
    low: '整个人倒',
    high: '上身留住',
    range: [-1, 1],
    view: 'front',
    part: 'hips',
    tooLow: { at: -0.4, say: '倒进弯里了', why: '上身倒到内脚那边，外脚就压不实，一松就会滑倒。' },
    tooHigh: { at: 0.75, say: '腰折过头了', why: '上身停在外脚上方就够了。再折，腿就倒不下去。' },
  },
];

/** 滑块位置（-1..1）→ 实际微调量 */
export type Dial = Record<keyof Tuning, number>;
export const NO_DIAL: Dial = { ...NO_TUNING };

export function toTuning(d: Dial): Tuning {
  const t = { ...NO_TUNING };
  for (const k of KNOBS) t[k.id] = d[k.id] < 0 ? -d[k.id] * k.range[0] : d[k.id] * k.range[1];
  return t;
}

export interface Verdict {
  ok: boolean;
  say: string;
  why: string;
  knob: keyof Tuning | null;
}

/** 教练一次只说一件事：刚拖的那条过头了就说它，不然挑超出最多的 */
export function judge(d: Dial, knobs: Knob[] = KNOBS, last: keyof Tuning | null = null): Verdict {
  let worst: { over: number; limit: Limit; id: keyof Tuning } | null = null;
  let right: Limit | null = null;
  let moved = false;
  for (const k of knobs) {
    const v = d[k.id];
    if (Math.abs(v) > 0.02) moved = true;
    const limit = v < 0 ? k.tooLow : k.tooHigh;
    const over = (Math.abs(v) - Math.abs(limit.at)) / (1 - Math.abs(limit.at));
    if (over >= 0 && limit.right) right = limit;
    else if (over >= 0 && (!worst || k.id === last || (worst.id !== last && over > worst.over))) worst = { over, limit, id: k.id };
  }
  if (worst) return { ok: false, say: worst.limit.say, why: worst.limit.why, knob: worst.id };
  if (right) return { ok: true, say: right.say, why: right.why, knob: null };
  return moved
    ? { ok: true, say: '这样站得住', why: '和示范差得不多。再往两头拖，看看多到什么程度会出问题。', knob: null }
    : { ok: true, say: '这是示范动作', why: '拖动下面任何一条，小人会跟着变。', knob: null };
}

/** 示范里胸口本来就一直朝着山下的（抱杖弯、小弯），拖到头也没有拧过头 */
const FACING: Limit = { at: 0.75, say: '对，胸口就朝着山下', why: '这个练习从头到尾都这样，只有腿在下面转。', right: true };

/** 板子横着、胸口朝着山下的（横滑一类） */
const ACROSS: Limit = { at: 0.75, say: '对，胸口就朝着山下', why: '板子横着，胸口也朝着山下。腰觉得别扭，就少转一点。', right: true };

/** 停在哪一刻让人摆：平常是弯中。那一刻板子要是平的，就换到立刃最大的一刻，不然“立刃”拖到头，小人也不动 */
export function stillAt(m: Motion, usual: number): number {
  const edge = (p: number) => {
    const c = m.at(p);
    return Math.max(Math.abs(c.edgeL), Math.abs(c.edgeR));
  };
  if (edge(usual) > 6.5 * DEG) return usual;
  const best = Array.from({ length: 40 }, (_, i) => i / 40).reduce((a, b) => (edge(b) > edge(a) ? b : a));
  return edge(best) > 8 * DEG ? best : usual;
}

/** 这个动作里真正起作用的旋钮：直滑没有立刃和反弓可调。站内脚的练习不给反弓：往弯里倒的那句评语，说的是站外脚 */
export function knobsFor(m: Motion, downhill = false): Knob[] {
  let turn = 0;
  let chest = 0;
  let edge = 0;
  let inside = 0;
  for (let i = 0; i <= 40; i++) {
    const c = m.at(i / 40);
    const e = Math.abs(c.edgeL + c.edgeR) / 2;
    turn = Math.max(turn, Math.abs(c.yawL + c.yawR) / 2);
    chest = Math.max(chest, Math.abs(c.torsoYaw));
    edge = Math.max(edge, e);
    if (e > 8 * DEG) inside += (c.lean > 0 ? 1 - c.loadR : c.loadR) - 0.6;
  }
  return KNOBS.filter((k) => (k.id === 'sep' ? turn > 20 * DEG : k.id === 'edge' ? edge > 8 * DEG : k.id === 'ang' ? edge > 8 * DEG && inside <= 0 : true)).map((k) =>
    k.id === 'sep' && (downhill || chest < turn / 3) ? { ...k, tooHigh: downhill ? ACROSS : FACING } : k,
  );
}
