/**
 * 姿态求解：把一组“教练能听懂的量”（立刃、屈膝、上身朝向、外脚承重……）
 * 换算成每个关节的位置。
 *
 * 坐标系贴着雪面：+Y 垂直雪面，+Z 沿滚落线下山，+X 是面朝山下时的左手边。
 *
 * 三条硬约束保证动作合理：
 * 1. 雪鞋把小腿和雪板锁在一起，所以小腿只能在板子的前后平面里倾斜。立刃角 = 小腿侧倾角。
 * 2. 骨长不变。膝盖位置由“脚、髋、立刃平面”三者唯一确定，不靠手摆。
 * 3. 站得住。整个人往弯里倾多少，由速度、弯型和坡度算出来的合力方向决定，不靠手填。
 */
import { BODY, MASS, SKI } from './body';
import {
  DEG, UP, V3, Frame, add, clamp, cross, dot, frameFrom, headingFwd, headingLeft, len, lerp, mad, mix3, mul, norm, ramp, sub, toWorld,
} from './math';
import { holdPoles, reachArm } from './poles';
import type { Part } from './skier';

export type Side = 'L' | 'R';

export type PoleMode =
  /** 杖朝哪，相对胸口：[向外, 向上, 向前]。swing = 正在荡杖，0..1：杖尖离开雪，手别太低 */
  | { mode: 'free'; dir: V3; swing?: number }
  /** 两根雪杖横着，双手一起端住 */
  | { mode: 'bar'; row: number }
  /** 杖尖拖在雪面上：side = 离靴子多远，back = 落在身后多少 */
  | { mode: 'drag'; side: number; back: number };

export type V3Like = readonly [number, number, number];

export interface ArmChannels {
  /** 手的目标点，相对两肩中点：[向外, 向上, 向前] */
  hand: V3;
  /** 0..1：把手拉向同侧雪靴外沿（摸外靴练习） */
  toBoot: number;
  /** 0..1：把手放到同侧膝盖上 */
  toKnee: number;
  /** 0..1：两手背到身后，把横着的杖贴在后腰上 */
  toBack: number;
  /** 手贴在膝盖的哪一侧：1 = 外侧，-1 = 内侧，0 = 正上方 */
  press: number;
  pole: PoleMode;
  /** 0..1：杖尖在雪上钉得多牢。点杖时从 0 到 1，人滑过去再到 0 */
  pin: number;
  /** 杖尖钉在哪：从人站的地方往 x、往 z 各多少米 */
  spot: readonly [x: number, z: number];
  /** 手里没有杖 */
  empty?: boolean;
  /** 0..1：该看这只手。正在点杖，或者点完还没收回来 */
  busy?: number;
}

export interface Channels {
  x: number;
  z: number;
  /** 行进方向 */
  dir: number;
  /** 两块板各自的行进方向。蹬冰、葫芦步时，它们和人走的方向不一样 */
  dirL: number;
  dirR: number;
  speed: number;
  /** 跳起来时，整个人离雪面多高 */
  air: number;
  /** 没穿板的那只脚 */
  bare?: Side;
  /** 外脚是哪只。连续弯按第几个弯写明；单段动作不写，看人往哪边倾 */
  outer?: Side;
  /** 原地迈步时，这只脚踩住的这一段过了几成；-1 = 在滑，不印脚印 */
  printL: number;
  printR: number;
  yawL: number;
  yawR: number;
  edgeL: number;
  edgeR: number;
  stance: number;
  leadL: number;
  leadR: number;
  liftL: number;
  liftR: number;
  /** 抬起的板前后俯仰：正 = 板尾抬高 */
  pitchL: number;
  pitchR: number;
  /** 右脚承重 0..1 */
  loadR: number;
  /** 1 = 这只脚闲着：抬着，或者正要抬、刚放下。它够不着胯，就收脚，不用整个人蹲下去迁就它 */
  idleL: number;
  idleR: number;
  flex: number;
  lean: number;
  torsoLean: number;
  torsoYaw: number;
  headYaw: number;
  /** 低头多少（弧度），0 = 平视 */
  nod: number;
  fore: number;
  pitch: number;
  /** 雪面支撑力的方向（水平分量 / 法向分量）。重心必须落在这条线上，人才站得住 */
  gx: number;
  gz: number;
  /** 计算平衡时用的右脚承重；踏步时它比 loadR 变化得慢 */
  bias: number;
  /** 1 = 立刃角跟着腿的倾斜一起修正（连续弯）；0 = 立刃角按给定值（单段动作） */
  follow: number;
  armL: ArmChannels;
  armR: ArmChannels;
}

export interface SkiPose {
  /** 靴心正下方、板底中线上的点 */
  origin: V3;
  yaw: number;
  edge: number;
  frame: Frame;
  lift: number;
  load: number;
}

export interface LegPose {
  ankle: V3;
  knee: V3;
  hip: V3;
}
export interface ArmPose {
  shoulder: V3;
  elbow: V3;
  hand: V3;
  poleGrip: V3;
  poleTip: V3;
}

export interface Pose {
  ch: Channels;
  yaw: number;
  ski: Record<Side, SkiPose>;
  leg: Record<Side, LegPose>;
  arm: Record<Side, ArmPose>;
  pelvis: V3;
  pelvisFrame: Frame;
  waist: V3;
  neck: V3;
  chestFrame: Frame;
  head: V3;
  headFrame: Frame;
  com: V3;
  /** 承重点（按左右脚压力加权，落在雪面上） */
  support: V3;
  /** 弯外侧的脚，横穿时就是山下脚。不看力踩在哪边：踩错脚时也要指得对 */
  outer: Side;
}

const other = (s: Side): Side => (s === 'L' ? 'R' : 'L');
/** 山下脚：离山底更近的那只。放平板子、身体不倾的时候也不会变 */
export const lowerOf = (p: Pose): Side => (p.ski.L.origin[2] > p.ski.R.origin[2] ? 'L' : 'R');
/** 讲到这个部位时，指的是哪只脚：发亮的腿、图钉、立刃的扇形都跟着它 */
export const footOf = (p: Pose, part: Part | null): Side => (part === 'lower' ? lowerOf(p) : part === 'upper' ? other(lowerOf(p)) : part === 'inside' ? other(p.outer) : p.outer);
/** 讲到手时，指的是哪只手：谁在点杖就看谁，从荡出去一直看到点完、手往前收回来。都闲着就看外侧手 */
export function handOf(p: Pose): Side {
  const [l, r] = [p.ch.armL.busy ?? 0, p.ch.armR.busy ?? 0];
  return l === r ? p.outer : l > r ? 'L' : 'R';
}

/** 大腿最多往外张开这么多，再倾，骨盆就只能跟着歪 */
const HIP_OPEN = 44 * DEG;
/** 抬着一只脚时，那一侧的胯提高多少 */
const HIKE = 4 * DEG;

/**
 * 骨盆往左歪多少。腿倾出去，骨盆留在原处，角度在胯里折出来，内侧的胯才不会往下掉；
 * 抬着的那只脚，胯跟着提一点。只有整个人像木板一样倒进去的时候，骨盆才跟着一起歪
 */
function pelvisRoll(lean: number, torso: number, liftL: number, liftR: number): number {
  const plank = clamp((torso * lean) / (lean * lean + 0.02), 0, 1) ** 2;
  const hike = HIKE * (ramp(liftR, 0, 0.06) - ramp(liftL, 0, 0.06));
  const roll = torso * lerp(0.25, 1, plank) + hike * (1 - plank);
  const s = lean < 0 ? -1 : 1;
  const over = (lean - roll) * s - HIP_OPEN;
  return over <= 0 ? roll : roll + s * (over < 0.2 ? over * over * 2.5 : over - 0.1);
}

const LEG_MAX = (BODY.shank + BODY.thigh) * 0.992;
/** 胯从 from 出发，沿着 up 升到 h 高，脚在 foot 的这条腿够不着了，要低多少才够得着。快够不着的时候就先低一点，身体不会一顿 */
function short(from: V3, up: V3, h: number, foot: V3): number {
  const v = sub(from, foot);
  const b = dot(v, up);
  const over = h + b - Math.sqrt(Math.max(0, b * b - dot(v, v) + LEG_MAX * LEG_MAX));
  return 0.5 * (over + Math.hypot(over, 0.05));
}

function placeSki(ch: Channels, side: Side, mid: V3, f: V3, l: V3, edge: number): SkiPose {
  const isL = side === 'L';
  const yaw = isL ? ch.yawL : ch.yawR;
  const lift = isL ? ch.liftL : ch.liftR;
  const pitch = isL ? ch.pitchL : ch.pitchR;
  const lead = isL ? ch.leadL : ch.leadR;
  const half = (isL ? 1 : -1) * ch.stance * 0.5;
  const sf = headingFwd(yaw);
  const sl = headingLeft(yaw);
  const ce = Math.cos(edge);
  const se = Math.sin(edge);
  let lat: V3 = [sl[0] * ce, -se, sl[2] * ce];
  let up: V3 = [sl[0] * se, ce, sl[2] * se];
  let fwd: V3 = sf;
  if (pitch !== 0) {
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const nf = norm(mad(mul(fwd, cp), up, -sp));
    up = norm(mad(mul(up, cp), fwd, sp));
    fwd = nf;
    lat = cross(up, fwd);
  }
  const base = add(mid, add(mul(l, half), mul(f, lead)));
  const raise = SKI.waistHalf * Math.abs(se) + lift;
  return {
    origin: [base[0], raise, base[2]],
    yaw,
    edge,
    frame: { lat, up, fwd },
    lift,
    load: isL ? 1 - ch.loadR : ch.loadR,
  };
}

const ankleOf = (s: SkiPose): V3 => toWorld(s.origin, s.frame, 0, SKI.ankle, -0.015);

/** 膝盖最多往侧面偏几成（1 = 完全朝侧面）。偏得多了一点点收住，不会到头那一下忽然甩过去 */
const KNEE_FREE = 0.7;
const KNEE_MOST = 0.96;
const aside = (x: number) => {
  const over = Math.abs(x) - KNEE_FREE;
  const room = KNEE_MOST - KNEE_FREE;
  return over <= 0 ? x : Math.sign(x) * (KNEE_FREE + room * Math.tanh(over / room));
};

/** 膝盖 = 以踝、髋为球心的两球交圆，与“立刃平面”的交点，取朝前的那个 */
function solveKnee(ankle: V3, hip: V3, ski: SkiPose): V3 {
  const { shank, thigh } = BODY;
  const ah = sub(hip, ankle);
  const d = clamp(len(ah), 0.12, shank + thigh - 1e-4);
  const n = norm(ah);
  const a = (shank * shank - thigh * thigh + d * d) / (2 * d);
  const r = Math.sqrt(Math.max(1e-8, shank * shank - a * a));
  const m = ski.frame.lat;
  const mn = dot(m, n);
  const q = Math.sqrt(Math.max(1e-6, 1 - mn * mn));
  const e1 = mul(mad(m, n, -mn), 1 / q);
  let e2 = cross(n, e1);
  if (dot(e2, ski.frame.fwd) < 0) e2 = mul(e2, -1);
  const c = aside((-a * mn) / (r * q));
  const s = Math.sqrt(1 - c * c);
  return add(ankle, add(mul(n, a), add(mul(e1, r * c), mul(e2, r * s))));
}

/** 闲着的脚离髋太远，就被腿带起来一点：腿不会变长 */
function drawIn(ski: SkiPose, ankle: V3, hip: V3): V3 {
  const leg = sub(hip, ankle);
  const k = 1 - LEG_MAX / Math.max(1e-6, len(leg));
  if (k <= 0) return ankle;
  ski.origin = mad(ski.origin, leg, k);
  ski.lift += leg[1] * k;
  return mad(ankle, leg, k);
}

/** 小腿实际侧倾角，也就是这条腿能给出的立刃角 */
function shankEdge(ankle: V3, knee: V3, yaw: number): number {
  const s = sub(knee, ankle);
  return Math.atan2(dot(s, headingLeft(yaw)), s[1]);
}

export function solvePose(ch: Channels): Pose {
  const yaw = (ch.yawL + ch.yawR) / 2;
  const f = headingFwd(yaw);
  const l = headingLeft(yaw);
  const mid: V3 = [ch.x, 0, ch.z];
  const wR = ch.loadR;
  const wL = 1 - wR;

  // —— 上身朝向与倾斜（不依赖腿，先定下来）——
  const tf = headingFwd(ch.torsoYaw);
  const pelvisYaw = lerp(yaw, ch.torsoYaw, 0.5);
  const pf = headingFwd(pelvisYaw);
  const bend = 0.3 + 0.52 * ch.flex + ch.pitch;
  const tl = Math.tan(clamp(ch.torsoLean, -1.1, 1.1));
  const upT = norm(add(UP, add(mul(l, tl), mul(tf, Math.tan(clamp(bend, -0.3, 1.25))))));
  const upS = norm(add(UP, add(mul(l, tl * 0.55), mul(tf, Math.tan(clamp(bend, -0.3, 1.25))))));
  const chestFrame = frameFrom(upS, tf);
  /** 重心每升高一米，需要往左偏多少米 */
  const need = ch.gx * l[0] + ch.gz * l[2];
  const bR = ch.bias;
  const bL = 1 - bR;

  let lean = ch.lean;
  let edgeL = ch.edgeL;
  let edgeR = ch.edgeR;
  let foreShift = -0.06 - 0.12 * ch.flex + ch.fore;
  /** 上一次离合力线多远、改了多少倾斜：两次一比，就知道该再倾多少，几步就收敛 */
  let [off0, dl0] = [0, 0];
  let pose!: Pose;
  let armFrame!: Frame;

  for (let iter = 0; iter < 7; iter++) {
    const pl = Math.tan(clamp(pelvisRoll(lean, ch.torsoLean, ch.liftL, ch.liftR), -1.1, 1.1));
    const upP = norm(add(UP, add(mul(l, pl), mul(pf, Math.tan(clamp(bend * 0.45, -0.3, 1))))));
    const pelvisFrame = frameFrom(upP, pf);
    const skiL = placeSki(ch, 'L', mid, f, l, edgeL);
    const skiR = placeSki(ch, 'R', mid, f, l, edgeR);
    let aL = ankleOf(skiL);
    let aR = ankleOf(skiR);
    const gL = mad(aL, UP, -ch.liftL);
    const gR = mad(aR, UP, -ch.liftR);
    const base = add(mul(gL, bL), mul(gR, bR));

    // 腿的倾斜方向
    const uLeg: V3 = add(mul(UP, Math.cos(lean)), mul(l, Math.sin(lean)));
    const low = add(add(base, mul(f, foreShift)), mul(pelvisFrame.lat, BODY.hipHalf * (bR - bL)));
    // 踩着雪的腿够不着，人就低一点
    const h = lerp(0.815, 0.5, ch.flex);
    const downL = (1 - ch.idleL) * short(mad(low, pelvisFrame.lat, BODY.hipHalf), uLeg, h, aL);
    const downR = (1 - ch.idleR) * short(mad(low, pelvisFrame.lat, -BODY.hipHalf), uLeg, h, aR);
    const pelvis = mad(low, uLeg, Math.max(0.3, h - (downL ** 4 + downR ** 4) ** 0.25));
    const hipL = mad(pelvis, pelvisFrame.lat, BODY.hipHalf);
    const hipR = mad(pelvis, pelvisFrame.lat, -BODY.hipHalf);

    aL = drawIn(skiL, aL, hipL);
    aR = drawIn(skiR, aR, hipR);

    const kL = solveKnee(aL, hipL, skiL);
    const kR = solveKnee(aR, hipR, skiR);

    const waist = mad(pelvis, upP, BODY.lumbar);
    const neck = mad(waist, upT, BODY.thorax);
    const look = headingFwd(ch.headYaw);
    const level = norm(mix3(UP, upS, 0.35));
    const headUp = ch.nod ? norm(mad(mul(level, Math.cos(ch.nod)), look, Math.sin(ch.nod))) : level;
    const headFrame = frameFrom(headUp, look);
    const head = add(mad(neck, norm(mix3(upS, UP, 0.5)), BODY.neck + BODY.headR * 0.6), mul(headFrame.fwd, 0.035));

    const arms = {} as Record<Side, ArmPose>;
    // 手的参考系：跟着胸口转，但高度方向更接近竖直，这样双手端平
    const armUp = norm(mix3(UP, upS, 0.45));
    armFrame = frameFrom(armUp, tf);
    const shoulderMid = mad(neck, upS, -BODY.shoulderDrop);
    (['L', 'R'] as Side[]).forEach((s) => {
      const sg = s === 'L' ? 1 : -1;
      const a = s === 'L' ? ch.armL : ch.armR;
      const sh = mad(shoulderMid, chestFrame.lat, sg * BODY.shoulderHalf);
      let target = toWorld(shoulderMid, armFrame, sg * a.hand[0], a.hand[1], a.hand[2]);
      if (a.toBoot > 0) {
        const ski = s === 'L' ? skiL : skiR;
        const boot = toWorld(ski.origin, ski.frame, sg * 0.1, 0.3, 0.02);
        target = mix3(target, boot, a.toBoot);
      }
      if (a.toKnee > 0) {
        const ski = s === 'L' ? skiL : skiR;
        const knee = s === 'L' ? kL : kR;
        const side = 1 - Math.abs(a.press);
        target = mix3(target, add(mad(mad(knee, ski.frame.lat, sg * a.press * 0.105), UP, 0.03 + 0.055 * side), mul(ski.frame.fwd, 0.02 + 0.05 * side)), a.toKnee);
      }
      if (a.toBack > 0) target = mix3(target, toWorld(waist, chestFrame, sg * 0.23, 0.01, -0.15), a.toBack);
      arms[s] = reachArm(sh, target, armFrame, sg);
    });

    const com = centreOfMass({ L: { ankle: aL, knee: kL, hip: hipL }, R: { ankle: aR, knee: kR, hip: hipR } }, arms, pelvis, waist, neck, head);
    const support = add(mul([gL[0], 0, gL[2]], wL), mul([gR[0], 0, gR[2]], wR));

    pose = {
      ch,
      yaw,
      ski: { L: skiL, R: skiR },
      leg: { L: { ankle: aL, knee: kL, hip: hipL }, R: { ankle: aR, knee: kR, hip: hipR } },
      arm: arms,
      pelvis,
      pelvisFrame,
      waist,
      neck,
      chestFrame,
      head,
      headFrame,
      com,
      support,
      outer: ch.outer ?? ((Math.abs(ch.lean) > 4 * DEG ? ch.lean > 0 : wR >= 0.5) ? 'R' : 'L'),
    };

    /** 人站在哪：来回换脚的时候，身体不会一步不差地跟着重量跑 */
    const stand = add(mul([gL[0], 0, gL[2]], bL), mul([gR[0], 0, gR[2]], bR));
    // 前后：把重心推到目标位置（脚弓上方 + fore）
    const err = ch.fore + 0.015 - dot(f, sub(com, stand));
    foreShift += err * 1.15;
    // 左右：把重心推到合力作用线上
    const off = need * com[1] - dot(l, sub(com, stand));
    const gain = Math.abs(dl0) > 1e-4 ? clamp((off0 - off) / dl0, 0.45, 1.6) : 0.9 * Math.max(0.3, com[1]);
    const dl = clamp(off / gain, -0.35, 0.35);
    [off0, dl0] = [off, dl];
    lean = clamp(lean + dl, -1.25, 1.25);
    // 腿够不出这么大的立刃时，以腿为准。抬着的那块板也一样，才跟踩着的那块平行
    edgeL = lerp(edgeL, shankEdge(aL, kL, ch.yawL), 0.9) + dl * ch.follow;
    edgeR = lerp(edgeR, shankEdge(aR, kR, ch.yawR), 0.9) + dl * ch.follow;
  }
  holdPoles(ch, pose.arm, armFrame, pose.ski, pose.leg);
  return ch.air > 0 ? raise(pose, ch.air) : pose;
}

/** 跳起来：姿势先按站在雪上算好，再整个往上抬。承重点留在雪面，那是影子和镜头的位置 */
function raise(p: Pose, h: number): Pose {
  const up = (v: V3): V3 => [v[0], v[1] + h, v[2]];
  const both = <T>(make: (s: Side) => T): Record<Side, T> => ({ L: make('L'), R: make('R') });
  return {
    ...p,
    ski: both((s) => ({ ...p.ski[s], origin: up(p.ski[s].origin), lift: p.ski[s].lift + h })),
    leg: both((s) => ({ ankle: up(p.leg[s].ankle), knee: up(p.leg[s].knee), hip: up(p.leg[s].hip) })),
    arm: both((s) => {
      const a = p.arm[s];
      return { shoulder: up(a.shoulder), elbow: up(a.elbow), hand: up(a.hand), poleGrip: up(a.poleGrip), poleTip: up(a.poleTip) };
    }),
    pelvis: up(p.pelvis),
    waist: up(p.waist),
    neck: up(p.neck),
    head: up(p.head),
    com: up(p.com),
  };
}

function centreOfMass(leg: Record<Side, LegPose>, arm: Record<Side, ArmPose>, pelvis: V3, waist: V3, neck: V3, head: V3): V3 {
  let m = 0;
  const c: V3 = [0, 0, 0];
  const put = (p: V3, w: number) => {
    m += w;
    c[0] += p[0] * w;
    c[1] += p[1] * w;
    c[2] += p[2] * w;
  };
  put(head, MASS.head);
  put(mix3(waist, neck, 0.55), MASS.thorax);
  put(pelvis, MASS.pelvis);
  (['L', 'R'] as Side[]).forEach((s) => {
    put(mix3(arm[s].shoulder, arm[s].elbow, 0.45), MASS.upperArm);
    put(mix3(arm[s].elbow, arm[s].hand, 0.55), MASS.foreArm);
    put(mix3(leg[s].hip, leg[s].knee, 0.43), MASS.thigh);
    put(mix3(leg[s].knee, leg[s].ankle, 0.43), MASS.shank);
  });
  return [c[0] / m, c[1] / m, c[2] / m];
}

/** 数值通道逐项插值：用于“对 / 错”动作之间的平滑切换 */
export function mixChannels(a: Channels, b: Channels, t: number): Channels {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const out = { ...a } as Channels;
  (Object.keys(a) as (keyof Channels)[]).forEach((k) => {
    const va = a[k];
    const vb = b[k];
    if (typeof va === 'number' && typeof vb === 'number') (out as unknown as Record<string, number>)[k] = lerp(va, vb, t);
  });
  out.armL = mixArm(a.armL, b.armL, t);
  out.armR = mixArm(a.armR, b.armR, t);
  return out;
}

function mixArm(a: ArmChannels, b: ArmChannels, t: number): ArmChannels {
  let pole: PoleMode = t < 0.5 ? a.pole : b.pole;
  if (a.pole.mode === 'free' && b.pole.mode === 'free') pole = { mode: 'free', dir: norm(mix3(a.pole.dir, b.pole.dir, t)), swing: lerp(a.pole.swing ?? 0, b.pole.swing ?? 0, t) };
  else if (a.pole.mode === 'drag' && b.pole.mode === 'drag')
    pole = { mode: 'drag', side: lerp(a.pole.side, b.pole.side, t), back: lerp(a.pole.back, b.pole.back, t) };
  // 一边点杖、一边不点：杖尖还是那个杖尖，只是慢慢松开
  const pin = lerp(a.pin, b.pin, t);
  const k = pin > 0 ? (b.pin * t) / pin : 0;
  return {
    hand: mix3(a.hand, b.hand, t),
    toBoot: lerp(a.toBoot, b.toBoot, t),
    toKnee: lerp(a.toKnee, b.toKnee, t),
    toBack: lerp(a.toBack, b.toBack, t),
    press: lerp(a.press, b.press, t),
    pole,
    pin,
    spot: [lerp(a.spot[0], b.spot[0], k), lerp(a.spot[1], b.spot[1], k)],
    empty: t < 0.5 ? a.empty : b.empty,
    busy: lerp(a.busy ?? 0, b.busy ?? 0, t),
  };
}
