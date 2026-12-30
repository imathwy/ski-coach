/** 走过的路和离地的跳：连续弯、单段动作都用 */
import { SKI } from './body';
import { clamp, keys, lerp, mod, smooth } from './math';
import type { Channels } from './pose';

/** 一个循环切成多少份来积分 */
export const N = 480;
export const G = 9.81;

/** 查一个循环的表，中间的值取直线 */
export const sample = (t: Float64Array, p: number) => {
  const f = clamp(p, 0, 1) * N;
  const i = Math.min(N - 1, Math.floor(f));
  return lerp(t[i], t[i + 1], f - i);
};

/** 对行进方向和速度积分，得到一个循环的路径表 */
export function integrate(T: number, dir: (p: number) => number, speed: (p: number) => number) {
  const xs = new Float64Array(N + 1);
  const zs = new Float64Array(N + 1);
  const dt = T / N;
  for (let i = 0; i < N; i++) {
    const p = (i + 0.5) / N;
    const d = dir(p);
    const v = speed(p);
    xs[i + 1] = xs[i] + Math.sin(d) * v * dt;
    zs[i + 1] = zs[i] + Math.cos(d) * v * dt;
  }
  // 路径左右居中
  let lo = Infinity;
  let hi = -Infinity;
  for (const x of xs) {
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  const cx = (lo + hi) / 2;
  for (let i = 0; i <= N; i++) xs[i] -= cx;
  return {
    x: (p: number) => sample(xs, p),
    z: (p: number) => sample(zs, p),
    drift: [xs[N] - xs[0], zs[N] - zs[0]] as [number, number],
  };
}

const smax = (a: number, b: number) => 0.5 * (a + b + Math.sqrt((a - b) * (a - b) + 0.003));

/** 八字时两个板尖隔多远（米）。板头本身有宽度，这样中间正好空出一个拳头 */
const TIP_GAP = 0.17;
/** 犁式时，为了让板头靠拢、板尾分开，靴子需要的横向间距。从并着到推开，一点点过渡 */
export const wedgeStance = (halfAngle: number, stance: number) =>
  halfAngle <= 0 ? stance : lerp(stance, smax(stance, TIP_GAP + 2 * SKI.front * Math.sin(halfAngle)), smooth(halfAngle / 0.05));

/* ---------------------------------------------------------------- 跳跃 */

/** 一次小跳：[起跳的时刻, 离雪多高（米）] */
export type Hop = readonly [at: number, height: number];

/** 跳这么高，要在空中待多少秒 */
export const flight = (h: number) => 2 * Math.sqrt((2 * h) / G);

/** 起跳前一蹲，起跳时伸直，空中收一点腿，落地再用腿接住。单位：秒 → 屈膝增减 */
const spring = (h: number) => {
  const air = flight(h);
  const deep = clamp(h / 0.14, 0.5, 1.3);
  return keys([[-0.5, 0], [-0.2, 0.2 * deep], [0, -0.18 * deep], [air * 0.55, 0.02], [air, -0.06], [air + 0.13, 0.2 * deep], [air + 0.42, 0]]);
};

/** 某一刻离雪多高、腿要多弯。空中按抛物线走 */
export function hopping(hops: readonly Hop[] | undefined, T: number, wrap: boolean) {
  if (!hops?.length) return null;
  const list = hops.map(([at, h]) => ({ at, h, air: flight(h), legs: spring(h) }));
  return (p: number) => {
    let air = 0;
    let flex = 0;
    for (const o of list) {
      // 离起跳几秒；循环动作往前往后都算
      const t = (wrap ? mod(p - o.at + 0.35, 1) - 0.35 : p - o.at) * T;
      const k = t / o.air;
      if (k > 0 && k < 1) air = Math.max(air, 4 * o.h * k * (1 - k));
      if (t > -0.5 && t < o.air + 0.42) flex += o.legs(t);
    }
    return { air, flex };
  };
}

/** 把跳跃加到一帧姿态上 */
export function leap(c: Channels, hop: ReturnType<typeof hopping>, p: number): Channels {
  if (!hop) return c;
  const { air, flex } = hop(p);
  c.air = air;
  c.flex = clamp(c.flex + flex, 0, 1);
  return c;
}
