/**
 * 动作生成：把“弯型 + 技术参数”变成随相位变化的通道。
 *
 * 连续弯用正弦生成曲线：行进方向 ψ(p) = -A·cos(2πp)。
 *   p = 0    换弯（板头朝右坡），接着向左转
 *   p = 0.25 左弯弯中，板头正对滚落线
 *   p = 0.5  换弯（板头朝左坡），接着向右转
 *   p = 0.75 右弯弯中
 */
import { DEG, Key, TAU, clamp, fract, keys, lerp, mod, plateau, ramp } from './math';
import type { ArmChannels, Channels } from './pose';

export type Loop = 'cycle' | 'once';

export interface Motion {
  /** 一个循环的秒数 */
  T: number;
  loop: Loop;
  /** 坡度（度） */
  slope: number;
  /** 是否拿雪杖 */
  poles: boolean;
  at(p: number): Channels;
  /** 每个循环的净位移 [x, z] */
  drift: [number, number];
}

export type ArmSpec =
  | 'ready'
  | 'none'
  | 'cradle'
  | 'frame'
  | 'plane'
  | 'planeIn'
  | 'tucked'
  | 'drag'
  | 'touch'
  | 'hips'
  | 'dropped'
  | 'wide';

const N = 480;
const G = 9.81;

/** 对行进方向和速度积分，得到一个循环的路径表 */
function integrate(T: number, dir: (p: number) => number, speed: (p: number) => number) {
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
  const sample = (t: Float64Array, p: number) => {
    const f = clamp(p, 0, 1) * N;
    const i = Math.min(N - 1, Math.floor(f));
    return lerp(t[i], t[i + 1], f - i);
  };
  return {
    x: (p: number) => sample(xs, p),
    z: (p: number) => sample(zs, p),
    drift: [xs[N] - xs[0], zs[N] - zs[0]] as [number, number],
  };
}

const smax = (a: number, b: number) => 0.5 * (a + b + Math.sqrt((a - b) * (a - b) + 0.003));

/** 犁式时，为了让板头靠拢、板尾分开，靴子需要的横向间距 */
const wedgeStance = (halfAngle: number, stance: number) =>
  halfAngle <= 0.001 ? stance : smax(stance, 0.1 + 2 * 0.9 * Math.sin(halfAngle));

/* ---------------------------------------------------------------- 手臂 */

const READY: ArmChannels = { hand: [0.33, -0.33, 0.35], toBoot: 0, pole: { mode: 'free', dir: [0.14, -0.8, -0.52] } };

interface ArmState {
  /** 转弯信号：+1 左弯弯中，-1 右弯弯中 */
  turn: number;
  /** 点杖进度，-1..1 之外为不点；0 = 触雪 */
  plant: number | null;
}

function arm(spec: ArmSpec, side: 'L' | 'R', st: ArmState): ArmChannels {
  // out：这只手此刻是不是在弯外侧（0..1）
  const out = clamp(side === 'R' ? st.turn : -st.turn, 0, 1);
  const inn = clamp(side === 'R' ? -st.turn : st.turn, 0, 1);
  switch (spec) {
    case 'cradle':
      return { hand: [0.25, -0.09, 0.45], toBoot: 0, pole: { mode: 'bar', row: side === 'L' ? 0.5 : -0.5 } };
    case 'frame':
      return { hand: [0.3, 0.09, 0.46], toBoot: 0, pole: { mode: 'free', dir: [0.03, 1, -0.24] } };
    case 'plane':
      return {
        hand: [0.68 - 0.06 * out, -0.04 - 0.27 * out + 0.14 * inn, 0.14],
        toBoot: 0,
        pole: READY.pole,
      };
    case 'planeIn':
      // 错误示范：翅膀往弯里倾
      return { hand: [0.66, -0.06 - 0.3 * inn + 0.16 * out, 0.1], toBoot: 0, pole: READY.pole };
    case 'tucked':
      // 错误示范：端着杖却把手缩回胸口
      return { hand: [0.25, -0.27, 0.2], toBoot: 0, pole: { mode: 'bar', row: side === 'L' ? 0.5 : -0.5 } };
    case 'drag':
      return { hand: [0.4, -0.4, 0.2], toBoot: 0, pole: { mode: 'drag', side: 0.5, back: 0.4 } };
    case 'touch':
      return {
        hand: [0.4 + 0.14 * inn, -0.25 + 0.3 * inn, 0.28],
        toBoot: ramp(out, 0.25, 0.95),
        pole: READY.pole,
      };
    case 'hips':
      return { hand: [0.24, -0.4, 0.04], toBoot: 0, pole: READY.pole };
    case 'dropped':
      return { hand: [0.33, -0.48, -0.02], toBoot: 0, pole: { mode: 'free', dir: [0.12, -0.55, -0.82] } };
    case 'wide':
      return { hand: [0.52, -0.12, 0.05], toBoot: 0, pole: { mode: 'free', dir: [0.35, -0.6, -0.7] } };
    default: {
      if (st.plant === null) return READY;
      const d = st.plant;
      const swing = ramp(d, -1, -0.08) * (1 - ramp(d, 0.12, 1));
      const pole = lerp(-0.52, 0.34, ramp(d, -1, -0.05)) * (1 - ramp(d, 0.02, 0.5)) + -0.52 * ramp(d, 0.02, 0.5);
      return {
        hand: [0.33 - 0.02 * swing, -0.33 + 0.03 * swing, 0.35 + 0.1 * swing],
        toBoot: 0,
        pole: { mode: 'free', dir: [0.14 - 0.08 * swing, -0.86, pole] },
      };
    }
  }
}

/* -------------------------------------------------------------- 连续弯 */

/** 抬内脚。时刻按半个循环算：0 = 换弯，1 = 下一次换弯 */
export interface Inside {
  /** 靴子离雪多高（米） */
  lift: number;
  /** 板尾比板头多抬多少度 */
  tail?: number;
  /** 板头往外侧板上方交叉多少度；负数 = 板头往弯里撇开 */
  cross?: number;
  /** 抬起时外脚承重 */
  load?: number;
  /** 开始抬、完全放下的时刻 */
  from?: number;
  to?: number;
  /** 0..1：这个动作做到几成。首页换级别时用来渐变 */
  mix?: number;
}
const INSIDE = { tail: 0, cross: 0, load: 1, from: 0.02, to: 0.94, mix: 1 };

/** 两种抬脚之间的过渡；没有抬脚的那一边当作抬了 0 */
export function mixInside(a: Inside | undefined, b: Inside | undefined, t: number): Inside | undefined {
  if (!a && !b) return undefined;
  const none = (x: Inside): Inside => ({ ...x, lift: 0, tail: 0, cross: 0, mix: 0 });
  const p = { ...INSIDE, ...(a ?? none(b!)) };
  const q = { ...INSIDE, ...(b ?? none(a!)) };
  const o = { ...q };
  (Object.keys(q) as (keyof typeof q)[]).forEach((k) => (o[k] = lerp(p[k], q[k], t)));
  return o;
}

export interface TurnSpec {
  T: number;
  v: number;
  /** 换弯时板头偏离滚落线的角度 */
  A: number;
  slope: number;
  /** 搓雪角：板子比行进方向多转进弯里多少度。0 = 纯刻滑 */
  skid: number;
  skidLag: number;
  /** 膝踝比腿再往弯里多压的角度 */
  knee: number;
  /** 立刃提前量（占整个循环的比例） */
  lead: number;
  /** <1 立刃更快到位、保持更久；>1 更柔 */
  sharp: number;
  /** 反弓：0 = 整个人一起倒，1 = 上身保持直立 */
  ang: number;
  /** 上身再往弯外侧压多少度 */
  tilt: number;
  /** 上下分离：0 = 上身跟着板转，1 = 始终正对山下 */
  sep: number;
  /** 上身抢着往弯里转多少度（错误动作用） */
  twist: number;
  /** 弯中外脚承重比例 */
  out: number;
  flexA: number;
  flexT: number;
  flexLag: number;
  /** 犁式半开角（度），可随半弯进度 q 变化 */
  wedge: number | ((q: number) => number);
  /** 犁式内刃立刃角 */
  wedgeEdge: number;
  stance: number;
  tipLead: number;
  fore: number;
  pitch: number;
  arms: ArmSpec;
  plant: boolean;
  poles: boolean;
  /** 弯中抬起内侧板 */
  inside?: Inside;
  /** 白关弯：新外脚先抬着，过一段再放下承重 */
  late?: boolean;
  /** 边转边踏步，每个循环踏多少步 */
  steps?: number;
  /** 换弯处放慢，留出平板滑行的时间 0..0.9 */
  hold: number;
  /** 内侧板少立多少度（A 字腿，错误动作用） */
  aFrame: number;
}

export const TURN: TurnSpec = {
  T: 7,
  v: 4.6,
  A: 60,
  slope: 12,
  skid: 14,
  skidLag: 0.03,
  knee: 3,
  lead: 0.01,
  sharp: 1,
  ang: 0.75,
  tilt: 0,
  sep: 0.5,
  twist: 0,
  out: 0.85,
  flexA: 0.46,
  flexT: 0.2,
  flexLag: 0.05,
  wedge: 0,
  wedgeEdge: 11,
  stance: 0.3,
  tipLead: 0.09,
  fore: 0,
  pitch: 0,
  arms: 'ready',
  plant: true,
  poles: true,
  hold: 0,
  aFrame: 0,
};

/** 换弯处放慢的时间映射及其导数 */
const warpOf = (hold: number, p: number) => p - (hold / (2 * TAU)) * Math.sin(2 * TAU * p);
const rateOf = (hold: number, p: number) => 1 - hold * Math.cos(2 * TAU * p);

/** 雪面支撑力的水平分量 / 法向分量。换弯留平板时，板子给不出侧向力，倾斜随之归零 */
function support(s: TurnSpec, p: number): { gx: number; gz: number; dir: number } {
  const W = warpOf(s.hold, p);
  const dir = -s.A * DEG * Math.cos(TAU * W);
  const rate = (s.A * DEG * Math.sin(TAU * W) * TAU * rateOf(s.hold, p)) / s.T;
  const n = G * Math.cos(s.slope * DEG);
  const d = 0.25 - Math.abs(mod(p, 0.5) - 0.25);
  const flat = 1 - s.hold * Math.exp(-((d / 0.05) ** 2));
  const side = s.v * rate;
  return {
    dir,
    gx: ((side * Math.cos(dir)) / n) * flat,
    gz: ((-side * Math.sin(dir) - G * Math.sin(s.slope * DEG)) / n) * flat,
  };
}

/** 平衡所需的整体倾斜角（弧度，向左为正） */
function tiltAt(s: TurnSpec, p: number): number {
  const f = support(s, p);
  return Math.atan(f.gx * Math.cos(f.dir) - f.gz * Math.sin(f.dir));
}

/** 把一个完整循环的相位与参数，变成姿态通道（不含路径位置） */
export function turnChannels(s: TurnSpec, p: number): Channels {
  const W = warpOf(s.hold, p);
  const s0 = Math.sin(TAU * W);
  const sig = Math.sign(s0) * Math.pow(Math.abs(s0), s.sharp);
  const { gx, gz, dir } = support(s, p);
  const skid = s.skid * DEG * Math.sin(TAU * (W - s.skidLag));
  const q = fract(W * 2);
  const w = (typeof s.wedge === 'number' ? s.wedge : s.wedge(q)) * DEG;
  const yaw = dir + skid;

  // 倾斜由力学决定；立刃可以比倾斜早一点到位
  const lean = tiltAt(s, p);
  const top = Math.atan((s.v * s.A * DEG * TAU * (1 + s.hold)) / (s.T * G * Math.cos(s.slope * DEG)));
  const tip = tiltAt(s, p + s.lead);
  const rel = clamp(tip / top, -1, 1);
  const E = tip + s.knee * DEG * rel;
  const we = s.wedgeEdge * DEG * clamp(w / (15 * DEG), 0, 1.5);
  let yawL = yaw - w;
  let yawR = yaw + w;
  const slack = s.aFrame * DEG * Math.abs(rel);
  let edgeL = E - we - (rel > 0 ? slack : 0);
  let edgeR = E + we + (rel < 0 ? slack : 0);

  const loadShape = Math.tanh(sig * 1.9) / Math.tanh(1.9);
  let loadR = 0.5 + (s.out - 0.5) * loadShape;
  let bias = -1;
  let liftL = 0;
  let liftR = 0;
  let pitchL = 0;
  let pitchR = 0;

  const P = mod(W, 1);
  if (s.inside) {
    const { lift, tail, cross, load, from, to, mix } = { ...INSIDE, ...s.inside };
    // 左弯抬左脚，右弯抬右脚
    const up = (start: number) => plateau((mod(P - start + 0.25, 1) - 0.25) * 2, from, from + 0.16, to - 0.14, to);
    const upL = up(0);
    const upR = up(0.5);
    liftL = lift * upL;
    liftR = lift * upR;
    pitchL = tail * DEG * upL;
    pitchR = tail * DEG * upR;
    yawL -= cross * DEG * upL;
    yawR += cross * DEG * upR;
    if (cross) {
      // 抬起的板端平，不跟着立刃
      edgeL = lerp(edgeL, edgeL * 0.2, upL);
      edgeR = lerp(edgeR, edgeR * 0.2, upR);
    }
    loadR = lerp(loadR, load, upL * mix);
    loadR = lerp(loadR, 1 - load, upR * mix);
  }
  if (s.late) {
    // 白关弯：先在旧外脚上滚过去，过了滚落线前再把新外脚放下来承重
    const pr = mod(P + 0.2, 1); // 左弯起点在 0.2
    const pl = mod(P + 0.7, 1);
    const upR = plateau(pr, 0.12, 0.17, 0.36, 0.43);
    const upL = plateau(pl, 0.12, 0.17, 0.36, 0.43);
    liftR = 0.13 * upR;
    liftL = 0.13 * upL;
    loadR = keys([[0.0, 0.04], [0.17, 0.04], [0.29, 0.86], [0.5, 0.96], [0.67, 0.96], [0.79, 0.14]], 1)(P);
  }
  if (s.steps) {
    const k = fract(P * s.steps);
    const upL = Math.max(0, Math.sin(TAU * k));
    const upR = Math.max(0, -Math.sin(TAU * k));
    liftL = 0.13 * upL;
    liftR = 0.13 * upR;
    bias = 0.5 + 0.18 * loadShape + 0.1 * Math.sin(TAU * k);
    loadR = 0.5 + 0.48 * Math.sin(TAU * k);
    const open = 7 * DEG * Math.sign(sig);
    yawL += open * upL;
    yawR += open * upR;
  }

  const flex = s.flexA + (s.flexT - s.flexA) * (0.5 + 0.5 * Math.cos(2 * TAU * (W - s.flexLag)));
  const torsoYaw = yaw * (1 - s.sep) + s.twist * DEG * sig;
  const torsoLean = lean * (1 - s.ang) - s.tilt * DEG * rel;

  // 眼睛先到：头总是比板子早一点转向要去的地方
  const ahead = -s.A * DEG * Math.cos(TAU * warpOf(s.hold, p + 0.07));

  // 点杖：左弯快结束时点右杖（p=0.5），右弯快结束时点左杖（p=0）
  const span = 0.13;
  const near = (c: number) => {
    const d = mod(P - c + 0.5, 1) - 0.5;
    return Math.abs(d) < span ? d / span : null;
  };
  const plantR = s.plant ? near(0.5) : null;
  const plantL = s.plant ? near(0) : null;

  return {
    x: 0,
    z: 0,
    dir,
    speed: s.v,
    yawL,
    yawR,
    edgeL,
    edgeR,
    stance: wedgeStance(w, s.stance),
    leadL: s.tipLead * 0.5 * sig * (1 - clamp(w / (12 * DEG), 0, 1)),
    leadR: -s.tipLead * 0.5 * sig * (1 - clamp(w / (12 * DEG), 0, 1)),
    liftL,
    liftR,
    pitchL,
    pitchR,
    loadR,
    flex,
    lean,
    torsoLean,
    torsoYaw,
    headYaw: torsoYaw * 0.5 + ahead * 0.32,
    fore: s.fore,
    pitch: s.pitch,
    gx,
    gz,
    bias: bias < 0 ? loadR : bias,
    follow: 1,
    armL: arm(s.arms, 'L', { turn: sig, plant: plantL }),
    armR: arm(s.arms, 'R', { turn: sig, plant: plantR }),
  };
}

export function turns(spec: Partial<TurnSpec>): Motion {
  const s: TurnSpec = { ...TURN, ...spec };
  const path = integrate(
    s.T,
    (p) => -s.A * DEG * Math.cos(TAU * warpOf(s.hold, p)),
    () => s.v,
  );
  return {
    T: s.T,
    loop: 'cycle',
    slope: s.slope,
    poles: s.poles,
    drift: path.drift,
    at(p) {
      const c = turnChannels(s, p);
      c.x = path.x(p);
      c.z = path.z(p);
      return c;
    },
  };
}

/* ------------------------------------------------------ 单段动作（关键帧） */

type Track = number | readonly Key[];

export interface ClipSpec {
  T: number;
  loop: Loop;
  slope: number;
  poles?: boolean;
  arms?: ArmSpec;
  /** 行进方向（度）与速度（m/s） */
  dir: Track;
  speed: Track;
  /** 板头朝向（度）；不填则等于行进方向 */
  yaw?: Track;
  /** 犁式半开角（度） */
  wedge?: Track;
  wedgeEdge?: Track;
  /** 双板共同的立刃角（度，正 = 向左倾） */
  edge?: Track;
  torsoLean?: Track;
  /** 上身朝向（度，绝对值，0 = 山下） */
  torso?: Track;
  head?: Track;
  loadR?: Track;
  flex?: Track;
  fore?: Track;
  pitch?: Track;
  stance?: Track;
  tipLead?: Track;
  liftL?: Track;
  liftR?: Track;
  tailL?: Track;
  tailR?: Track;
  /** 抬起的板头往另一块板上方交叉多少度 */
  crossL?: Track;
  crossR?: Track;
  /** 身体跟着哪只脚走，0..1；不填就等于右脚承重。快速换脚时填 0.5，人不跟着晃 */
  bias?: Track;
  /** 每个循环的点杖时刻（秒占比），右手 / 左手 */
  plantR?: number;
  plantL?: number;
  /** 手臂用的转弯信号 */
  turn?: Track;
  /** 双杖撑滑：0 = 手在前插杖，1 = 推到身后 */
  push?: Track;
}

/** 单段动作的支撑力方向：对速度求导，再按约 0.15 秒平滑，避免身体突然一抖 */
function clipForce(c: ClipSpec, dir: (p: number) => number, speed: (p: number) => number) {
  const n = G * Math.cos(c.slope * DEG);
  const down = G * Math.sin(c.slope * DEG);
  const wrap = c.loop === 'cycle';
  const at = (i: number) => (wrap ? mod(i, N) : clamp(i, 0, N)) / N;
  const vx = (i: number) => Math.sin(dir(at(i)) * DEG) * speed(at(i));
  const vz = (i: number) => Math.cos(dir(at(i)) * DEG) * speed(at(i));
  const dt = c.T / N;
  const rx = new Float64Array(N + 1);
  const rz = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const a = wrap ? i - 2 : Math.max(0, i - 2);
    const b = wrap ? i + 2 : Math.min(N, i + 2);
    rx[i] = (vx(b) - vx(a)) / ((b - a) * dt) / n;
    rz[i] = ((vz(b) - vz(a)) / ((b - a) * dt) - down) / n;
  }
  const span = Math.max(1, Math.round(0.3 / dt));
  const blur = (r: Float64Array) => {
    const o = new Float64Array(N + 1);
    for (let i = 0; i <= N; i++) {
      let m = 0;
      let v = 0;
      for (let j = -span; j <= span; j++) {
        const k = Math.exp(-((j / (span * 0.5)) ** 2));
        const ix = wrap ? mod(i + j, N) : clamp(i + j, 0, N);
        v += r[ix] * k;
        m += k;
      }
      o[i] = v / m;
    }
    return (p: number) => {
      const f = clamp(p, 0, 1) * N;
      const i = Math.min(N - 1, Math.floor(f));
      return lerp(o[i], o[i + 1], f - i);
    };
  };
  return { gx: blur(rx), gz: blur(rz) };
}

export function clip(c: ClipSpec): Motion {
  const per = c.loop === 'cycle' ? 1 : undefined;
  const track = (t: Track | undefined, fallback: number): ((p: number) => number) => {
    if (t === undefined) return () => fallback;
    if (typeof t === 'number') return () => t;
    return keys(t, per);
  };
  const dir = track(c.dir, 0);
  const speed = track(c.speed, 3);
  const yaw = c.yaw === undefined ? dir : track(c.yaw, 0);
  const wedge = track(c.wedge, 0);
  const wedgeEdge = track(c.wedgeEdge, 11);
  const edge = track(c.edge, 0);
  const torsoLean = track(c.torsoLean, 0);
  const torso = c.torso === undefined ? (p: number) => yaw(p) * 0.5 : track(c.torso, 0);
  const head = c.head === undefined ? (p: number) => torso(p) * 0.7 : track(c.head, 0);
  const loadR = track(c.loadR, 0.5);
  const flex = track(c.flex, 0.3);
  const fore = track(c.fore, 0);
  const pitch = track(c.pitch, 0);
  const stance = track(c.stance, 0.3);
  const tipLead = track(c.tipLead, 0);
  const liftL = track(c.liftL, 0);
  const liftR = track(c.liftR, 0);
  const tailL = track(c.tailL, 0);
  const tailR = track(c.tailR, 0);
  const crossL = track(c.crossL, 0);
  const crossR = track(c.crossR, 0);
  const bias = c.bias === undefined ? loadR : track(c.bias, 0.5);
  const turn = track(c.turn, 0);
  const push = c.push === undefined ? null : track(c.push, 0);
  const arms = c.arms ?? 'ready';

  const path = integrate(c.T, (p) => dir(p) * DEG, speed);
  const force = clipForce(c, dir, speed);
  const near = (at: number | undefined, p: number) => {
    if (at === undefined) return null;
    const span = 0.55 / c.T;
    const d = per ? mod(p - at + 0.5, 1) - 0.5 : p - at;
    return Math.abs(d) < span ? d / span : null;
  };

  return {
    T: c.T,
    loop: c.loop,
    slope: c.slope,
    poles: c.poles ?? true,
    drift: path.drift,
    at(p) {
      const w = wedge(p) * DEG;
      const we = wedgeEdge(p) * DEG * clamp(w / (15 * DEG), 0, 1.6);
      const y = yaw(p) * DEG;
      const e = edge(p) * DEG;
      const tl = tipLead(p);
      const sig = turn(p);
      let armL = arm(arms, 'L', { turn: sig, plant: near(c.plantL, p) });
      let armR = arm(arms, 'R', { turn: sig, plant: near(c.plantR, p) });
      if (push) {
        const k = push(p);
        const a: ArmChannels = {
          hand: [0.3, lerp(-0.12, -0.5, k), lerp(0.47, -0.16, k)],
          toBoot: 0,
          pole: { mode: 'free', dir: [0.05, lerp(-0.95, -0.62, k), lerp(-0.12, -0.8, k)] },
        };
        armL = a;
        armR = a;
      }
      return {
        x: path.x(p),
        z: path.z(p),
        dir: dir(p) * DEG,
        speed: speed(p),
        yawL: y - w - crossL(p) * DEG,
        yawR: y + w + crossR(p) * DEG,
        edgeL: e - we,
        edgeR: e + we,
        stance: wedgeStance(w, stance(p)),
        leadL: tl / 2,
        leadR: -tl / 2,
        liftL: liftL(p),
        liftR: liftR(p),
        pitchL: tailL(p) * DEG,
        pitchR: tailR(p) * DEG,
        loadR: loadR(p),
        flex: flex(p),
        lean: Math.atan(force.gx(p) * Math.cos(y) - force.gz(p) * Math.sin(y)),
        torsoLean: torsoLean(p) * DEG,
        torsoYaw: torso(p) * DEG,
        headYaw: head(p) * DEG,
        fore: fore(p),
        pitch: pitch(p),
        gx: force.gx(p),
        gz: force.gz(p),
        bias: bias(p),
        follow: 0,
        armL,
        armR,
      };
    },
  };
}

/* -------------------------------------------------------------- 时间轴 */

/** 时间 u（以循环为单位）→ 相位与世界位置 */
export function sampleMotion(m: Motion, u: number): Channels {
  if (m.loop === 'once') return m.at(clamp(u - Math.floor(u), 0, 1));
  const k = Math.floor(u);
  const c = m.at(u - k);
  c.x += m.drift[0] * k;
  c.z += m.drift[1] * k;
  return c;
}
