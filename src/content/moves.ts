/** 新动作的示范。文字在 drills/ 里，这里只写身体怎么动 */
import { SKI } from '../engine/body';
import { flight } from '../engine/path';
import type { ClipSpec, Key, Leg, Step, Track } from '../engine/motion';

const each = (t: Track | undefined, f: (v: number) => number): Track | undefined =>
  t === undefined ? undefined : typeof t === 'number' ? f(t) : t.map(([p, v]): [number, number] => [p, f(v)]);

const when = (t: ClipSpec['plantL'], f: (p: number) => number): ClipSpec['plantL'] => (typeof t === 'object' ? t.map(f) : t === undefined ? t : f(t));

/** 动作的快慢不变，做完多站一会儿，一共 T 秒 */
export const longer = (c: ClipSpec, T: number): ClipSpec => {
  const k = c.T / T;
  const later = (v: unknown) => (Array.isArray(v) && Array.isArray(v[0]) ? v.map(([p, x]: Key) => [p * k, x]) : v);
  const steps = c.steps?.map((x) => ({ ...x, from: x.from * k, to: x.to * k }));
  return { ...Object.fromEntries(Object.entries(c).map(([n, v]) => [n, later(v)])), T, plantL: when(c.plantL, (p) => p * k), plantR: when(c.plantR, (p) => p * k), steps } as ClipSpec;
};

/** 左右对调：同一个动作，换另一边做 */
export function mirror(c: ClipSpec): ClipSpec {
  const neg = (t?: Track) => each(t, (v) => -v);
  const rest = (t?: Track) => each(t, (v) => 1 - v);
  const swap = { L: 'R', R: 'L' } as const;
  const out: ClipSpec = {
    ...c,
    dir: neg(c.dir)!, yaw: neg(c.yaw), yawL: neg(c.yawR), yawR: neg(c.yawL),
    edge: neg(c.edge), edgeL: neg(c.edgeR), edgeR: neg(c.edgeL),
    torso: neg(c.torso), head: neg(c.head), torsoLean: neg(c.torsoLean), sit: neg(c.sit), turn: neg(c.turn), tipLead: neg(c.tipLead),
    loadR: rest(c.loadR), bias: rest(c.bias),
    liftL: c.liftR, liftR: c.liftL, tailL: c.tailR, tailR: c.tailL, crossL: c.crossR, crossR: c.crossL,
    plantL: c.plantR, plantR: c.plantL,
    bare: c.bare && swap[c.bare],
    face: c.face && -c.face,
    steps: c.steps?.map((x) => ({ ...x, foot: swap[x.foot], turn: x.turn && -x.turn })),
  };
  // 没写的就是没写，不留空位
  (Object.keys(out) as (keyof ClipSpec)[]).forEach((k) => out[k] === undefined && delete out[k]);
  return out;
}

/** 踏步时坐在后面：板头翘着，板尾拖在雪上 */
export function dragTail(c: ClipSpec, deg: number): Pick<ClipSpec, 'tailL' | 'tailR'> {
  const of = (foot: Step['foot']): Track =>
    c.steps!.filter((x) => x.foot === foot).flatMap((x): [number, number][] => [[x.from, 0], [(x.from + x.to) / 2, -deg], [x.to, 0]]).sort((a, b) => a[0] - b[0]);
  return { tailL: of('L'), tailR: of('R') };
}

/* ------------------------------------------------------------ 走和爬 */

/** 侧踏步：板子横着，山上脚先迈，山下脚跟上 */
export const SIDE_STEP: ClipSpec = {
  T: 2.6, loop: 'cycle', slope: 9, dir: -90, face: -90, speed: 0, yawL: -90, yawR: -90, stance: 0.28,
  steps: [
    { foot: 'R', from: 0.06, to: 0.36, side: 0.54, lift: 0.13 },
    { foot: 'L', from: 0.56, to: 0.86, side: 0.28, lift: 0.13 },
  ],
  edge: -11, torso: -70, head: -58, flex: [[0, 0.3], [0.2, 0.36], [0.46, 0.26], [0.7, 0.34]],
  plantR: 0.3, plantL: 0.8, tap: { out: 0.34, fwd: 0.18, stay: 0.9 },
};

/** 板头朝着山下迈：迈到第二步就开始往前溜，越溜越快 */
export const STEP_AWAY: ClipSpec = {
  ...SIDE_STEP, T: 5.2, loop: 'once', yawL: -66, yawR: -66, speed: [[0, 0], [0.24, 0.05], [0.5, 0.5], [0.78, 1.1], [1, 1.9]],
  steps: [0, 0.5].flatMap((a) => SIDE_STEP.steps!.map((x) => ({ ...x, from: a + x.from / 2, to: a + x.to / 2 }))),
  flex: 0.32, plantR: 0.15, plantL: 0.4, tap: { out: 0.34, fwd: 0.18, stay: 0.6 },
};

/** 八字爬坡：板头朝外打开，内刃咬住雪，一步一步往上走。两脚要站得够宽，板尾才不会叠在一起 */
export const HERRINGBONE: ClipSpec = {
  T: 2.3, loop: 'cycle', slope: 8, dir: 180, face: 180, speed: 0, yawL: 203, yawR: 157, stance: 0.76,
  steps: [
    { foot: 'L', from: 0.05, to: 0.4, side: 0.76, fwd: 0.27, lift: 0.13 },
    { foot: 'R', from: 0.55, to: 0.9, side: 0.76, fwd: 0.27, lift: 0.13 },
  ],
  inner: 13, torso: 180, head: 180, flex: 0.38, fore: 0.12, pitch: 0.08, plantL: 0.8, plantR: 0.3, tap: { out: 0.32, fwd: -0.45, stay: 0.8 },
};

/** 往上走五步，内刃咬住，撑着杖站稳 */
export const FIVE_STEPS: ClipSpec = (() => {
  const T = 8;
  const steps = Array.from({ length: 5 }, (_, i): Step => {
    const t = 0.25 + i * 1.15;
    return { foot: i % 2 ? 'R' : 'L', from: t / T, to: (t + 0.8) / T, side: 0.76, fwd: 0.27, lift: 0.13 };
  });
  return { ...HERRINGBONE, T, loop: 'once', steps, plantL: 0.76, plantR: 0.76, tap: { out: 0.32, fwd: -0.45, stay: 9 } };
})();

/** 踏步一下多少秒 */
const STEP_BEAT = 0.36;
/** 原地踏步转向：板尾不动，板头一次挪一只靴子长，一直往同一边，挪满半圈。先迈的那只脚要让出地方，板尾才留在原处 */
export const STAR: ClipSpec = (() => {
  const n = 16;
  const by = 180 / n;
  const T = 0.5 + n * 2 * STEP_BEAT + 0.9;
  const at = (i: number) => (0.5 + i * STEP_BEAT) / T;
  const open = 0.28 + SKI.back * Math.sin((by * Math.PI) / 180);
  const steps = Array.from({ length: n * 2 }, (_, i): Step => ({ foot: i % 2 ? 'R' : 'L', from: at(i), to: at(i + 0.78), side: i % 2 ? 0.28 : open, fwd: 0, turn: by, lift: 0.09 }));
  const turn = (ahead: number): [number, number][] => [[0, -90], [at(0), -90 + ahead], [at(n * 2 - 1.5), 90 + ahead * 0.5], [1, 90]];
  return { T, loop: 'once', slope: 0, dir: turn(0), speed: 0, yawL: -90, yawR: -90, stance: 0.28, steps, torso: turn(8), flex: 0.3 };
})();

/** 踏上最后一步，看清山下，两根杖撑在山下，小步把板头挪下来，再松开滑下去。挪的时候人几乎留在原地，板头才不会碰到杖 */
export const STEP_DOWN: ClipSpec = (() => {
  const T = 10.2;
  const n = 7;
  const at = (i: number) => (3.2 + i * STEP_BEAT * 0.9) / T;
  const [go, end] = [at(0), at(n * 2)];
  return {
    T, loop: 'once', slope: 9, dir: [[0, -90], [go, -90], [end, 0], [1, 0]], face: -45, speed: [[0, 0], [end, 0], [0.97, 2.3], [1, 2.3]], yawL: -90, yawR: -90, stance: 0.28,
    steps: [
      { foot: 'R', from: 0.25 / T, to: 1.03 / T, side: 0.54, lift: 0.13 },
      { foot: 'L', from: 1.25 / T, to: 2.03 / T, side: 0.28, lift: 0.13 },
      ...Array.from({ length: n * 2 }, (_, i): Step => ({ foot: i % 2 ? 'R' : 'L', from: at(i), to: at(i + 0.78), side: i % 2 ? 0.28 : 0.31, fwd: -0.02, turn: 90 / n, lift: 0.09 })),
    ],
    edge: [[0, -11], [go, -11], [end, 0], [1, 0]], loadR: [[0, 0.36], [go, 0.36], [end, 0.5], [1, 0.5]],
    torso: [[0, -70], [0.19, -70], [0.28, 16], [end, 0], [1, 0]], head: [[0, -58], [0.18, -58], [0.25, 6], [1, 0]],
    flex: [[0, 0.3], [0.05, 0.36], [0.11, 0.26], [0.17, 0.34], [0.25, 0.3], [go, 0.38], [end, 0.38], [0.88, 0.3], [1, 0.3]],
    plantL: 2.85 / T, plantR: 2.85 / T, tap: { out: 0.36, fwd: 0.56, stay: end * T - 2.75 },
  };
})();

/** 滑着踏步拐弯：内脚先抬，板头朝弯里放下，外脚跟过来。一步只转一点，板尾才不会扫到另一块板 */
export const STEP_TURN: ClipSpec = (() => {
  const T = 9;
  const n = 5;
  const by = 12;
  const steps: Step[] = [];
  const put = (t: number, foot: 'L' | 'R', turn: number, side: number) => steps.push({ foot, from: t / T, to: (t + STEP_BEAT * 0.78) / T, side, fwd: 0.02, turn, lift: 0.09 });
  for (let i = 0; i < n; i++) {
    put(0.35 + i * STEP_BEAT * 2, 'L', by, 0.33);
    put(0.35 + (i * 2 + 1) * STEP_BEAT, 'R', by, 0.28);
    put(T / 2 + 0.35 + i * STEP_BEAT * 2, 'R', -by, 0.33);
    put(T / 2 + 0.35 + (i * 2 + 1) * STEP_BEAT, 'L', -by, 0.28);
  }
  const end = (0.35 + n * 2 * STEP_BEAT) / T;
  return {
    T, loop: 'cycle', slope: 5, edge: [[0, 0], [0.06, 0], [0.14, 7], [end - 0.06, 7], [end + 0.04, 0], [0.56, 0], [0.64, -7], [0.44 + end, -7], [0.54 + end, 0]], dir: [[0, -30], [0.05, -30], [end, 30], [0.55, 30], [0.5 + end, -30]], speed: 2.6, yawL: -30, yawR: -30, stance: 0.28, steps,
    torso: [[0, -27], [0.04, -25], [end - 0.06, 33], [0.54, 25], [0.5 + end - 0.06, -33]], flex: 0.36,
  };
})();

/** 滑着往一边踏步，踏到板子横过来，自己停住 */
export const STEP_STOP: ClipSpec = (() => {
  const T = 8.4;
  const n = 8;
  const by = 11.5;
  const at = (i: number) => (0.7 + i * STEP_BEAT) / T;
  const steps = Array.from({ length: n * 2 }, (_, i): Step => ({ foot: i % 2 ? 'R' : 'L', from: at(i), to: at(i + 0.78), side: i % 2 ? 0.28 : 0.33, fwd: 0.02, turn: by, lift: 0.09 }));
  const end = at(n * 2);
  return {
    T, loop: 'once', slope: 5, dir: [[0, 0], [0.07, 0], [end, by * n], [1, by * n]], speed: [[0, 2.6], [0.36, 2.6], [end - 0.04, 0.5], [end + 0.04, 0], [1, 0]], yawL: 0, yawR: 0, stance: 0.28, steps,
    edge: [[0, 0], [0.1, 0], [0.2, 6], [end, 9], [1, 9]], torso: [[0, 3], [0.1, 6], [end - 0.06, by * n - 20], [1, by * n - 30]], flex: 0.36,
  };
})();

/**
 * 滑冰步：站上一只板往斜前方滑，再蹬出去，换另一只。
 * 新的那只脚落在前面、落得够开，板尾才不会踩到一起。两只脚一起踩着的时间不变，腿才不会越劈越开
 */
export const skating = (T: number, speed: number, open: number): ClipSpec => {
  const land = { side: 0.12 + 2 * SKI.back * Math.sin((open * Math.PI) / 180), fwd: 0.34, lift: 0.13 };
  const from = 0.25 / T - 0.03;
  return {
    T, loop: 'cycle', slope: 2, dir: 0, speed, yawL: open, yawR: -open, stance: 0.3,
    steps: [{ foot: 'R', from, to: 0.47, ...land }, { foot: 'L', from: from + 0.5, to: 0.97, ...land }],
    edge: [[0, 0], [0.25, 3], [0.5, 0], [0.75, -3]], inner: 4,
    torso: [[0, 0], [0.25, 9], [0.5, 0], [0.75, -9]], head: 0,
    flex: [[0, 0.46], [0.14, 0.3], [0.32, 0.26], [0.46, 0.5], [0.5, 0.46], [0.64, 0.3], [0.82, 0.26], [0.96, 0.5]],
    arms: 'swing', turn: [[0, -0.7], [0.25, 0.9], [0.5, 0.7], [0.75, -0.9]], fore: 0.02,
  };
};
/** 平时的滑冰步。换快慢用上面的 skating：滑得越快，八字越小 */
export const SKATE: ClipSpec = skating(2.7, 3.1, 13);
/** 蹬了两步就没劲了，越滑越慢，停在那里 */
export const SKATE_STALL: ClipSpec = {
  ...longer(SKATE, 6), loop: 'once', stance: 0.46, speed: [[0, 3], [0.2, 2.1], [0.44, 0.8], [0.58, 0], [1, 0]],
  edge: 0, torso: 0, turn: [[0, -0.7], [0.11, 0.9], [0.22, 0.7], [0.34, -0.9], [0.45, -0.7], [0.58, 0], [1, 0]],
};

/** 滑板车：一只脚踩板滑，另一只只穿靴子的脚往后蹬 */
export const SCOOTER: ClipSpec = {
  T: 2.2, loop: 'cycle', slope: 0, dir: 0, speed: [[0, 1.7], [0.18, 2.5], [0.5, 2.1]], bare: 'L',
  loadR: [[0, 0.62], [0.1, 0.6], [0.22, 1], [0.86, 1]], stance: 0.24,
  liftL: [[0, -0.025], [0.16, -0.025], [0.3, 0.12], [0.6, 0.16], [0.88, 0.06], [0.96, -0.025]],
  tailL: [[0, 0], [0.14, 14], [0.3, 26], [0.55, 6], [0.8, 0]],
  tipLead: [[0, 0.16], [0.16, -0.66], [0.3, -0.7], [0.62, -0.2], [0.9, 0.24]],
  torso: 0, flex: [[0, 0.46], [0.16, 0.3], [0.5, 0.26], [0.86, 0.44]],
  push: [[0, 0.1], [0.18, 1], [0.5, 0.7], [0.9, 0]],
};

/** 葫芦步：两块板一起打开，再一起收拢。板头只打开一点点，最宽跟肩差不多宽 */
export const SWIZZLE: ClipSpec = {
  T: 3.4, loop: 'cycle', slope: 4, dir: 0, speed: 2.4, stance: 0.24,
  yawL: [[0, 0], [0.13, 2.4], [0.25, 3.2], [0.37, 2.4], [0.5, 0], [0.63, -2.4], [0.75, -3.2], [0.87, -2.4]],
  yawR: [[0, 0], [0.13, -2.4], [0.25, -3.2], [0.37, -2.4], [0.5, 0], [0.63, 2.4], [0.75, 3.2], [0.87, 2.4]],
  inner: [[0, -8], [0.12, -8], [0.38, 11], [0.62, 12], [0.88, -8]],
  loadR: 0.5, torso: 0, flex: [[0, 0.22], [0.5, 0.42]],
};

/* ---------------------------------------------------------------- 跳 */

export const HOP_SPOT: ClipSpec = { T: 2, loop: 'cycle', slope: 0, dir: 0, speed: 0, yaw: 0, hops: [[0.42, 0.09]], flex: 0.26, torso: 0 };
export const HOP_GLIDE: ClipSpec = { T: 3.2, loop: 'cycle', slope: 6, dir: 0, speed: 3, hops: [[0.45, 0.11]], flex: 0.26, torso: 0 };
export const HOP_ROW: ClipSpec = { T: 3.3, loop: 'cycle', slope: 6, dir: 0, speed: 3.2, hops: [[0.1, 0.11], [0.4333, 0.11], [0.7667, 0.11]], flex: 0.28, torso: 0 };

/** 跳过横在雪上的杖：速度够，整条板子才跳得过去 */
export const HOP_BARS: ClipSpec = {
  T: 3.9, loop: 'cycle', slope: 9, dir: 0, speed: 6, hops: [[0.12, 0.17], [0.4533, 0.17], [0.7867, 0.17]], flex: 0.32, torso: 0,
  props: [0.12, 0.4533, 0.7867].map((p) => ({ kind: 'bar' as const, at: [0, 6 * (p * 3.9 + 0.186) + 0.07] as [number, number] })),
};

/** 坐在后面跳：靴子离地 h 米，板尾始终擦着雪，直到落地 */
export function tailDown(c: ClipSpec, h: number): Pick<ClipSpec, 'hops' | 'tailL' | 'tailR'> {
  const air = flight(h) / c.T;
  const tail = c.hops!.flatMap(([at]) => [0, 0.2, 0.4, 0.6, 0.8, 1].map((k): [number, number] => [at + air * k, (-Math.asin((4 * h * k * (1 - k)) / SKI.back) * 180) / Math.PI]));
  return { hops: c.hops!.map(([at]) => [at, h]), tailL: tail, tailR: tail };
}

/** 只跳一根 */
export const HOP_BAR: ClipSpec = {
  ...HOP_GLIDE, T: 3.6, slope: 8, speed: 5, hops: [[0.44, 0.18]], props: [{ kind: 'bar', at: [0, 5 * (0.44 * 3.6 + 0.192) + 0.07] }],
};
/** 跳过一条划在雪上的线 */
export const HOP_LINE: ClipSpec = { ...HOP_GLIDE, T: 3.6, speed: 4, hops: [[0.44, 0.14]], props: [{ kind: 'line', at: [0, 4 * (0.44 * 3.6 + 0.169) + 0.07] }] };
/** 直滑着，两根杖一起点 */
export const TWO_PLANTS: ClipSpec = { T: 2, loop: 'cycle', slope: 6, dir: 0, speed: 2.6, arms: 'double', plantL: 0.5, plantR: 0.5, torso: 0, flex: [[0, 0.34], [0.5, 0.26]] };
/** 直滑着前后搓脚 */
export const SCUFF: ClipSpec = { T: 1.6, loop: 'cycle', slope: 6, dir: 0, speed: 2.8, tipLead: [[0, 0.26], [0.5, -0.26]], flex: 0.36, torso: 0 };

/** 跳转：横着站住，两板同时离开雪面，在空中转到另一边，落地就咬住。只在空中往山下走，down = 走多快（米/秒） */
export const hopTurn = (T: number, h: number, yaw: number, down: number, slope: number): ClipSpec => {
  const air = (2 * Math.sqrt((2 * h) / 9.81)) / T;
  const [a, b] = [0.2, 0.7];
  // 蹬出去的那一下，人才开始往山下走；板子一落地，十分之一秒里就停住
  const go = (at: number): [number, number][] => [[at - 0.12 / T, 0], [at, down], [at + air, down], [at + air + 0.1 / T, 0]];
  return {
    T, loop: 'cycle', slope, dir: 0, speed: [...go(a), ...go(b)], hops: [[a, h], [b, h]],
    yaw: [[0, -yaw], [a - 0.02, -yaw], [a + air * 0.94, yaw], [b - 0.02, yaw], [b + air * 0.94, -yaw]],
    edge: [[0, -22], [a - 0.02, -20], [a + air * 0.9, 22], [b - 0.02, 20], [b + air * 0.9, -22]],
    torso: [[0, -9], [a, -5], [0.5, 9], [b, 5]], torsoLean: [[0, 7], [a, 5], [0.5, -7], [b, -5]],
    loadR: [[0, 0.32], [a, 0.36], [a + air, 0.62], [0.5, 0.68], [b, 0.64], [b + air, 0.38]],
    tipLead: [[0, -0.07], [a, -0.07], [a + air, 0.07], [b, 0.07], [b + air, -0.07]],
    flex: 0.36, plantL: a - 0.01, plantR: b - 0.01,
  };
};
export const HOP_TURN = hopTurn(3, 0.16, 70, 1.2, 17);
/** 横着站在坡上，跳起来，落回原处 */
export const HOP_ACROSS: ClipSpec = {
  T: 2.4, loop: 'cycle', slope: 15, dir: 0, speed: 0, yaw: 84, edge: 13, loadR: 0.66, torso: 22, torsoLean: -7, tipLead: 0.08, flex: 0.34, hops: [[0.4, 0.13]], plantR: 0.38,
};
/** 跳一下，站住三秒，再跳回来 */
export const HOP_HOLD: ClipSpec = hopTurn(6.6, 0.16, 70, 1.2, 17);

/* -------------------------------------------------------------- 平地 */

/** 平板 360：身体带着板子慢慢转一整圈，板子一直是平的 */
export const SPIN: ClipSpec = {
  T: 7, loop: 'cycle', slope: 4, dir: 0, speed: 2.3,
  yaw: [[0, 0], [0.12, 8], [0.3, 92], [0.5, 180], [0.68, 268], [0.86, 352], [1, 360]],
  torso: [[0, 0], [0.09, 18], [0.28, 112], [0.5, 194], [0.66, 280], [0.84, 356], [1, 360]],
  head: [[0, 0], [0.07, 34], [0.26, 148], [0.46, 220], [0.62, 312], [0.8, 360], [1, 360]],
  edge: [[0, 0], [0.18, 0], [0.27, 4], [0.33, 4], [0.42, 0], [0.57, 0], [0.65, -4], [0.71, -4], [0.8, 0], [1, 0]], flex: [[0, 0.3], [0.2, 0.18], [0.36, 0.32], [0.5, 0.3], [0.62, 0.18], [0.8, 0.32], [1, 0.3]],
};
/** 转到横着，再转回直滑。横着溜的时候，往山上侧留一点点刃，山下的刃才不会绊住 */
export const QUARTER_SPIN: ClipSpec = {
  T: 5, loop: 'cycle', slope: 4, dir: 0, speed: 2.1,
  yaw: [[0, 0], [0.1, 0], [0.42, 88], [0.56, 88], [0.88, 0]], torso: [[0, 0], [0.06, 10], [0.38, 78], [0.52, 70], [0.82, 0]], head: [[0, 0], [0.05, 26], [0.34, 84], [0.48, 40], [0.6, 0]],
  edge: [[0, 0], [0.22, 0], [0.4, 4], [0.58, 4], [0.76, 0], [1, 0]], flex: [[0, 0.32], [0.2, 0.18], [0.42, 0.32], [0.56, 0.3], [0.7, 0.18], [0.9, 0.32]],
};
/** 转半圈倒着滑一段，再转回来 */
export const HALF_SPIN: ClipSpec = {
  T: 8, loop: 'cycle', slope: 4, dir: 0, speed: 2.2,
  yaw: [[0, 0], [0.08, 0], [0.32, 180], [0.52, 180], [0.78, 0]], torso: [[0, 0], [0.05, 10], [0.29, 196], [0.5, 200], [0.74, 0]],
  head: [[0, 0], [0.04, 30], [0.26, 236], [0.5, 262], [0.62, 160], [0.78, 0]],
  edge: [[0, 0], [0.13, 0], [0.18, 4], [0.22, 4], [0.27, 0], [0.58, 0], [0.63, 4], [0.67, 4], [0.72, 0], [1, 0]], flex: [[0, 0.32], [0.18, 0.18], [0.34, 0.34], [0.52, 0.32], [0.64, 0.18], [0.8, 0.34]],
};
/** 倒着滑时，板头打开这么多度，两脚要站多宽，板尾才不会叠在一起 */
const tailRoom = (open: number) => 0.17 + 2 * SKI.back * Math.sin((open * Math.PI) / 180);
/** 倒着滑：板尾朝山下，板头朝外打开，开口朝着山上。胯和肩膀转开一点，脸从肩膀上方看向山下 */
export const BACKWARD: ClipSpec = {
  T: 4, loop: 'cycle', slope: 4, dir: 0, face: 180, speed: 2, yaw: 180, wedge: 0, crossL: -11, crossR: -11, inner: 7, stance: tailRoom(11),
  torso: 236, head: [[0, 308], [0.5, 314]], flex: 0.34, fore: 0.05,
};
/** 倒着滑，内刃松一点就快，立起来就慢 */
export const BACKWARD_PACE: ClipSpec = {
  ...BACKWARD, T: 5, speed: [[0, 1.4], [0.3, 2.1], [0.7, 1]], inner: [[0, 9], [0.3, 4], [0.7, 14]],
  crossL: [[0, -13], [0.3, -8], [0.7, -16]], crossR: [[0, -13], [0.3, -8], [0.7, -16]], stance: [[0, tailRoom(13)], [0.3, tailRoom(8)], [0.7, tailRoom(16)]],
};
/** 倒着溜一段，内刃越立越多，停住 */
export const BACKWARD_STOP: ClipSpec = {
  ...BACKWARD, T: 5.5, loop: 'once', speed: [[0, 1.3], [0.36, 1.7], [0.7, 0], [1, 0]],
  crossL: [[0, -9], [0.36, -9], [0.66, -19], [1, -18]], crossR: [[0, -9], [0.36, -9], [0.66, -19], [1, -18]],
  stance: [[0, tailRoom(9)], [0.36, tailRoom(9)], [0.66, tailRoom(19)], [1, tailRoom(18)]],
  inner: [[0, 4], [0.36, 4], [0.66, 17], [1, 15]], flex: [[0, 0.32], [0.36, 0.32], [0.68, 0.46], [1, 0.4]],
};

/* ------------------------------------------------------------ 斜着滑 */

/** 犁式花环，一次比一次更朝下 */
export const GARLAND_DEEPER: ClipSpec = {
  T: 10, loop: 'once', slope: 10, speed: [[0, 2.7], [0.14, 2.8], [0.3, 2.6], [0.46, 3], [0.64, 2.7], [0.81, 3.4], [1, 2.6]],
  dir: [[0, 74], [0.14, 54], [0.3, 79], [0.46, 34], [0.64, 79], [0.81, 12], [1, 80]],
  yaw: [[0, 74], [0.14, 54], [0.28, 81], [0.46, 34], [0.61, 82], [0.81, 12], [0.97, 84], [1, 84]],
  wedge: [[0, 4], [0.07, 14], [0.17, 14], [0.27, 1], [0.34, 5], [0.4, 14], [0.5, 14], [0.6, 1], [0.68, 5], [0.74, 14], [0.86, 14], [0.96, 1], [1, 0]],
  edge: [[0, 6], [0.09, 1], [0.23, 10], [0.31, 11], [0.41, 0], [0.55, 10], [0.64, 11], [0.75, 0], [0.89, 11], [1, 11]],
  loadR: [[0, 0.74], [0.07, 0.42], [0.13, 0.44], [0.19, 0.82], [0.31, 0.82], [0.39, 0.38], [0.45, 0.42], [0.52, 0.82], [0.64, 0.82], [0.73, 0.36], [0.8, 0.42], [0.87, 0.84], [1, 0.76]],
  torso: [[0, 36], [0.46, 32], [0.81, 20], [1, 36]], torsoLean: -5,
  flex: [[0, 0.3], [0.08, 0.26], [0.24, 0.42], [0.4, 0.26], [0.56, 0.42], [0.74, 0.26], [0.92, 0.44], [1, 0.36]],
};
/** 犁式花环，前两次收回来，第三次放它转过去，一直踩着原来的山上脚，滑完整个弯 */
export const GARLAND_THROUGH: ClipSpec = {
  T: 11.5, loop: 'once', slope: 10, speed: [[0, 2.7], [0.5, 2.7], [0.7, 3.4], [0.88, 2.7], [1, 2.5]],
  dir: [[0, 74], [0.12, 42], [0.25, 78], [0.37, 40], [0.5, 78], [0.6, 44], [0.7, 0], [0.82, -50], [0.92, -74], [1, -78]],
  yaw: [[0, 74], [0.12, 42], [0.23, 81], [0.37, 40], [0.48, 81], [0.6, 42], [0.69, 0], [0.81, -54], [0.91, -78], [1, -80]],
  wedge: [[0, 4], [0.06, 14], [0.15, 14], [0.23, 1], [0.29, 5], [0.34, 14], [0.4, 14], [0.48, 1], [0.54, 5], [0.6, 14], [0.8, 14], [0.92, 1], [1, 0]],
  edge: [[0, 6], [0.08, 0], [0.19, 10], [0.25, 11], [0.34, 0], [0.45, 10], [0.5, 11], [0.59, 0], [0.7, -6], [0.84, -10], [1, -11]],
  loadR: [[0, 0.74], [0.06, 0.4], [0.11, 0.42], [0.17, 0.82], [0.24, 0.82], [0.31, 0.4], [0.36, 0.42], [0.42, 0.82], [0.49, 0.82], [0.56, 0.38], [0.64, 0.2], [0.9, 0.16], [1, 0.22]],
  torso: [[0, 34], [0.5, 34], [0.6, 26], [0.71, 0], [0.84, -26], [1, -34]], torsoLean: [[0, -5], [0.5, -5], [0.62, 1], [0.74, 6], [1, 5]],
  flex: [[0, 0.3], [0.07, 0.26], [0.2, 0.42], [0.34, 0.26], [0.45, 0.42], [0.57, 0.24], [0.76, 0.46], [0.92, 0.4], [1, 0.34]],
};

/** 落叶飘：板子一直横着，往斜前方滑一段，再往斜后方滑一段 */
export const LEAF: ClipSpec = {
  T: 7.2, loop: 'cycle', slope: 13, face: 0, dir: [[0, 0], [0.12, 46], [0.36, 46], [0.5, 0], [0.62, -46], [0.86, -46]], speed: [[0, 0.95], [0.24, 1.4], [0.5, 0.95], [0.74, 1.4]],
  yaw: [[0, 90], [0.14, 80], [0.36, 80], [0.5, 90], [0.64, 101], [0.86, 101]],
  edge: [[0, 9], [0.12, 5], [0.36, 5], [0.5, 9], [0.62, 5], [0.86, 5]],
  torso: [[0, 44], [0.24, 48], [0.5, 42], [0.74, 34]], head: [[0, 20], [0.24, 40], [0.5, 10], [0.74, -26]],
  torsoLean: -7, loadR: 0.72, tipLead: 0.1, flex: 0.36, fore: [[0, 0.01], [0.2, 0.05], [0.5, 0], [0.72, -0.05]],
};

/** 只往前飘：从直着溜，到斜着往前下方走，再停住 */
export const LEAF_FORE: ClipSpec = {
  T: 5, loop: 'once', slope: 13, dir: [[0, 0], [0.24, 0], [0.42, 46], [1, 46]], speed: [[0, 1], [0.4, 1.3], [0.76, 1.4], [0.9, 0], [1, 0]],
  yaw: [[0, 90], [0.24, 90], [0.44, 80], [1, 80]], edge: [[0, 6], [0.76, 5], [0.9, 15], [1, 12]],
  torso: [[0, 44], [0.5, 48], [1, 46]], head: [[0, 20], [0.4, 40], [1, 40]],
  torsoLean: [[0, -7], [0.76, -7], [0.9, -10], [1, -9]], loadR: 0.72, tipLead: 0.1, flex: [[0, 0.34], [0.76, 0.34], [0.9, 0.46], [1, 0.38]], fore: [[0, 0.01], [0.22, 0.01], [0.4, 0.05], [1, 0.04]],
};

/** 横滑急刹：放平就溜，一立就停，点上杖站住 */
export const SLIP_SET: ClipSpec = {
  T: 5, loop: 'cycle', slope: 15, dir: 0, speed: [[0, 0], [0.12, 0], [0.24, 1.3], [0.5, 1.7], [0.6, 0.1], [0.66, 0]],
  yaw: 88, edge: [[0, 21], [0.1, 20], [0.2, 5], [0.48, 5], [0.58, 24], [0.7, 23]],
  torso: 34, torsoLean: [[0, -12], [0.12, -11], [0.24, -5], [0.48, -5], [0.6, -13]],
  loadR: [[0, 0.84], [0.14, 0.8], [0.26, 0.66], [0.48, 0.66], [0.6, 0.88]], tipLead: 0.1,
  flex: [[0, 0.4], [0.12, 0.34], [0.26, 0.24], [0.46, 0.24], [0.6, 0.5], [0.74, 0.42]], plantR: 0.59, tap: { stay: 0.8 },
};

/** 斜滑降里踏步：up = 山上脚每次多往上迈多少。踏完重量回到山下脚，再滑一小段 */
export const traverseStep = (up: number, n: number, T: number): ClipSpec => ({
  T, loop: 'once', slope: 11, dir: 72, speed: 2.5, yawL: 74, yawR: 74, stance: 0.28, loadR: 0.78,
  steps: Array.from({ length: n }, (_, i) => i).flatMap((i): Step[] => {
    const beat = 1 / (n * 2 + 2.5);
    return [
      { foot: 'L', from: (i * 2 + 0.6) * beat, to: (i * 2 + 1.35) * beat, side: 0.28 + up, fwd: 0.05, lift: 0.11 },
      { foot: 'R', from: (i * 2 + 1.6) * beat, to: (i * 2 + 2.35) * beat, side: 0.28, fwd: -0.05, lift: 0.11 },
    ];
  }),
  edge: 9, torso: 44, head: 56, torsoLean: -4, flex: 0.34,
});
export const TRAVERSE_HOP: ClipSpec = {
  T: 4.2, loop: 'once', slope: 11, dir: 72, speed: 3, yaw: 74, edge: 9, loadR: 0.7, torso: 42, head: 54, torsoLean: -6, tipLead: 0.1, flex: 0.32,
  hops: [[0.2, 0.1], [0.48, 0.1], [0.76, 0.1]],
};

/** 往山上滑的弧线：从 from 度开始，一直拐到停 */
export const uphillArc = (from: number, T: number, v: number, skid: number): ClipSpec => ({
  T, loop: 'once', slope: 11,
  dir: [[0, from], [0.12, from], [0.4, from + (104 - from) * 0.42], [0.68, 96], [0.84, 104], [1, 104]],
  speed: [[0, v], [0.3, v * 1.04], [0.6, v * 0.62], [0.78, 0.25], [0.86, 0], [1, 0]],
  yaw: [[0, from], [0.12, from + 1], [0.4, from + (104 - from) * 0.42 + skid], [0.68, 98 + skid * 0.7], [0.84, 105], [1, 105]],
  edge: [[0, from * 0.09], [0.12, 5], [0.34, 14], [0.62, 18], [0.8, 15], [1, 13]],
  loadR: [[0, 0.62], [0.16, 0.72], [0.4, 0.88], [0.8, 0.8], [1, 0.76]],
  torso: [[0, from * 0.55], [0.4, from * 0.5 + 14], [0.75, 52], [1, 56]], torsoLean: [[0, -3], [0.4, -4], [0.75, -8], [1, -7]],
  tipLead: [[0, 0.04], [0.4, 0.1], [1, 0.1]], flex: [[0, 0.28], [0.2, 0.32], [0.55, 0.5], [0.8, 0.4], [1, 0.32]],
});

/** 只站山上脚，往山上拐到停 */
export const INSIDE_ARC: ClipSpec = {
  ...uphillArc(44, 5.6, 3.6, 4),
  loadR: [[0, 0.6], [0.1, 0.2], [0.18, 0], [0.86, 0], [1, 0.4]], torsoLean: [[0, -3], [0.2, 1], [0.6, 3], [0.86, -2], [1, -6]],
  liftR: [[0, 0], [0.12, 0], [0.24, 0.12], [0.84, 0.12], [0.94, 0]], tailR: [[0, 0], [0.12, 0], [0.24, 7], [0.84, 7], [0.94, 0]],
};

/** 平行花环：只放平、只立刃，板头朝下一点又回来，不过滚落线。n = 一次横穿做几个，low = 板头最朝下时离滚落线多少度 */
export const garland = (skid: number, v: number, n = 3, low = 35): ClipSpec => {
  // 每一个半弯写一遍，再首尾接起来
  const row = (first: number, last: number, one: [number, number][]): [number, number][] => [
    [0, first],
    ...Array.from({ length: n }, (_, i) => one.map(([p, x]): [number, number] => [(i + p) / n, x])).flat(),
    [1, last],
  ];
  return {
    T: 2.6 * n, loop: 'once', slope: 13,
    dir: row(76, 82, [[0.39, low], [0.93, 80]]),
    yaw: row(76, 83, [[0.39, low], [0.81, 78 + skid], [0.99, 81]]),
    speed: row(v * 0.86, v * 0.82, [[0.54, v * 1.06], [0.99, v * 0.86]]),
    edge: row(10, 13, [[0.24, 1], [0.42, 3], [0.72, 18], [0.99, 14]]),
    loadR: row(0.72, 0.78, [[0.27, 0.55], [0.66, 0.88], [0.99, 0.8]]),
    torso: row(40, 48, [[0.39, low * 0.68], [0.93, 46]]), torsoLean: -5, tipLead: 0.09,
    flex: row(0.34, 0.36, [[0.25, 0.18], [0.72, 0.46]]),
  };
};

/** 一弯一停：滑满一个弯，滑到停，站稳了再走 */
export const TURN_STOP: ClipSpec = {
  T: 6.4, loop: 'once', slope: 12,
  dir: [[0, -62], [0.1, -62], [0.36, 0], [0.62, 78], [0.78, 98], [1, 99]],
  speed: [[0, 3.6], [0.2, 4.2], [0.42, 4.4], [0.66, 2.3], [0.8, 0.2], [0.85, 0], [1, 0]],
  yaw: [[0, -62], [0.08, -60], [0.34, 8], [0.58, 88], [0.74, 101], [1, 100]],
  edge: [[0, -7], [0.1, 0], [0.22, 12], [0.4, 21], [0.62, 21], [0.8, 16], [1, 13]],
  loadR: [[0, 0.3], [0.1, 0.5], [0.24, 0.82], [0.5, 0.9], [0.8, 0.8], [1, 0.76]],
  torso: [[0, -26], [0.12, -20], [0.36, 4], [0.62, 34], [1, 44]], torsoLean: [[0, 4], [0.12, 0], [0.4, 4], [0.62, 0], [0.8, -8], [1, -7]],
  tipLead: [[0, -0.06], [0.12, 0], [0.4, 0.1], [1, 0.1]], flex: [[0, 0.3], [0.09, 0.16], [0.4, 0.42], [0.66, 0.5], [0.82, 0.38], [1, 0.32]], plantL: 0.07,
};

/** 同一个弯，从横着站好开始：先看山上，再放板头下去。stand = 站着的时候是多少 */
export const fromRest = (t: Track, stand: number): Track =>
  typeof t === 'number' ? t : [[0, stand], [0.13, stand], ...t.filter(([p]) => p > 0.05).map(([p, v]): [number, number] => [0.22 + 0.78 * p, v])];
export const REST_TURN_STOP: ClipSpec = {
  ...TURN_STOP, T: 8.2,
  dir: fromRest(TURN_STOP.dir, -88), yaw: fromRest(TURN_STOP.yaw!, -88), edge: fromRest(TURN_STOP.edge!, -13),
  speed: [[0, 0], [0.13, 0], [0.24, 0.9], [0.36, 2.4], [0.5, 3.8], [0.58, 4], [0.735, 2.3], [0.844, 0.2], [0.883, 0], [1, 0]],
  loadR: fromRest(TURN_STOP.loadR!, 0.24), torso: fromRest(TURN_STOP.torso!, -80), torsoLean: fromRest(TURN_STOP.torsoLean!, 8),
  tipLead: fromRest(TURN_STOP.tipLead!, -0.1), flex: fromRest(TURN_STOP.flex!, 0.28), plantL: 0.275,
  // 先从肩膀上方看清山上，再看要去的地方
  head: [[0, -156], [0.09, -156], [0.18, -62], [0.31, -12], [0.45, 24], [0.7, 58], [1, 50]],
};

/** 连环急停：直滑，甩到一边刹一下，放开，再甩到另一边 */
export const HOCKEY_LINK: ClipSpec = {
  T: 6, loop: 'cycle', slope: 14, dir: 0, speed: [[0, 4.2], [0.06, 4.4], [0.24, 1.5], [0.32, 1.7], [0.5, 4.2], [0.56, 4.4], [0.74, 1.5], [0.82, 1.7]],
  yaw: [[0, 0], [0.03, 0], [0.15, 76], [0.26, 80], [0.44, 0], [0.53, 0], [0.65, -76], [0.76, -80], [0.94, 0]],
  edge: [[0, 0], [0.05, 0], [0.13, 9], [0.21, 24], [0.28, 14], [0.4, 0], [0.55, 0], [0.63, -9], [0.71, -24], [0.78, -14], [0.9, 0]],
  loadR: [[0, 0.5], [0.05, 0.5], [0.2, 0.76], [0.28, 0.72], [0.42, 0.5], [0.55, 0.5], [0.7, 0.24], [0.78, 0.28], [0.92, 0.5]],
  torso: [[0, 0], [0.18, 15], [0.4, 0], [0.5, 0], [0.68, -15], [0.9, 0]], torsoLean: [[0, 0], [0.12, 1], [0.22, -5], [0.36, 0], [0.62, -1], [0.72, 5], [0.86, 0]],
  tipLead: [[0, 0], [0.2, 0.09], [0.4, 0], [0.55, 0], [0.7, -0.09], [0.9, 0]],
  flex: [[0, 0.26], [0.06, 0.14], [0.2, 0.52], [0.34, 0.3], [0.5, 0.26], [0.56, 0.14], [0.7, 0.52], [0.84, 0.3]],
};

/** 只往一边刹，刹一下放开，再刹同一边 */
export const HOCKEY_SAME: ClipSpec = (() => {
  const half = (t: Track): Track => (typeof t === 'number' ? t : t.filter(([p]) => p < 0.5).flatMap(([p, v]): [number, number][] => [[p, v], [p + 0.5, v]]).sort((a, b) => a[0] - b[0]));
  const { yaw, edge, loadR, torso, torsoLean, tipLead } = HOCKEY_LINK;
  return { ...HOCKEY_LINK, yaw: half(yaw!), edge: half(edge!), loadR: half(loadR!), torso: half(torso!), torsoLean: half(torsoLean!), tipLead: half(tipLead!) };
})();

/** 螃蟹步：八字不变，站到哪只脚上，就往另一边斜着走 */
export const CRAB: ClipSpec = {
  T: 7, loop: 'cycle', slope: 9, dir: [[0, 12], [0.4, 12], [0.5, -12], [0.9, -12]], speed: 2.5, yaw: 0, wedge: 12, wedgeEdge: 17,
  edge: [[0, 9], [0.4, 9], [0.5, -9], [0.9, -9]], loadR: [[0, 0.9], [0.4, 0.9], [0.5, 0.1], [0.9, 0.1]], torso: 0, head: 0,
  torsoLean: [[0, -5], [0.4, -5], [0.5, 5], [0.9, 5]], flex: 0.42, stance: 0.34,
};

/* -------------------------------------------------------- 站在一只脚上 */

/** 单脚 J 弯：直滑，抬起内脚，用外脚一直拐到停。出发时板子越横，山下脚一开始就踩得越实 */
export const oneJ = (from: number): ClipSpec => ({
  T: 5.4, loop: 'once', slope: 10,
  dir: [[0, from], [0.26, from], [0.5, from + (102 - from) * 0.45], [0.72, 94], [0.86, 102], [1, 102]],
  speed: [[0, 3.2], [0.36, 3.6], [0.62, 2.3], [0.8, 0.3], [0.87, 0], [1, 0]],
  yaw: [[0, from], [0.25, from], [0.5, from + (102 - from) * 0.45 + 9], [0.72, 99], [0.86, 103], [1, 103]],
  edge: [[0, from * 0.08], [0.26, 3], [0.42, 13], [0.68, 17], [0.85, 14], [1, 12]],
  loadR: [[0, 0.52 + from * 0.004], [0.1, 0.55 + from * 0.004], [0.2, 0.98], [0.92, 0.98], [1, 0.8]],
  liftL: [[0, 0], [0.12, 0], [0.24, 0.07], [0.88, 0.07], [0.98, 0]], tailL: [[0, 0], [0.12, 0], [0.24, 7], [0.88, 7], [0.98, 0]],
  torso: [[0, from * 0.5], [0.5, 24], [0.8, 50], [1, 54]], torsoLean: [[0, 0], [0.2, -3], [0.6, -5], [0.85, -8], [1, -7]],
  tipLead: [[0, 0], [0.3, 0.06], [1, 0.08]], flex: [[0, 0.28], [0.2, 0.3], [0.6, 0.46], [0.86, 0.36], [1, 0.32]],
});

/** 只穿一只板直滑：没穿板的脚悬着 */
export const ONE_SKI_RUN: ClipSpec = {
  T: 4, loop: 'cycle', slope: 5, dir: 0, speed: 2.6, bare: 'L', loadR: 1, liftL: 0.07, tailL: 0, tipLead: -0.05, stance: 0.2, torso: 0, flex: [[0, 0.32], [0.5, 0.4]],
};

/** 站着旧外脚，山上脚先踩下去滑，再进弯：斜着滑时先换熟 */
export const SWITCH_FOOT: ClipSpec = {
  T: 6, loop: 'once', slope: 11, dir: 70, speed: 3, yaw: 71, edge: [[0, 9], [0.4, 9], [0.6, 5], [1, 5]], torso: 40, torsoLean: [[0, -7], [0.4, -7], [0.55, -1], [1, -1]], tipLead: 0.09,
  loadR: [[0, 0.85], [0.1, 1], [0.36, 1], [0.5, 0], [0.9, 0], [1, 0.1]],
  liftL: [[0, 0], [0.08, 0], [0.18, 0.07], [0.32, 0.07], [0.42, 0]], tailL: [[0, 0], [0.08, 0], [0.18, 7], [0.32, 7], [0.42, 0]],
  liftR: [[0, 0], [0.46, 0], [0.56, 0.07], [0.88, 0.07], [0.97, 0]], tailR: [[0, 0], [0.46, 0], [0.56, 7], [0.88, 7], [0.97, 0]],
  flex: [[0, 0.32], [0.42, 0.24], [0.6, 0.36], [1, 0.32]],
};

/** 原地倾内脚：站在一只脚上，另一只脚提起一点，往小脚趾那一侧倾。倾的是脚踝：膝盖留在原处，脚往站着的那只靴子收 */
export const TIP_FOOT: ClipSpec = {
  T: 6, loop: 'cycle', slope: 0, dir: 0, speed: 0, yawL: 0, yawR: 0, stance: 0.27, flex: 0.36, torso: 0,
  loadR: [[0, 0.5], [0.08, 1], [0.42, 1], [0.5, 0.5], [0.58, 0], [0.92, 0]],
  steps: [
    { foot: 'L', from: 0.13, to: 0.23, side: 0.175, lift: 0 }, { foot: 'L', from: 0.34, to: 0.42, side: 0.27, lift: 0 },
    { foot: 'R', from: 0.63, to: 0.73, side: 0.175, lift: 0 }, { foot: 'R', from: 0.84, to: 0.92, side: 0.27, lift: 0 },
  ],
  liftL: [[0, 0], [0.09, 0], [0.17, 0.05], [0.36, 0.05], [0.44, 0]], edgeL: [[0, 0], [0.13, 0], [0.23, 10], [0.34, 10], [0.42, 0]],
  liftR: [[0, 0], [0.59, 0], [0.67, 0.05], [0.86, 0.05], [0.94, 0]], edgeR: [[0, 0], [0.63, 0], [0.73, -10], [0.84, -10], [0.92, 0]],
};

/** 摔倒在山上侧，把板子收到身体下面，撑着站起来 */
export const GET_UP: ClipSpec = {
  T: 5.5, loop: 'once', slope: 7, dir: 90, face: 90, speed: 0, yaw: 90, stance: 0.24, edge: [[0, 30], [0.4, 30], [0.58, 28], [0.78, 12], [1, 8]],
  sit: [[0, 1.95], [0.22, 1.95], [0.5, 1.15], [0.78, 0], [1, 0]], torsoLean: [[0, 34], [0.22, 34], [0.5, 10], [0.78, -4], [1, -4]],
  flex: [[0, 0.98], [0.24, 0.98], [0.52, 0.94], [0.82, 0.4], [1, 0.3]], loadR: 0.62, torso: [[0, 84], [0.5, 76], [1, 62]], tipLead: 0.06,
};

/** 八字拐到停：一直踩着外脚 */
export const WEDGE_ARC: ClipSpec = {
  T: 5.6, loop: 'once', slope: 8, dir: [[0, 0], [0.16, 0], [0.42, 38], [0.7, 84], [0.84, 92], [1, 92]], speed: [[0, 2.5], [0.22, 2.9], [0.5, 2.1], [0.74, 0.5], [0.84, 0], [1, 0]],
  wedge: 17, edge: [[0, 0], [0.18, 1], [0.45, 7], [0.8, 7], [1, 6]], loadR: [[0, 0.5], [0.12, 0.52], [0.28, 0.84], [0.8, 0.84], [1, 0.72]],
  torso: [[0, 0], [0.45, 18], [0.84, 48], [1, 50]], torsoLean: [[0, 0], [0.24, -7], [0.8, -9], [1, -7]], flex: 0.5,
};

/** 犁式刹车：平行滑两三秒，推成大八字，停住 */
export const WEDGE_STOP: ClipSpec = {
  T: 6, loop: 'once', slope: 6, dir: 0,
  speed: [[0, 2.8], [0.3, 3.1], [0.52, 2], [0.78, 0.15], [0.84, 0], [1, 0]],
  wedge: [[0, 0], [0.26, 0], [0.48, 19], [0.74, 27], [1, 27]],
  wedgeEdge: [[0, 9], [0.4, 9], [0.74, 13], [1, 12]],
  flex: [[0, 0.24], [0.26, 0.2], [0.5, 0.36], [0.76, 0.46], [1, 0.36]],
};

/** 定点停：记号就在停下来的地方旁边 */
export const STOP_MARK: ClipSpec = {
  T: 6, loop: 'once', slope: 8, dir: 0, speed: [[0, 2.6], [0.24, 3.1], [0.48, 2.5], [0.72, 0.5], [0.82, 0], [1, 0]], yaw: 0,
  wedge: [[0, 7], [0.24, 7], [0.48, 16], [0.74, 26], [1, 26]], wedgeEdge: [[0, 9], [0.4, 10], [0.74, 17], [1, 15]],
  flex: [[0, 0.3], [0.4, 0.34], [0.7, 0.5], [0.86, 0.44], [1, 0.36]], fore: 0.01, torso: 0, props: [{ kind: 'stub', at: [0.88, 10.75] }],
};

/** 数到五就停：一直留着一点八字滑五秒，一下推开，两个板长以内站住 */
export const COUNT_STOP: ClipSpec = {
  ...STOP_MARK, T: 7.2, speed: [[0, 1.7], [0.3, 2.3], [0.57, 2.5], [0.7, 1.3], [0.8, 0], [1, 0]], props: undefined,
  wedge: [[0, 9], [0.56, 9], [0.7, 27], [1, 27]], wedgeEdge: [[0, 10], [0.56, 10], [0.72, 20], [0.86, 17], [1, 15]],
  flex: [[0, 0.3], [0.54, 0.3], [0.71, 0.54], [0.84, 0.46], [1, 0.36]],
};

/** 横滑接小弯：溜一段，放开刃，接两个小弯，再回到横滑 */
export const SLIP_TURN: ClipSpec = {
  T: 7.6, loop: 'cycle', slope: 15, dir: [[0, 0], [0.2, 0], [0.3, 13], [0.38, 6], [0.5, -36], [0.62, -4], [0.74, 34], [0.86, 14], [0.95, 0]],
  speed: [[0, 1.3], [0.2, 1.5], [0.36, 3.1], [0.56, 3.4], [0.76, 2.9], [0.92, 1.4]],
  yaw: [[0, 84], [0.18, 84], [0.27, 58], [0.38, -6], [0.5, -56], [0.62, -2], [0.74, 58], [0.88, 84]],
  edge: [[0, 9], [0.15, 6], [0.25, 0], [0.38, -13], [0.5, -15], [0.56, 0], [0.66, 15], [0.78, 17], [0.92, 10]],
  loadR: [[0, 0.72], [0.18, 0.66], [0.26, 0.5], [0.38, 0.16], [0.5, 0.18], [0.57, 0.5], [0.67, 0.84], [0.8, 0.82], [0.94, 0.74]],
  torso: [[0, 28], [0.2, 26], [0.38, 0], [0.5, -10], [0.62, 0], [0.76, 14]], torsoLean: [[0, -7], [0.2, -6], [0.34, 0], [0.45, 4], [0.58, 0], [0.7, -4], [0.9, -7]],
  tipLead: [[0, 0.09], [0.22, 0.05], [0.4, -0.08], [0.52, -0.08], [0.66, 0.08]], flex: [[0, 0.38], [0.22, 0.18], [0.42, 0.5], [0.56, 0.24], [0.72, 0.52], [0.9, 0.4]], plantR: 0.24, plantL: 0.55,
};

/** 跨步进弯：弯尾从旧外脚蹬出去，跨到新的外脚上，再转 */
export const STEP_ARC: ClipSpec = (() => {
  const A = 46;
  const heads = Array.from({ length: 16 }, (_, i): [number, number] => [i / 16, -A * Math.cos((2 * Math.PI * i) / 16)]);
  return {
    T: 7, loop: 'cycle', slope: 11, speed: 5.4, dir: heads, yawL: heads, yawR: heads, stance: 0.32,
    steps: [
      { foot: 'R', from: 0.94, to: 0.9999, side: 0.72, fwd: 0.05, lift: 0.1 },
      { foot: 'L', from: 0.05, to: 0.15, side: 0.32, fwd: 0.02, lift: 0.09 },
      { foot: 'L', from: 0.44, to: 0.5, side: 0.72, fwd: 0.05, lift: 0.1 },
      { foot: 'R', from: 0.55, to: 0.65, side: 0.32, fwd: 0.02, lift: 0.09 },
    ],
    edge: [[0, 0], [0.12, 13], [0.25, 27], [0.4, 18], [0.5, 0], [0.62, -13], [0.75, -27], [0.9, -18]],
    torso: heads.map(([p, a]): [number, number] => [p, a * 0.5]), head: heads.map(([p]): [number, number] => [p, -A * 0.5 * Math.cos(2 * Math.PI * (p + 0.07))]),
    loadR: [[0, 0.94], [0.05, 1], [0.15, 1], [0.25, 0.9], [0.4, 0.88], [0.44, 1], [0.5, 0.06], [0.55, 0], [0.65, 0], [0.75, 0.1], [0.9, 0.12], [0.94, 0]],
    torsoLean: [[0, 0], [0.25, 7], [0.5, 0], [0.75, -7]], flex: [[0, 0.36], [0.08, 0.3], [0.25, 0.42], [0.42, 0.62], [0.5, 0.36], [0.58, 0.3], [0.75, 0.42], [0.92, 0.62]],
  };
})();

/* ---------------------------------------------------- 大小快慢一路在变 */

/** 沙漏弯：从大弯收到小弯，再放回大弯 */
export const HOURGLASS: Leg[] = [
  { T: 7.6, v: 5, A: 62, skid: 10 },
  { T: 6.6, v: 4.9, A: 58, skid: 12 },
  { T: 5.4, v: 4.6, A: 54, skid: 15 },
  { T: 4.2, v: 4.2, A: 48, skid: 18, sep: 0.8 },
  { T: 3.2, v: 3.8, A: 44, skid: 21, sep: 0.95 },
  { T: 2.6, v: 3.6, A: 42, skid: 23, sep: 1 },
  { T: 2.6, v: 3.6, A: 42, skid: 23, sep: 1 },
  { T: 3.2, v: 3.8, A: 44, skid: 21, sep: 0.95 },
  { T: 4.2, v: 4.2, A: 48, skid: 18, sep: 0.8 },
  { T: 5.8, v: 4.7, A: 56, skid: 13 },
];
/** 四个大弯，再接四个小一点的 */
export const BIG_THEN_SMALL: Leg[] = [
  ...Array.from({ length: 4 }, () => ({ T: 7.4, v: 4.9, A: 62 })),
  ...Array.from({ length: 4 }, () => ({ T: 4.6, v: 4.4, A: 52, skid: 17 })),
];
/** 换道弯：三个小弯，斜着换到旁边一条道，再来三个 */
export const LANES: Leg[] = [{ wait: 1.5 }, {}, {}, { wait: 1.5 }, {}, {}];
/** 停稳：写在一串弯的开头。前一个弯自己滑到横过来、停住，站一会儿，再从这里出发 */
export const REST = { wait: 1.5, v: 0.02, A: 82 };
/** 时快时慢：弯放得开就快，收得圆就慢 */
export const PACE: Leg[] = [
  // 每个弯里，都是从自己的大小、快慢，慢慢变到下一个弯的
  { T: 5, v: 4, A: 48 }, { T: 5, v: 5.2, A: 38 }, { T: 6, v: 5.5, A: 40 }, { T: 7.4, v: 4.6, A: 64 }, { T: 7.4, v: 3.4, A: 82 }, { T: 6, v: 2.9, A: 80 },
];
/** 路过一根标志杆，下一个弯就变：放开，滑圆，再放开一点。雪道边每 11 米一根杆，正好都在换弯的时候路过 */
export const BY_MARKERS: Leg[] = [0, 1].flatMap(() => [{ T: 5.45, v: 4.6, A: 60 }, { T: 6.9, v: 5.6, A: 44 }, { T: 8.4, v: 3.1, A: 80 }]);
/** 宽站窄站：两个很宽，两个并着，两个刚刚好 */
export const WIDTHS: Leg[] = [{ stance: 0.6 }, { stance: 0.6 }, { stance: 0.15 }, { stance: 0.15 }, { stance: 0.32 }, { stance: 0.32 }];
/** 八字一个比一个小，最后并着滑 */
export const SHRINK: Leg[] = [14, 13, 11, 8, 5, 2, 0, 0].map((wedge) => ({ wedge }));
