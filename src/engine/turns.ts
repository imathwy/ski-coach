/**
 * 连续弯：把“弯型 + 技术参数”变成随相位变化的通道。
 *
 * 路线用正弦生成曲线：行进方向 ψ(p) = -A·cos(2πp)。
 *   p = 0    换弯（板头朝右坡），接着向左转
 *   p = 0.25 左弯弯中，板头正对滚落线
 *   p = 0.5  换弯（板头朝左坡），接着向右转
 *   p = 0.75 右弯弯中
 */
import { ArmSpec, Tap, TouchKind, arm, tapping, touchOf, touchSpot } from './arms';
import { DEG, TAU, clamp, fract, keys, lerp, mod, plateau, ramp } from './math';
import type { Motion } from './motion';
import { G, Hop, flight, hopping, integrate, leap, wedgeStance } from './path';
import { Channels, Side, solvePose } from './pose';

/** 抬内脚。时刻按半个循环算：0 = 换弯，1 = 下一次换弯 */
export interface Inside {
  /** 靴子离雪多高（米） */
  lift: number;
  /** 抬着的时候，脚踝再往小脚趾那一侧倾多少度 */
  tip?: number;
  /** 0..1：弯转起来，外侧跟上了，多倾的那几度还留几成 */
  keep?: number;
  /** 不是一直抬着，而是一下一下点雪，半个循环点几下 */
  taps?: number;
  /** 0..1：点下去的时候，重量跟着踩过去几成（错误动作用） */
  stomp?: number;
  /** 1 = 反过来抬外脚，只用内脚滑 */
  outer?: number;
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
const INSIDE = { tail: 0, tip: 0, keep: 1, taps: 0, stomp: 0, outer: 0, cross: 0, load: 1, from: 0.02, to: 0.94, mix: 1 };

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
  /** 快慢随弯变多少：板头朝山下时快这么多，横过来时慢这么多（0.2 = 两成） */
  surge: number;
  /** 最快的那一刻，比板头正对山下晚多少（占整个循环）。刹不住的，要到弯尾才最快 */
  surgeLag: number;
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
  /** 腿弯多少：弯中 flexA，换弯 flexT。换弯弯得多得多，就是屈腿换弯：会一直弯到头不比弯中高 */
  flexA: number;
  flexT: number;
  /** 腿弯到换弯的样子，比身体越过板子晚多少（占整个循环） */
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
  /** 边转边踏步：每个循环两只脚各踏多少步 */
  steps?: number;
  /** 步子多大，1 = 小步。不写就按快慢定：踏得越慢，步子越大 */
  stride?: number;
  /** 踏步抬脚时，板尾抬高多少度。负的就是板头翘着、板尾拖着 */
  stepTail?: number;
  /** 换弯处放慢，留出平板滑行的时间 0..0.9。大于 0 时，换弯那一小段板子是全平的 */
  hold: number;
  /** 内侧板少立多少度（A 字腿，错误动作用） */
  aFrame: number;
  /** 弯中两脚再分开多少（米） */
  spread: number;
  /** 只穿一只板：写的是没穿板的那只脚 */
  bare?: Side;
  /** 边滑边前后搓脚，每个循环搓几个来回 */
  shuffle?: number;
  /** 搓脚的时候，每只脚往前、往后各多少米 */
  scuff: number;
  /** 边转边跳：每个循环跳 n 下，每下离雪 h 米。at 是第一下跳到最高的时刻，不写就是身体越过板子的那一刻 */
  hop?: { n: number; h: number; at?: number };
}
/** 算好了换弯时刻的弯型 */
export interface Timed extends TurnSpec {
  /** 身体真正越过板子，比名义上的换弯点（p = 0）晚多少。横着滑的时候，人本来就靠在山上那一侧，要等弯转起来才过得去 */
  cross: number;
  /** 换弯那一刻，上身再往前折多少（弧度） */
  fold: number;
}

export const TURN: TurnSpec = {
  T: 7,
  v: 4.6,
  surge: 0,
  surgeLag: 0.03,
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
  flexLag: 0.01,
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
  spread: 0,
  scuff: 0.13,
};

/** 换弯处放慢的时间映射及其导数 */
const warpOf = (hold: number, p: number) => p - (hold / (2 * TAU)) * Math.sin(2 * TAU * p);
const rateOf = (hold: number, p: number) => 1 - hold * Math.cos(2 * TAU * p);

/** 此刻多快。过了滚落线一点点最快，刚换完弯最慢 */
const pace = (s: TurnSpec, p: number) => s.v * (1 - s.surge * Math.cos(2 * TAU * (p - s.surgeLag)));

/** 板子立得住几成：1 = 平时，0 = 全平。留平板的弯，从名义换弯点到身体越过板子，这一段正好是平的 */
function grip(s: TurnSpec, cross: number, p: number): number {
  if (s.hold <= 0) return 1;
  const d = mod(p - 0.4 * cross + 0.25, 0.5) - 0.25;
  return 1 - Math.exp(-((d / (0.14 * s.hold)) ** 4));
}

/** 雪面支撑力的水平分量 / 法向分量。换弯留平板时，板子给不出侧向力，倾斜随之归零 */
function support(s: TurnSpec, p: number, flat: number): { gx: number; gz: number; dir: number } {
  const W = warpOf(s.hold, p);
  const dir = -s.A * DEG * Math.cos(TAU * W);
  const rate = (s.A * DEG * Math.sin(TAU * W) * TAU * rateOf(s.hold, p)) / s.T;
  const n = G * Math.cos(s.slope * DEG);
  const side = pace(s, p) * rate;
  const along = (s.v * s.surge * 2 * TAU * Math.sin(2 * TAU * (p - s.surgeLag))) / s.T;
  return {
    dir,
    gx: ((side * Math.cos(dir) + along * Math.sin(dir)) / n) * flat,
    gz: ((along * Math.cos(dir) - side * Math.sin(dir) - G * Math.sin(s.slope * DEG)) / n) * flat,
  };
}

/** 平衡所需的整体倾斜角（弧度，向左为正） */
function tiltAt(s: TurnSpec, p: number, flat = 1): number {
  const f = support(s, p, flat);
  return Math.atan(f.gx * Math.cos(f.dir) - f.gz * Math.sin(f.dir));
}

/** 身体越过板子的时刻：往左弯开始以后，倾斜从往右变成往左 */
function crossing(s: TurnSpec): number {
  let [a, b] = [-0.1, 0.24];
  if (tiltAt(s, a) >= 0 || tiltAt(s, b) <= 0) return 0.05;
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2;
    if (tiltAt(s, m) < 0) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/** 把换弯的时刻算好。屈腿换弯的弯，再把腿弯到换弯那一刻头不比弯中高：人不动，板子从身体下面过去 */
export function timed(spec: TurnSpec): Timed {
  const s: Timed = { ...spec, cross: crossing(spec), fold: 0 };
  if (s.flexT - s.flexA < 0.2) return s;
  const head = (p: number) => solvePose(turnChannels(s, p)).head[1];
  const mid = head(s.cross + 0.25);
  for (let i = 0; i < 3; i++) {
    const over = head(s.cross + s.flexLag) - mid;
    if (over > 0 && s.flexT >= 1) s.fold = Math.min(0.35, s.fold + over / 0.4);
    else s.flexT = clamp(s.flexT + over / 0.5, spec.flexT, 1);
  }
  return s;
}

/** 从 from 起再过 span 个循环，人往 x、往 z 各走了多远 */
function moved(s: TurnSpec, from: number, span: number): [number, number] {
  let [x, z] = [0, 0];
  for (let i = 0; i <= 4; i++) {
    const p = from + (span * i) / 4;
    const d = -s.A * DEG * Math.cos(TAU * warpOf(s.hold, p));
    const v = pace(s, p) * (i % 4 === 0 ? 1 : i % 2 ? 4 : 2);
    x += Math.sin(d) * v;
    z += Math.cos(d) * v;
  }
  const h = (span * s.T) / 12;
  return [x * h, z * h];
}

/** 第几个弯，它开始了几秒，离下一个弯还有几秒（负数） */
interface Beat {
  i: number;
  now: number;
  next: number;
}

/** 第几个弯：0 = 左弯，1 = 右弯 */
const nth = (p: number, beat?: Beat) => (beat ? beat.i % 2 : mod(p, 1) < 0.5 ? 0 : 1);
/** 外脚是哪只。左弯是右脚，右弯是左脚 */
function outerOf(s: TurnSpec, p: number, beat?: Beat): Side {
  // 只穿一只板，讲的就是穿着板的那只脚
  if (s.bare) return s.bare === 'L' ? 'R' : 'L';
  // 两个弯之间横着滑的那几秒，还是上一个弯的外脚在山下撑着
  if (beat) return (beat.i % 2 === 0) === beat.now >= 0 ? 'R' : 'L';
  // 提前换脚：下一个弯还没开始，旧外脚已经抬起来了，站着的就是新外脚
  const early = s.inside?.outer ? 0 : Math.max(0, -(s.inside?.from ?? 0)) / 2;
  return nth(p + early) ? 'L' : 'R';
}

/** 两根一起点时，伸到另一边去的那只手碰一下就抬起来，几秒 */
const FAR = 0.05;

/** 点杖：每个弯开始的那一下，弯里侧的杖尖碰到雪。提前把杖荡出去，碰到以后杖尖不动，人从旁边滑过去 */
function taps(s: Timed, p: number, beat?: Beat): Record<Side, Tap | null> {
  const out: Record<Side, Tap | null> = { L: null, R: null };
  if (!s.plant || !s.poles) return out;
  const half = nth(p, beat) / 2;
  const now = beat ? beat.now : (mod(p, 1) - half) * s.T;
  const next = beat ? beat.next : now - s.T / 2;
  for (const [start, t] of [[half, now], [half + 0.5, next]]) {
    const near: Side = start % 1 ? 'R' : 'L';
    const both = s.arms === 'double';
    const lead = clamp(0.13 * s.T, 0.5, 0.8);
    const [a, b] = [tapping(t, lead), both ? tapping(t, lead, FAR, 0.8) : null];
    if (!a && !b) continue;
    const then = turnChannels({ ...s, plant: false } as Timed, start);
    const at = (side: Side, kind: TouchKind): [number, number] => {
      const q = touchSpot(then, side, kind);
      const after = kind === 'far' ? Math.min(t, FAR) : t;
      const [x, z] = after > 0 ? moved(s, start, after / s.T) : [0, 0];
      return [q[0] - x, q[1] - z];
    };
    if (a) out[near] = { ...a, spot: at(near, touchOf(s.arms)) };
    const far = near === 'L' ? 'R' : 'L';
    if (b) out[far] = { ...b, spot: at(far, 'far'), far: true };
  }
  return out;
}

/** 把一个完整循环的相位与参数，变成姿态通道（不含路径位置）。beat 只有大小一路在变的弯才要写 */
export function turnChannels(s: Timed, p: number, beat?: Beat): Channels {
  const W = warpOf(s.hold, p);
  const s0 = Math.sin(TAU * W);
  /** 左右怎么交替：k 越小，换得越急。再急也有个过程，不会从一边直接跳到另一边 */
  const swap = (k: number) => s0 * ((s0 * s0 + 0.01) / 1.01) ** ((k - 1) / 2);
  const sig = swap(s.sharp);
  const flat = grip(s, s.cross, p);
  const { gx, gz, dir } = support(s, p, flat);
  const skid = s.skid * DEG * Math.sin(TAU * (W - s.skidLag));
  const q = fract(W * 2);
  const w = (typeof s.wedge === 'number' ? s.wedge : s.wedge(q)) * DEG;
  const yaw = dir + skid;

  // 倾斜由力学决定；立刃可以比倾斜早一点到位
  const lean = tiltAt(s, p, flat);
  const top = Math.atan((s.v * s.A * DEG * TAU * (1 + s.hold)) / (s.T * G * Math.cos(s.slope * DEG)));
  const tip = tiltAt(s, p + s.lead, grip(s, s.cross, p + s.lead));
  const rel = clamp(tip / top, -1, 1);
  const E = tip + s.knee * DEG * rel;
  const we = s.wedgeEdge * DEG * clamp(w / (15 * DEG), 0, 1.5);
  let yawL = yaw - w;
  let yawR = yaw + w;
  const slack = s.aFrame * DEG * Math.abs(rel);
  let edgeL = E - we - (rel > 0 ? slack : 0);
  let edgeR = E + we + (rel < 0 ? slack : 0);

  // 手可以换得很快，脚下不行：重量和两只脚的前后，要一点一点换过去
  const press = swap(Math.max(0.7, s.sharp));
  const loadShape = Math.tanh(press * 1.9) / Math.tanh(1.9);
  let loadR = 0.5 + (s.out - 0.5) * loadShape;
  let bias = -1;
  let liftL = 0;
  let liftR = 0;
  let pitchL = 0;
  let pitchR = 0;
  let idleL = 0;
  let idleR = 0;

  const P = mod(W, 1);
  if (s.inside) {
    const { lift, tail, tip, keep, taps, stomp, outer, cross, load, from, to, mix } = { ...INSIDE, ...s.inside };
    // 左弯抬左脚，右弯抬右脚
    const [startL, startR] = outer ? [0.5, 0] : [0, 0.5];
    const when = (start: number) => (mod(P - start + 0.25, 1) - 0.25) * 2;
    /** 点雪的时候，0 = 正碰着雪，1 = 抬到最高 */
    const off = (k: number) => (taps ? Math.sin(Math.PI * taps * clamp((k - from) / (to - from), 0, 1)) ** 2 : 1);
    const up = (start: number) => {
      const k = when(start);
      // 踩过去的那只脚，要在雪上停一会儿
      return plateau(k, from, from + 0.16, to - 0.14, to) * lerp(off(k), ramp(off(k), 0.35, 1), stomp);
    };
    const [upL, upR] = [up(startL), up(startR)];
    const ahead = (start: number) => tip * DEG * lerp(1, keep, ramp(when(start), 0.16, 0.5));
    edgeL += ahead(startL) * upL;
    edgeR -= ahead(startR) * upR;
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
    // 重量比抬脚早一步移走，脚放稳了再还回来；中间点雪的时候不还。soft：身体挪过去，比重量换得早，也换得慢
    const idle = (start: number, soft = 0) => {
      const k = when(start);
      return mix * plateau(k, from - 0.16 - soft, from + 0.02 + soft, to - 0.02 - soft, to + 0.14 + soft) * (1 - stomp * (1 - ramp(off(k), 0, 0.35 + 13 * soft)));
    };
    const shift = (offL: number, offR: number) => {
      const [onlyR, onlyL, both] = [offL * (1 - offR), offR * (1 - offL), (1 - offL) * (1 - offR)];
      return (both * loadR + onlyR * load + onlyL * (1 - load)) / Math.max(1e-6, 1 - offL * offR);
    };
    [idleL, idleR] = [idle(startL), idle(startR)];
    [loadR, bias] = [shift(idleL, idleR), shift(idle(startL, 0.05), idle(startR, 0.05))];
  }
  if (s.late) {
    // 白关弯：先在旧外脚上滚过去，过了滚落线前再把新外脚放下来承重
    const pr = mod(P + 0.2, 1); // 左弯起点在 0.2
    const pl = mod(P + 0.7, 1);
    const upR = plateau(pr, 0.12, 0.17, 0.36, 0.43);
    const upL = plateau(pl, 0.12, 0.17, 0.36, 0.43);
    liftR = 0.13 * upR;
    liftL = 0.13 * upL;
    idleR = plateau(pr, 0.02, 0.13, 0.42, 0.53);
    idleL = plateau(pl, 0.02, 0.13, 0.42, 0.53);
    loadR = keys([[0.0, 0.04], [0.21, 0.04], [0.31, 0.86], [0.43, 0.96], [0.71, 0.96], [0.81, 0.14], [0.92, 0.04]], 1)(P);
  }
  let wobble = 0;
  if (s.steps) {
    // 前半步抬左脚，后半步抬右脚。一只脚放稳了，重量过去，另一只脚才离雪
    const k = fract(P * s.steps);
    const rise = (from: number) => Math.sin(Math.PI * clamp((k - from - 0.06) / 0.38, 0, 1));
    const upL = rise(0);
    const upR = rise(0.5);
    // 踏得越慢，身体越要整个移到那只脚上方；步子也大的话，就一步一晃
    const slow = clamp(14 / s.steps, 0.6, 2.6);
    const big = s.stride ?? slow;
    liftL = liftR = 0.075 + 0.055 * big;
    liftL *= upL;
    liftR *= upR;
    wobble = 5 * DEG * Math.max(0, big - 1) * Math.sin(TAU * k);
    pitchL = (s.stepTail ?? 0) * DEG * upL;
    pitchR = (s.stepTail ?? 0) * DEG * upR;
    bias = 0.5 + 0.18 * loadShape + 0.1 * slow * Math.sin(TAU * k);
    loadR = plateau(mod(k + 0.25, 1) - 0.25, -0.07, 0.07, 0.43, 0.57);
    [idleL, idleR] = [loadR, 1 - loadR];
    const open = 7 * DEG * Math.sign(sig);
    yawL += open * upL;
    yawR += open * upR;
  }

  let lagL = 0;
  let lagR = 0;
  if (s.bare) {
    // 没穿板的脚收在另一只靴子旁边，刚刚离雪。在弯里侧，小腿跟着另一条腿一起倾，不然两个膝盖会撞上；到了弯外侧就自然垂着
    const hang = (mine: Side) => E * lerp(0.3, 0.85, ramp(mine === 'L' ? rel : -rel, -0.4, 0.4));
    if (s.bare === 'L') [liftL, pitchL, loadR, lagL, idleL, edgeL] = [0.07, 6 * DEG, 1, -0.05, 1, hang('L')];
    else [liftR, pitchR, loadR, lagR, idleR, edgeR] = [0.07, 6 * DEG, 0, -0.05, 1, hang('R')];
  }
  if (s.shuffle) lagL = s.scuff * Math.sin(TAU * s.shuffle * P);
  if (s.shuffle) lagR = -lagL;

  // 0 = 弯中，1 = 正在换弯
  const change = 0.5 + 0.5 * Math.cos(2 * TAU * (W - warpOf(s.hold, s.cross) - s.flexLag));
  const flex = lerp(s.flexA, s.flexT, change);
  const torsoYaw = yaw * (1 - s.sep) + s.twist * DEG * sig;
  const torsoLean = lean * (1 - s.ang) - s.tilt * DEG * rel - wobble;

  // 眼睛先到：头总是比板子早一点转向要去的地方
  const ahead = -s.A * DEG * Math.cos(TAU * warpOf(s.hold, p + 0.07));

  const tap = taps(s, p, beat);
  const parallel = 1 - clamp(w / (12 * DEG), 0, 1);

  return {
    x: 0,
    z: 0,
    dir,
    dirL: dir,
    dirR: dir,
    speed: pace(s, p),
    air: 0,
    bare: s.bare,
    outer: outerOf(s, p, beat),
    printL: -1,
    printR: -1,
    yawL,
    yawR,
    edgeL,
    edgeR,
    stance: wedgeStance(w, s.stance + s.spread * Math.abs(sig)),
    leadL: s.tipLead * 0.5 * press * parallel + lagL,
    leadR: -s.tipLead * 0.5 * press * parallel + lagR,
    liftL,
    liftR,
    pitchL,
    pitchR,
    loadR,
    idleL,
    idleR,
    flex,
    lean,
    torsoLean,
    torsoYaw,
    headYaw: torsoYaw * 0.5 + ahead * 0.32,
    nod: 0,
    fore: s.fore,
    pitch: s.pitch + s.fold * change,
    gx,
    gz,
    bias: bias < 0 ? loadR : bias,
    follow: flat,
    armL: { ...arm(s.arms, 'L', { turn: sig, tap: tap.L }), empty: !s.poles },
    armR: { ...arm(s.arms, 'R', { turn: sig, tap: tap.R }), empty: !s.poles },
  };
}

export function turns(spec: Partial<TurnSpec>): Motion {
  const s = timed({ ...TURN, ...spec });
  const path = integrate(
    s.T,
    (p) => -s.A * DEG * Math.cos(TAU * warpOf(s.hold, p)),
    (p) => pace(s, p),
  );
  const hop = jumps(s);
  return {
    T: s.T,
    loop: 'cycle',
    slope: s.slope,
    poles: s.poles,
    drift: path.drift,
    bends: 2,
    bend: (p) => ({ i: p < 0.5 ? 0 : 1, q: (p * 2) % 1 }),
    at(p) {
      const c = leap(turnChannels(s, p), hop, p);
      c.x = path.x(p);
      c.z = path.z(p);
      return c;
    },
  };
}

/** 弯里的小跳：最高点落在 at，再按次数平分 */
function jumps(s: Timed) {
  if (!s.hop) return null;
  const { n, h, at = s.cross } = s.hop;
  const half = flight(h) / 2 / s.T;
  return hopping(Array.from({ length: n }, (_, i): Hop => [mod(at + i / n - half, 1), h]), s.T, true);
}

/** 半个弯。T 还是按左右两个弯算，所以这半个弯滑 T / 2 秒 */
export interface Leg extends Partial<TurnSpec> {
  /** 进弯以前，先横着滑几秒 */
  wait?: number;
}

/** 站多宽、八字开多大：弯里压着重量，脚挪不动，只在换弯、板子放平的那一小段里变 */
const WIDTH = ['stance', 'wedge', 'spread'] as const;
/** 换弯前后各留多少时间来变，占半个弯的几成 */
const SHIFT = 0.17;

/**
 * 大小、快慢一路在变的弯。seq 里每一项是半个弯，左右左右往下排，个数要成双。
 * over 盖在每一个弯上，错误动作用：别改 T、v、A，路线才不变
 */
export function line(spec: Partial<TurnSpec>, seq: readonly Leg[], over: Partial<TurnSpec> = {}): Motion {
  const base: TurnSpec = { ...TURN, ...spec, ...over };
  const legs = seq.map((x) => ({ ...timed({ ...TURN, ...spec, ...x, ...over, hold: 0, lead: 0 }), wait: x.wait ?? 0 }));
  const spans = legs.map((l) => l.wait + l.T / 2);
  const T = spans.reduce((a, b) => a + b, 0);
  let sum = 0;
  const starts = spans.map((x) => (sum += x) - x);

  /** 前后两个弯一大一小，转的快慢也不一样。换弯那一刻取两边的中间，人才不会一顿。中间横着滑一段的，不用管 */
  const seam = (me: Timed, other: Timed, wait: number) => (wait > 0 ? 1 : (2 * me.T) / (me.T + other.T));
  /** 此刻在第几个弯、滑到几成。大小和快慢从这个弯慢慢变到下一个弯，脚的距离等到换弯才变 */
  const state = (p: number) => {
    const t = mod(p, 1) * T;
    let i = legs.length - 1;
    while (i > 0 && t < starts[i]) i--;
    const a = legs[i];
    const b = legs[(i + 1) % legs.length];
    const last = legs[(i + legs.length - 1) % legs.length];
    const u = clamp((t - starts[i] - a.wait) / (a.T / 2), 0, 1);
    const [m0, m1] = [seam(a, last, a.wait), seam(a, b, b.wait)];
    const q = u * (m0 * (1 - u) ** 2 + u * (3 - 2 * u) - m1 * u * (1 - u));
    const k = 0.5 - 0.5 * Math.cos(Math.PI * q);
    const s: Timed = { ...a };
    (Object.keys(a) as (keyof Timed)[]).forEach((n) => {
      const [x, y] = [a[n], b[n]];
      if (n !== 'T' && typeof x === 'number' && typeof y === 'number') (s as unknown as Record<string, number>)[n] = lerp(x, y, k);
    });
    // 离哪一次换弯近，就看那一次：变到一半，正好是换弯
    const early = t - starts[i] < spans[i] / 2;
    const [from, to] = early ? [last, a] : [a, b];
    const w = (SHIFT * Math.min(from.T, to.T)) / 2;
    const near = ramp(early ? t - starts[i] : t - starts[i] - spans[i], -w, w);
    for (const n of WIDTH) {
      const [x, y] = [from[n], to[n]];
      if (typeof x === 'number' && typeof y === 'number') s[n] = lerp(x, y, near);
    }
    const now = t - starts[i] - a.wait;
    return { s, i, q, P: (i % 2) / 2 + q / 2, beat: { i, now, next: now - a.T / 2 - b.wait } };
  };
  const dir = (p: number) => {
    const { s, P } = state(p);
    return -s.A * DEG * Math.cos(TAU * P);
  };
  const speed = (p: number) => {
    const { s, P } = state(p);
    return pace(s, P);
  };
  const path = integrate(T, dir, speed);
  const n = G * Math.cos(base.slope * DEG);
  const down = G * Math.sin(base.slope * DEG);
  return {
    T,
    loop: 'cycle',
    slope: base.slope,
    poles: base.poles,
    drift: path.drift,
    bends: legs.length,
    bend: (p) => {
      const { i, q } = state(p);
      return { i, q };
    },
    at(p) {
      const { s, P, beat } = state(p);
      const c = turnChannels(s, P, beat);
      // 弯型一直在变，受的力从实际走的路线上量
      const h = 0.025 / T;
      const [a, b, va, vb] = [dir(p - h), dir(p + h), speed(p - h), speed(p + h)];
      c.gx = (Math.sin(b) * vb - Math.sin(a) * va) / 0.05 / n;
      c.gz = ((Math.cos(b) * vb - Math.cos(a) * va) / 0.05 - down) / n;
      c.x = path.x(p);
      c.z = path.z(p);
      return c;
    },
  };
}
