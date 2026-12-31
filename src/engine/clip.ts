/** 单段动作：每个量各写一串关键帧。两块板各走各的动作（爬坡、蹬冰、葫芦步）也在这里 */
import { ArmSpec, Tap, arm, pushing, tapping, touchOf, touchSpot } from './arms';
import { DEG, Key, V3, clamp, headingFwd, headingLeft, keys, mod, smooth, ramp } from './math';
import type { Loop, Motion, Prop } from './motion';
import { G, Hop, N, hopping, integrate, leap, sample, wedgeStance } from './path';
import type { Channels, Side } from './pose';

export type Track = number | readonly Key[];

/** 抬一只脚，放到另一只脚旁边。时刻按整个动作的比例算，两只脚不能同时抬 */
export interface Step {
  foot: Side;
  /** 抬起、落地的时刻 */
  from: number;
  to: number;
  /** 落在另一只脚旁边多远（米）：side 往外，fwd 往前，按 dir 的方向量 */
  side: number;
  fwd?: number;
  /** 这一步里，板头往左转多少度 */
  turn?: number;
  /** 抬多高（米） */
  lift?: number;
}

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
  /** 两块板都往内刃上再立多少度 */
  inner?: Track;
  /** 单独给一只脚加的立刃角（度，正 = 向左倾） */
  edgeL?: Track;
  edgeR?: Track;
  torsoLean?: Track;
  /** 上身朝向（度，绝对值，0 = 山下） */
  torso?: Track;
  head?: Track;
  /** 低头多少度，0 = 平视 */
  nod?: Track;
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
  /** 身体跟着哪只脚走，0..1；不填就等于右脚承重，踏步时按换脚的快慢自己算。填 0.5，人不跟着晃 */
  bias?: Track;
  /** 平地上，人留在原处，只有脚在下面左右跑：按脚离开正中多远来倾，不按脚的快慢 */
  still?: boolean;
  /** 坐倒在哪一边：0 = 站着，正数往左倒，2 左右就坐到雪上了 */
  sit?: Track;
  /** 每个循环的点杖时刻（秒占比），右手 / 左手。点好几下的，写成一串，隔开一秒半以上 */
  plantR?: number | readonly number[];
  plantL?: number | readonly number[];
  /** 杖尖点在手的外侧、前方多远（米），按住几秒。不写就是换弯时那样，往前轻轻一点 */
  tap?: { out?: number; fwd?: number; stay?: number };
  /** 手臂用的转弯信号 */
  turn?: Track;
  /** 双杖撑滑：0 = 手在前插杖，1 = 推到身后 */
  push?: Track;

  /** 两块板各自朝哪（度）。写了它或者 steps，两块板就各走各的：踩在雪上时，板头朝哪就往哪滑 */
  yawL?: Track;
  yawR?: Track;
  steps?: readonly Step[];
  /** 刃没咬住：踩在雪上的板子往山下溜多快（米/秒），和 steps 一起用 */
  slip?: Track;
  /** 小跳 */
  hops?: readonly Hop[];
  /** 没穿板的那只脚 */
  bare?: Side;
  props?: Prop[];
  /** 人面朝哪（度），机位跟着转 */
  face?: number;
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
    return (p: number) => sample(o, p);
  };
  return { gx: blur(rx), gz: blur(rz) };
}

type Fn = (p: number) => number;

/**
 * 换脚的时候，人在两脚之间怎么挪。人站着像一根倒立的摆：脚下的支点一换，身体要过一会儿才跟过去，
 * 所以早一点就开始往那边走。换得慢，整个人站到那只脚上；踏小碎步，身体几乎留在中间。
 */
function sway(foot: Fn, T: number, wrap: boolean): Fn {
  const keep = Math.exp((-Math.sqrt(G / 0.95) * T) / N);
  const at = Float64Array.from({ length: N + 1 }, (_, i) => foot(i / N));
  // 顺着时间抹一遍，再倒着抹一遍，正好是摆的稳定解。循环动作多走两圈，头尾才接得上
  const laps = wrap ? 3 : 1;
  for (const back of [false, true]) {
    let v = at[back ? N : 0];
    for (let k = 0; k < laps * N; k++) {
      const i = back ? N - (k % N) : k % N;
      v = keep * v + (1 - keep) * at[i];
      if (k >= (laps - 1) * N) at[i] = v;
    }
    at[back ? 0 : N] = wrap ? at[back ? N : 0] : v;
  }
  return (p) => sample(at, p);
}

/** 这只脚闲着几成：离雪就是 1。离雪之前、落地以后各有 0.3 秒，用来把重量移走、再还回来 */
function idling(lift: Fn, T: number, wrap: boolean): Fn {
  const up = Array.from({ length: N + 1 }, (_, i) => lift(i / N) > 0.008);
  if (!up.includes(true)) return () => 0;
  const reach = Math.round((0.3 * N) / T);
  const near = (i: number) => up[wrap ? mod(i, N) : clamp(i, 0, N)];
  const at = Float64Array.from(up, (_, i) => {
    let d = 0;
    while (d < reach && !near(i - d) && !near(i + d)) d++;
    return 1 - smooth(d / reach);
  });
  return (p) => sample(at, p);
}

/** 抬着的脚压不着雪：关键帧里重量移得晚了，在这里提前 */
const unload = (load: Fn, idle: Record<Side, Fn>): Fn => (p) => {
  const [l, r] = [idle.L(p), idle.R(p)];
  const both = Math.max(1e-6, 1 - l * r);
  return clamp(load(p), (l * (1 - r)) / both, 1 - (r * (1 - l)) / both);
};

/** 两只脚各自走过的路。在雪上：板头朝哪就往哪滑；抬起来：迈到另一只脚旁边 */
function walk(c: ClipSpec, dir: Fn, speed: Fn, slip: Fn, base: Record<Side, Fn>, stance: number) {
  const wrap = c.loop === 'cycle';
  const steps = c.steps ?? [];
  const of = (s: Side) => steps.filter((x) => x.foot === s).sort((a, b) => a.from - b.from);
  const mine = { L: of('L'), R: of('R') };
  const yaw = (s: Side): Fn => (p) => base[s](p) + mine[s].reduce((a, x) => a + (x.turn ?? 0) * smooth((p - x.from) / (x.to - x.from)), 0);
  const heading = { L: yaw('L'), R: yaw('R') };

  // 循环动作先走一圈，两脚的距离稳定下来，再取第二圈
  const laps = wrap ? 2 : 1;
  const M = N * laps;
  const room = M + N;
  const dt = c.T / N;
  const at = (i: number) => (i % N) / N;
  const slide = (s: Side, i: number): [number, number] => {
    const p = at(i) + 0.5 / N;
    const f = headingFwd(heading[s](p) * DEG);
    // speed 是人往前走多快。板子斜着往外滑，自己要快一点才跟得上
    const d = (speed(p) * dt) / Math.max(0.5, Math.cos((heading[s](p) - dir(p)) * DEG));
    return [f[0] * d, f[2] * d + slip(p) * dt];
  };
  const make = () => ({ x: new Float64Array(room + 1), z: new Float64Array(room + 1), up: 0 });
  const foot = { L: make(), R: make() };
  const l0 = headingLeft(dir(0) * DEG);
  for (const [s, k] of [['L', 0.5], ['R', -0.5]] as const) {
    foot[s].x[0] = l0[0] * stance * k;
    foot[s].z[0] = l0[2] * stance * k;
  }
  const sides = ['L', 'R'] as const;
  for (let i = 0; i < M; i++) {
    for (const s of sides) {
      const me = foot[s];
      if (me.up > i) continue;
      const step = mine[s].find((x) => Math.round(x.from * N) === i % N);
      if (!step) {
        const [dx, dz] = slide(s, i);
        me.x[i + 1] = me.x[i] + dx;
        me.z[i + 1] = me.z[i] + dz;
        continue;
      }
      // 落地那一刻，另一只脚滑到了哪
      const n = Math.max(2, Math.round((step.to - step.from) * N));
      const j = i + n;
      const other = foot[s === 'L' ? 'R' : 'L'];
      let [ox, oz] = [other.x[i], other.z[i]];
      for (let k = i; k < j; k++) {
        const [dx, dz] = slide(s === 'L' ? 'R' : 'L', k);
        ox += dx;
        oz += dz;
      }
      const d = dir(at(j)) * DEG;
      const l = headingLeft(d);
      const f = headingFwd(d);
      const out = (s === 'L' ? 1 : -1) * step.side;
      const [x1, z1] = [ox + l[0] * out + f[0] * (step.fwd ?? 0), oz + l[2] * out + f[2] * (step.fwd ?? 0)];
      const [x0, z0] = [me.x[i], me.z[i]];
      const [ax, az] = slide(s, i);
      const [bx, bz] = slide(s, j);
      for (let k = 1; k <= n; k++) {
        // 起落时都带着滑行的速度，板子不会在空中突然刹住
        const t = k / n;
        const h1 = t * t * (3 - 2 * t);
        const m0 = t * (1 - t) * (1 - t) * n;
        const m1 = t * t * (t - 1) * n;
        me.x[i + k] = x0 + (x1 - x0) * h1 + ax * m0 + bx * m1;
        me.z[i + k] = z0 + (z1 - z0) * h1 + az * m0 + bz * m1;
      }
      me.up = j;
    }
  }
  const from = M - N;
  const cut = (a: Float64Array) => a.slice(from, from + N + 1);
  const path = { L: { x: cut(foot.L.x), z: cut(foot.L.z) }, R: { x: cut(foot.R.x), z: cut(foot.R.z) } };
  // 左右居中，从 z = 0 出发
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i <= N; i++) {
    const x = (path.L.x[i] + path.R.x[i]) / 2;
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  const [cx, cz] = [(lo + hi) / 2, (path.L.z[0] + path.R.z[0]) / 2];
  for (const s of sides)
    for (let i = 0; i <= N; i++) {
      path[s].x[i] -= cx;
      path[s].z[i] -= cz;
    }
  const mid = (a: 'x' | 'z', i: number) => (path.L[a][i] + path.R[a][i]) / 2;

  /** 抬脚抬到几成 */
  const rise = (s: Side): Fn => (p) => {
    const x = mine[s].find((q) => p > q.from && p < q.to);
    return x ? (x.lift ?? 0.1) * Math.sin((Math.PI * (p - x.from)) / (x.to - x.from)) ** 0.8 : 0;
  };
  /** 踩在雪上的这一段过了几成 */
  const stood = (s: Side): Fn => {
    const list = mine[s];
    if (!list.length) return () => 0.5;
    return (p) => {
      const last = [...list].reverse().find((x) => x.to <= p) ?? (wrap ? list[list.length - 1] : undefined);
      const next = list.find((x) => x.from >= p) ?? (wrap ? list[0] : undefined);
      const a = last ? (last.to <= p ? last.to : last.to - 1) : 0;
      const b = next ? (next.from >= p ? next.from : next.from + 1) : 1;
      return clamp((p - a) / Math.max(1e-6, b - a), 0, 1);
    };
  };
  /** 抬哪只脚，重量就在另一只脚上。只走一遍的动作，迈第一步以前、走完以后，两脚一起站 */
  const both = (list: Key[]): Key[] => (wrap ? list : [[Math.max(0, list[0][0] - 0.35 / c.T), 0.5], ...list, [Math.min(1, list[list.length - 1][0] + 0.45 / c.T), 0.5]]);
  const load = steps.length
    ? keys(both([...steps].sort((a, b) => a.from - b.from).flatMap((x): Key[] => [[x.from, x.foot === 'L' ? 1 : 0], [x.to, x.foot === 'L' ? 1 : 0]])), wrap ? 1 : undefined)
    : () => 0.5;
  return {
    drift: [mid('x', N) - mid('x', 0), mid('z', N) - mid('z', 0)] as [number, number],
    foot: (s: Side, p: number): [number, number] => [sample(path[s].x, p), sample(path[s].z, p)],
    yaw: heading,
    lift: { L: rise('L'), R: rise('R') },
    stood: { L: stood('L'), R: stood('R') },
    load,
  };
}

export function clip(c: ClipSpec): Motion {
  const per = c.loop === 'cycle' ? 1 : undefined;
  const track = (t: Track | undefined, fallback: number): Fn => {
    if (t === undefined) return () => fallback;
    if (typeof t === 'number') return () => t;
    // 首尾两端都写了，就照写的走：转圈的动作首尾差 360 度
    return keys(t, t[0][0] === 0 && t[t.length - 1][0] === 1 ? undefined : per);
  };
  const dir = track(c.dir, 0);
  const speed = track(c.speed, 3);
  const slip = track(c.slip, 0);
  const stance = track(c.stance, 0.3);
  const feet = c.steps || c.yawL !== undefined || c.yawR !== undefined ? walk(c, dir, speed, slip, { L: track(c.yawL, 0), R: track(c.yawR, 0) }, stance(0)) : null;
  const yaw: Fn = feet ? (p) => (feet.yaw.L(p) + feet.yaw.R(p)) / 2 : c.yaw === undefined ? dir : track(c.yaw, 0);
  const wedge = track(c.wedge, 0);
  const wedgeEdge = track(c.wedgeEdge, 11);
  const edge = track(c.edge, 0);
  const inner = track(c.inner, 0);
  const soloL = track(c.edgeL, 0);
  const soloR = track(c.edgeR, 0);
  const sit = track(c.sit, 0);
  const torsoLean = track(c.torsoLean, 0);
  const torso = c.torso === undefined ? (p: number) => yaw(p) * 0.5 : track(c.torso, 0);
  const head = c.head === undefined ? (p: number) => torso(p) * 0.7 : track(c.head, 0);
  const nod = track(c.nod, 0);
  const flex = track(c.flex, 0.3);
  const fore = track(c.fore, 0);
  const pitch = track(c.pitch, 0);
  const tipLead = track(c.tipLead, 0);
  const liftL = track(c.liftL, 0);
  const liftR = track(c.liftR, 0);
  const tailL = track(c.tailL, 0);
  const tailR = track(c.tailR, 0);
  const crossL = track(c.crossL, 0);
  const crossR = track(c.crossR, 0);
  const wrap = c.loop === 'cycle';
  /** 有没有哪只脚会离开雪 */
  const lifting = !!c.steps || c.liftL !== undefined || c.liftR !== undefined;
  const split = c.loadR === undefined && feet ? feet.load : track(c.loadR, 0.5);
  const idle = {
    L: idling((p) => liftL(p) + (feet ? feet.lift.L(p) : 0), c.T, wrap),
    R: idling((p) => liftR(p) + (feet ? feet.lift.R(p) : 0), c.T, wrap),
  };
  const loadR = lifting ? unload(split, idle) : split;
  const bias = c.bias !== undefined ? track(c.bias, 0.5) : lifting ? sway(loadR, c.T, wrap) : loadR;
  const turn = track(c.turn, 0);
  const push = c.push === undefined ? null : track(c.push, 0);
  const arms = c.arms ?? 'ready';

  const path = feet ? null : integrate(c.T, (p) => dir(p) * DEG, speed);
  const force = c.still && path ? { gx: (p: number) => -path.x(p) / 0.85, gz: () => 0 } : clipForce(c, dir, speed);
  const hop = hopping(c.hops, c.T, c.loop === 'cycle');
  /** 起跳时手往上甩到几成：蹬起来甩到最高，落地再放下 */
  const flung = (p: number) =>
    (c.hops ?? []).reduce((most, [from]) => {
      const t = (per ? mod(p - from + 0.5, 1) - 0.5 : p - from) * c.T;
      return Math.max(most, ramp(t, -0.24, 0.08) * (1 - ramp(t, 0.22, 0.75)));
    }, 0);
  /** 站着不滑，板子才会在雪上印出一格一格 */
  const prints = !!feet && c.speed === 0 && !c.slip;

  /** 点杖要提前几秒把杖荡出去 */
  const LEAD = 0.55;
  const hasPoles = c.poles ?? true;
  const drift = (feet ?? path!).drift;
  /** 点一下杖：碰到雪的时候杖尖在哪，后来就一直在哪，直到收起来 */
  const tapper = (side: Side, times: ClipSpec['plantL']): ((p: number, x: number, z: number) => Tap | null) => {
    if (times === undefined || !hasPoles) return () => null;
    if (typeof times !== 'number') {
      const all = times.map((one) => tapper(side, one));
      return (p, x, z) => all.reduce<Tap | null>((now, tap) => now ?? tap(p, x, z), null);
    }
    const at = times;
    const then = body(at);
    const spot = touchSpot(then, side, touchOf(arms), c.tap);
    const [wx, wz] = [then.x + spot[0], then.z + spot[1]];
    const round = c.tap?.fwd === undefined ? undefined : Math.atan2(c.tap.out ?? 0.2, c.tap.fwd) / DEG;
    return (p, x, z) => {
      const lead = LEAD / c.T;
      const dp = per ? mod(p - at + lead, 1) - lead : p - at;
      const beat = tapping(dp * c.T, LEAD, c.tap?.stay, 0.7);
      if (!beat) return null;
      // 这一下是上个循环点的，还是下个循环要点的
      const lap = Math.round(p - at - dp);
      return { ...beat, round, spot: dp <= 0 ? spot : [wx + drift[0] * lap - x, wz + drift[1] * lap - z] };
    };
  };
  const tapL = tapper('L', c.plantL);
  const tapR = tapper('R', c.plantR);

  return {
    T: c.T,
    loop: c.loop,
    slope: c.slope,
    poles: hasPoles,
    props: c.props,
    prints,
    face: c.face,
    drift,
    at(p) {
      const b = body(p);
      const sig = turn(p);
      const [tL, tR] = [tapL(p, b.x, b.z), tapR(p, b.x, b.z)];
      const k = push ? push(p) : 0;
      return {
        ...b,
        armL: { ...(push ? pushing(k, tL) : arm(arms, 'L', { turn: sig, tap: tL, hop: flung(p) })), empty: !hasPoles },
        armR: { ...(push ? pushing(k, tR) : arm(arms, 'R', { turn: sig, tap: tR, hop: flung(p) })), empty: !hasPoles },
      };
    },
  };

  /** 除了手臂，这一刻身体的全部通道 */
  function body(p: number): Channels {
    const w = wedge(p) * DEG;
    const we = wedgeEdge(p) * DEG * clamp(w / (15 * DEG), 0, 1.6) + inner(p) * DEG;
    const y = yaw(p) * DEG;
    const e = edge(p) * DEG;
    const tl = tipLead(p) / 2;
    const d = dir(p) * DEG;
    const at = path
      ? { x: path.x(p), z: path.z(p), yawL: y - w, yawR: y + w, stance: wedgeStance(w, stance(p)), leadL: tl, leadR: -tl, dirL: d, dirR: d, liftL: 0, liftR: 0, printL: -1, printR: -1 }
      : place(p, y);
    return leap(
      {
        ...at,
        dir: d,
        speed: speed(p),
        air: 0,
        bare: c.bare,
        yawL: at.yawL - crossL(p) * DEG,
        yawR: at.yawR + crossR(p) * DEG,
        edgeL: e - we + soloL(p) * DEG,
        edgeR: e + we + soloR(p) * DEG,
        liftL: at.liftL + liftL(p),
        liftR: at.liftR + liftR(p),
        pitchL: tailL(p) * DEG,
        pitchR: tailR(p) * DEG,
        loadR: loadR(p),
        idleL: idle.L(p),
        idleR: idle.R(p),
        flex: flex(p),
        lean: Math.atan(force.gx(p) * Math.cos(y) - force.gz(p) * Math.sin(y)),
        torsoLean: torsoLean(p) * DEG,
        torsoYaw: torso(p) * DEG,
        headYaw: head(p) * DEG,
        nod: nod(p) * DEG,
        fore: fore(p),
        pitch: pitch(p),
        gx: force.gx(p) + sit(p) * Math.cos(y),
        gz: force.gz(p) - sit(p) * Math.sin(y),
        bias: bias(p),
        follow: 0,
        armL: arm('ready', 'L', { turn: 0 }),
        armR: arm('ready', 'R', { turn: 0 }),
      },
      hop,
      p,
    );
  }

  /** 这块板实际往哪走：刃咬得住就顺着板头，咬不住就往山下偏 */
  function skidding(y: number, p: number): number {
    const [v, down] = [speed(p), slip(p)];
    return down ? Math.atan2(Math.sin(y) * v, Math.cos(y) * v + down) : y;
  }

  /** 两只脚的实际位置，换算成“中点 + 站宽 + 前后错开” */
  function place(p: number, y: number): Pick<Channels, 'x' | 'z' | 'yawL' | 'yawR' | 'stance' | 'leadL' | 'leadR' | 'dirL' | 'dirR' | 'liftL' | 'liftR' | 'printL' | 'printR'> {
    const f = feet!;
    const [lx, lz] = f.foot('L', p);
    const [rx, rz] = f.foot('R', p);
    const l: V3 = headingLeft(y);
    const h: V3 = headingFwd(y);
    const lead = (lx - rx) * h[0] + (lz - rz) * h[2];
    const [yawL, yawR] = [f.yaw.L(p) * DEG, f.yaw.R(p) * DEG];
    return {
      x: (lx + rx) / 2,
      z: (lz + rz) / 2,
      yawL,
      yawR,
      stance: (lx - rx) * l[0] + (lz - rz) * l[2],
      leadL: lead / 2,
      leadR: -lead / 2,
      dirL: skidding(yawL, p),
      dirR: skidding(yawR, p),
      liftL: f.lift.L(p),
      liftR: f.lift.R(p),
      printL: prints ? f.stood.L(p) : -1,
      printR: prints ? f.stood.R(p) : -1,
    };
  }
}
