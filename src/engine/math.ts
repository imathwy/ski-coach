/** 小而够用的向量与周期函数工具。引擎的姿态计算不依赖 three.js，方便单测。 */
export type V3 = [number, number, number];

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
/** 在 [a,b] 之间从 0 平滑升到 1 */
export const ramp = (x: number, a: number, b: number) => smooth((x - a) / (b - a));
/** 在 [a,b] 升起、[c,d] 落下的平台 */
export const plateau = (x: number, a: number, b: number, c: number, d: number) =>
  ramp(x, a, b) * (1 - ramp(x, c, d));
export const fract = (x: number) => x - Math.floor(x);
export const mod = (x: number, m: number) => ((x % m) + m) % m;

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
/** a + b*s */
export const mad = (a: V3, b: V3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const dist = (a: V3, b: V3) => len(sub(a, b));

export const UP: V3 = [0, 1, 0];
/** 朝向角 ψ：0 = 滚落线正下方（+Z），正值 = 滑手的左侧（+X） */
export const headingFwd = (psi: number): V3 => [Math.sin(psi), 0, Math.cos(psi)];
export const headingLeft = (psi: number): V3 => [Math.cos(psi), 0, -Math.sin(psi)];

/** 右手正交基：lat = 左，up = 上，fwd = 前 */
export interface Frame {
  lat: V3;
  up: V3;
  fwd: V3;
}
export const frameFrom = (up: V3, fwdHint: V3): Frame => {
  const u = norm(up);
  const lat = norm(cross(u, fwdHint));
  return { lat, up: u, fwd: cross(lat, u) };
};
export const toWorld = (o: V3, f: Frame, l: number, u: number, w: number): V3 => [
  o[0] + f.lat[0] * l + f.up[0] * u + f.fwd[0] * w,
  o[1] + f.lat[1] * l + f.up[1] * u + f.fwd[1] * w,
  o[2] + f.lat[2] * l + f.up[2] * u + f.fwd[2] * w,
];

export type Key = readonly [at: number, value: number];

/**
 * 关键帧插值（单调三次 Hermite，不会过冲）。
 * period 给定时首尾循环；否则两端保持。
 */
export function keys(points: readonly Key[], period?: number): (x: number) => number {
  const n = points.length;
  if (n === 1) return () => points[0][1];
  const xs: number[] = [];
  const ys: number[] = [];
  if (period !== undefined) {
    xs.push(points[n - 1][0] - period);
    ys.push(points[n - 1][1]);
  }
  for (const [x, y] of points) {
    xs.push(x);
    ys.push(y);
  }
  if (period !== undefined) {
    xs.push(points[0][0] + period, points[1][0] + period);
    ys.push(points[0][1], points[1][1]);
  }
  const m = xs.length;
  const d: number[] = [];
  for (let i = 0; i < m - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1e-9));
  const t: number[] = new Array(m).fill(0);
  for (let i = 1; i < m - 1; i++) {
    if (d[i - 1] * d[i] <= 0) t[i] = 0;
    else {
      const h0 = xs[i] - xs[i - 1];
      const h1 = xs[i + 1] - xs[i];
      const w1 = 2 * h1 + h0;
      const w2 = h1 + 2 * h0;
      t[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  if (period !== undefined) {
    // 循环：让补出来的两端与内部对应点切线一致
    t[0] = t[m - 3];
    t[m - 1] = t[2];
  }
  return (x0: number) => {
    let x = x0;
    if (period !== undefined) x = points[0][0] + mod(x0 - points[0][0], period);
    if (x <= xs[0]) return ys[0];
    if (x >= xs[m - 1]) return ys[m - 1];
    let i = 0;
    while (i < m - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const s = (x - xs[i]) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * ys[i] +
      (s3 - 2 * s2 + s) * h * t[i] +
      (-2 * s3 + 3 * s2) * ys[i + 1] +
      (s3 - s2) * h * t[i + 1]
    );
  };
}
