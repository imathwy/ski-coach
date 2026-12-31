import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ALL, MotionDef, STAGES, drillMotion, mistakeMotion, runDef, runMotion } from '../src/content';
import { BODY, SKI, skiHalfWidth } from '../src/engine/body';
import { DEG, TAU, V3, cross, dist, dot, headingFwd, headingLeft, lerp, mad, mod, norm, sub } from '../src/engine/math';
import { Motion, TURN, sampleMotion, turns } from '../src/engine/motion';
import { Channels, Pose, Side, footOf, handOf, lowerOf, solvePose } from '../src/engine/pose';
import { trackPoint } from '../src/engine/track';

const SIDES: Side[] = ['L', 'R'];
const PHASES = Array.from({ length: 48 }, (_, i) => i / 48);

interface Case {
  name: string;
  motion: Motion;
  def: MotionDef;
  /** 正确的示范，不是错误动作 */
  good?: boolean;
}
/** 主线加更多动作：完整动作，和每一步单独的示范 */
const right: Case[] = [
  ...STAGES.map((s) => ({ name: `首页 ${s.name}`, motion: turns(s.demo), def: { kind: 'turns', spec: s.demo } as MotionDef })),
  ...ALL.map((d) => ({ name: d.title, motion: drillMotion(d), def: d.motion })),
  ...ALL.flatMap((d) => d.runs.flatMap((r, i) => (runMotion(d, i) === drillMotion(d) ? [] : [{ name: `${d.title}，${r.focus}`, motion: runMotion(d, i), def: runDef(d, i) }]))),
].map((x) => ({ ...x, good: true }));
/** 每一个错误动作 */
const wrong: Case[] = ALL.flatMap((d) =>
  d.mistakes.map((m, i) => ({ name: `${d.title}，${m.name}`, motion: mistakeMotion(d, i), def: { ...d.motion, spec: { ...d.motion.spec, ...m.turn, ...m.clip } } as MotionDef })),
);

const poses = (m: Motion) => PHASES.map((p) => solvePose(sampleMotion(m, p)));
const liftOf = (c: Channels, s: Side) => (s === 'L' ? c.liftL : c.liftR);

function numbers(o: unknown): number[] {
  if (typeof o === 'number') return [o];
  if (o && typeof o === 'object') return Object.values(o).flatMap(numbers);
  return [];
}

/** 髋、膝、踝三点夹角 */
function kneeAngle(p: Pose, s: Side) {
  const { hip, knee, ankle } = p.leg[s];
  return Math.acos(dot(norm(sub(hip, knee)), norm(sub(ankle, knee)))) / DEG;
}

/** 从上往下看，两块板之间空出多少（米），负数就是叠在一起。一块抬过另一块上方 3 厘米以上，不算叠 */
const ALONG = Array.from({ length: 24 }, (_, i) => lerp(-SKI.back, SKI.front, i / 23));
function skiGap(p: Pose) {
  let gap = Infinity;
  if (p.ch.bare) return gap;
  const [L, R] = SIDES.map((s) => ALONG.map((d) => mad(p.ski[s].origin, p.ski[s].frame.fwd, d)));
  L.forEach((a, i) =>
    R.forEach((b, k) => {
      if (Math.abs(a[1] - b[1]) < 0.03) gap = Math.min(gap, Math.hypot(a[0] - b[0], a[2] - b[2]) - skiHalfWidth(ALONG[i]) - skiHalfWidth(ALONG[k]));
    }),
  );
  return gap;
}

describe.each([...right, ...wrong])('$name', ({ motion }) => {
  const all = poses(motion);

  it('两块板不叠在一起，八字的板头之间留得下一个拳头', () => {
    for (const p of all) {
      const open = (p.ch.yawR - p.ch.yawL) / 2 / DEG;
      const down = Math.max(p.ch.liftL, p.ch.liftR) < 0.02;
      expect(skiGap(p)).toBeGreaterThan(down && open > 4 && open < 40 ? 0.06 : 0);
    }
  });

  it('每个关节都有确定的位置', () => {
    for (const p of all) expect(numbers(p).every(Number.isFinite)).toBe(true);
  });

  it('骨长不变', () => {
    for (const p of all)
      for (const s of SIDES) {
        expect(dist(p.leg[s].ankle, p.leg[s].knee)).toBeCloseTo(BODY.shank, 2);
        expect(dist(p.leg[s].knee, p.leg[s].hip)).toBeCloseTo(BODY.thigh, 1);
        expect(dist(p.arm[s].shoulder, p.arm[s].elbow)).toBeCloseTo(BODY.upperArm, 2);
        expect(dist(p.arm[s].elbow, p.arm[s].hand)).toBeCloseTo(BODY.foreArm, 2);
      }
  });

  it('雪鞋锁住小腿：小腿只在板子的前后平面里倾斜', () => {
    for (const p of all)
      for (const s of SIDES) {
        const shank = norm(sub(p.leg[s].knee, p.leg[s].ankle));
        expect(Math.abs(dot(shank, p.ski[s].frame.lat))).toBeLessThan(0.05);
      }
  });

  it('膝盖朝前弯，角度在人能做到的范围内', () => {
    for (const p of all)
      for (const s of SIDES) {
        const a = kneeAngle(p, s);
        expect(a).toBeGreaterThan(55);
        expect(a).toBeLessThanOrEqual(180);
        const { hip, knee, ankle } = p.leg[s];
        const mid: V3 = [(hip[0] + ankle[0]) / 2, (hip[1] + ankle[1]) / 2, (hip[2] + ankle[2]) / 2];
        expect(dot(sub(knee, mid), p.ski[s].frame.fwd)).toBeGreaterThan(-0.03);
      }
  });

  it('板子不穿进雪里，身体不碰雪', () => {
    for (const p of all) {
      // 没穿板的脚，鞋底本来就比板底低 2.5 厘米
      for (const s of SIDES) expect(p.ski[s].origin[1]).toBeGreaterThanOrEqual(p.ch.bare === s ? -0.026 : -1e-6);
      expect(p.pelvis[1]).toBeGreaterThan(0.25);
      expect(p.head[1]).toBeGreaterThan(p.pelvis[1]);
    }
  });

  it('抬起来的板子悬在雪面上，板头板尾都不戳进雪里', () => {
    for (const p of all)
      for (const s of SIDES) {
        // 没穿板的脚没有板头板尾
        if (liftOf(p.ch, s) < 0.05 || p.ch.bare === s) continue;
        const { origin, frame } = p.ski[s];
        // [离靴心多远, 板底在这里翘起多高]
        for (const [at, rise] of [[SKI.front, 0.088], [0.6, 0], [-SKI.back, 0.012]]) {
          const low = origin[1] + frame.fwd[1] * at + frame.up[1] * rise - Math.abs(frame.lat[1]) * SKI.tailHalf;
          expect(low).toBeGreaterThan(-0.02);
        }
      }
  });

  it('板子坐标系保持正交', () => {
    for (const p of all)
      for (const s of SIDES) {
        const { lat, up, fwd } = p.ski[s].frame;
        expect(Math.abs(dot(lat, up))).toBeLessThan(1e-6);
        expect(dot(cross(up, fwd), lat)).toBeCloseTo(1, 5);
      }
  });

  it('踩在雪上的板子贴着雪面：不悬空，也不陷进去', () => {
    for (const p of all)
      for (const s of SIDES) {
        if (p.ch.bare === s || liftOf(p.ch, s) >= 0.02) continue;
        const { origin, frame } = p.ski[s];
        const low = origin[1] - Math.abs(frame.lat[1]) * SKI.waistHalf;
        expect(low).toBeGreaterThanOrEqual(p.ch.air - 1e-6);
        // 没有重量、正要抬的脚，腿伸到头了会先带起来一点
        const idle = s === 'L' ? p.ch.idleL : p.ch.idleR;
        expect(low).toBeLessThan(p.ch.air + 0.021 + 0.04 * idle);
      }
  });

  it('雪痕的前沿就是板子，不会跑到板子前面去', () => {
    let [off, along] = [0, 0];
    for (const p of all)
      for (const s of SIDES) {
        const t = trackPoint(p.ch, s);
        if (!t.a || (s === 'L' ? p.ch.printL : p.ch.printR) >= 0) continue;
        const { origin } = p.ski[s];
        for (const k of [-1, 1]) {
          const corner: V3 = [t.x + (t.px * t.w - t.pz * t.skew) * k - origin[0], 0, t.z + (t.pz * t.w + t.px * t.skew) * k - origin[2]];
          off = Math.max(off, Math.abs(dot(corner, headingLeft(t.yaw))));
          along = Math.max(along, Math.abs(dot(corner, headingFwd(t.yaw))));
        }
      }
    // 离板子的中线不远，也不伸出板头板尾
    expect(off).toBeLessThan(0.16);
    expect(along).toBeLessThan(SKI.back + 0.1);
  });

  it('不跳的时候，总有一只脚踩在雪上', () => {
    for (const p of all) if (p.ch.air < 0.005) expect(Math.min(p.ch.liftL, p.ch.liftR)).toBeLessThan(0.02);
  });

  if (motion.loop === 'cycle')
    it('循环首尾相接', () => {
      const a = motion.at(0);
      const b = motion.at(1);
      // 平板 360 转完一整圈，板子、上身和头都多了 360 度，差的必须正好是同一圈
      const lap = Math.round((b.yawL - a.yawL) / TAU) * TAU;
      if (lap) expect(motion.bends).toBeUndefined();
      for (const k of ['yawL', 'yawR', 'torsoYaw', 'headYaw'] as const) expect(b[k] - lap).toBeCloseTo(a[k], 3);
      for (const k of ['dir', 'edgeL', 'edgeR', 'flex', 'lean', 'loadR', 'stance', 'liftL', 'liftR', 'air'] as const) expect(b[k]).toBeCloseTo(a[k], 3);
      // 走过的路也接得上
      expect(b.x).toBeCloseTo(a.x + motion.drift[0], 3);
      expect(b.z).toBeCloseTo(a.z + motion.drift[1], 3);
    });

  if (motion.bend)
    it('数得清第几个弯：双数是左弯，单数是右弯，一个不漏', () => {
      const N = 480;
      const seen = new Map<number, number>();
      for (let k = 0; k < N; k++) {
        const p = (k + 0.5) / N;
        const { i, q } = motion.bend!(p);
        // 弯里越滑越往后
        if (!(q <= 1 && q >= (seen.get(i) ?? 0))) expect.fail(`滑到 ${p.toFixed(3)}，第 ${i} 个弯的进度不对：${q}`);
        if (!seen.has(i)) expect(i).toBe(seen.size);
        seen.set(i, q);
        if (k % 2 || q < 0.2 || q > 0.8) continue;
        const turning = motion.at(p + 0.002).dir - motion.at(p - 0.002).dir;
        expect(turning * (i % 2 ? -1 : 1)).toBeGreaterThan(0);
      }
      expect(seen.size).toBe(motion.bends);
      for (const q of seen.values()) expect(q).toBeGreaterThan(0.95);
    });
});

const angle = (a: number) => mod(a + Math.PI, TAU) - Math.PI;

describe('一路在变的弯：弯里踩着重量，站多宽、八字多大都不变，等换弯放平了再变', () => {
  const lines = right.filter((x) => x.def.kind === 'line');
  it.each(lines.map((x) => [x.name, x.motion] as const))('%s', (_, m) => {
    const seen = new Map<number, [number, number]>();
    for (let k = 0; k < 480; k++) {
      const { i, q } = m.bend!(k / 480);
      if (q < 0.2 || q > 0.8) continue;
      const c = m.at(k / 480);
      const now: [number, number] = [c.stance, c.yawR - c.yawL];
      const first = seen.get(i) ?? now;
      seen.set(i, first);
      expect(now[0]).toBeCloseTo(first[0], 3);
      expect(now[1]).toBeCloseTo(first[1], 3);
    }
    expect(seen.size).toBe(m.bends);
  });
});

describe('换弯：屈腿、放平、跳起，都对准身体真正越过板子的那一刻', () => {
  const links = right.flatMap((x) => (x.def.kind === 'turns' ? [{ ...x, s: { ...TURN, ...x.def.spec } }] : []));
  /** 从右弯换到左弯，板子从右刃滚到左刃的那一刻 */
  const rolled = (m: Motion) => {
    const edge = (p: number) => {
      const { L, R } = solvePose(sampleMotion(m, p + 1)).ski;
      return L.edge + R.edge;
    };
    let p = -0.1;
    while (edge(p) < 0) p += 0.004;
    return p;
  };
  const head = (m: Motion, p: number) => solvePose(sampleMotion(m, p + 1)).head[1];

  const low = links.filter((x) => x.s.flexT - x.s.flexA >= 0.2);
  it('屈腿换弯、大弯和小弯刻滑都在里面', () => expect(low.length).toBeGreaterThan(3));
  it.each(low.map((x) => [x.name, x.motion] as const))('%s：换弯那一下，头不比弯中高，从头到尾也不起伏', (_, m) => {
    const all = poses(m).map((p) => p.head[1]);
    const cross = rolled(m);
    expect(head(m, cross)).toBeLessThan(head(m, cross + 0.25) + 0.02);
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(0.12);
  });

  const beats = links.filter((x) => x.s.hold > 0);
  it.each(beats.map((x) => [x.name, x.motion, x.s.hold] as const))('%s：喊“平”的时候，板子真的是平的', (_, m, hold) => {
    for (let k = 0; k <= 12; k++) {
      const { L, R } = solvePose(sampleMotion(m, (hold * k) / 100)).ski;
      expect(Math.max(Math.abs(L.edge), Math.abs(R.edge)) / DEG).toBeLessThan(3);
    }
  });

  const jumpers = links.filter((x) => x.s.hop && x.s.hop.at === undefined);
  it('换弯时跳的动作在里面', () => expect(jumpers.length).toBeGreaterThan(2));
  it.each(jumpers.map((x) => [x.name, x.motion] as const))('%s：跳到最高的时候，身体正好在板子上方', (_, m) => {
    const top = PHASES.map((p) => sampleMotion(m, p)).reduce((a, b) => (b.air > a.air ? b : a));
    expect(top.air).toBeGreaterThan(0.04);
    expect(Math.abs(top.lean) / DEG).toBeLessThan(6);
  });
});

describe('发亮的腿、图钉、立刃的扇形，指的都是讲到的那一边', () => {
  const links = right.filter((x) => x.motion.bend);
  it.each(links.map((x) => [x.name, x.motion, x.def] as const))('%s：外脚跟着第几个弯走，一换弯就换过去', (_, m, def) => {
    /** 提前换脚：弯还没开始，旧外脚就抬起来了 */
    const early = 'inside' in def.spec ? Math.min(0, def.spec.inside?.from ?? 0) : 0;
    for (const p of PHASES) {
      const { i, q } = m.bend!(p);
      // 两个弯之间横着滑的时候，外脚还是山下撑着的那只
      const wait = q < 1e-6 && m.bend!(p + 0.002).q === 0;
      if (q < 1e-6 && !wait) continue;
      const pose = solvePose(sampleMotion(m, p));
      const { bare } = pose.ch;
      // 只穿一只板、提前换好脚的时候，说的是站着的那只
      const stood: Side = pose.ch.loadR > 0.5 ? 'R' : 'L';
      const want: Side = bare || q > 1 + early ? stood : wait ? lowerOf(pose) : i % 2 ? 'L' : 'R';
      expect(footOf(pose, 'outside')).toBe(want);
      expect(footOf(pose, 'inside')).toBe(want === 'L' ? 'R' : 'L');
    }
  });
});

describe('只穿一只板：没穿板的脚收在旁边，刚刚离雪', () => {
  const one = right.filter((x) => x.def.kind !== 'clip' && x.motion.at(0).bare);
  it('在里面', () => expect(one.length).toBeGreaterThan(0));
  it.each(one.map((x) => [x.name, x.motion] as const))('%s', (_, m) => {
    for (const p of poses(m)) {
      const { origin, frame } = p.ski[p.ch.bare!];
      const sole = Math.min(...[-0.13, 0.13].map((d) => mad(origin, frame.fwd, d)[1]));
      expect(sole).toBeGreaterThan(0.03);
      expect(sole).toBeLessThan(0.1);
      expect(dist(p.leg.L.ankle, p.leg.R.ankle)).toBeLessThan(0.3);
      expect(dist(p.leg.L.knee, p.leg.R.knee)).toBeGreaterThan(0.14);
    }
  });
});

describe('要抬脚，重量先移走', () => {
  const lifted = right.filter((x) => poses(x.motion).some((p) => p.ch.liftL > 0.01 || p.ch.liftR > 0.01));
  it.each(lifted.map((x) => [x.name, x.motion] as const))('%s：脚离雪以后，那只脚上不到一成重量', (_, m) => {
    for (const { ch } of poses(m)) {
      if (ch.air) continue;
      if (ch.liftL > 0.01) expect(1 - ch.loadR).toBeLessThan(0.1);
      if (ch.liftR > 0.01) expect(ch.loadR).toBeLessThan(0.1);
    }
  });
});

describe('弯里骨盆是平的：角度从胯里折出来，内侧的胯不往下掉', () => {
  /** 内侧的胯比外侧低多少度；抬着的那只脚，胯该跟着提一点 */
  const drop = (p: Pose) => {
    const [inner, outer]: Side[] = p.ch.lean > 0 ? ['L', 'R'] : ['R', 'L'];
    return { up: liftOf(p.ch, inner) > 0.05, low: Math.asin((p.leg[outer].hip[1] - p.leg[inner].hip[1]) / (2 * BODY.hipHalf)) / DEG };
  };
  const bends = right.filter((x) => x.def.kind !== 'clip');
  it.each(bends.map((x) => [x.name, x.motion] as const))('%s', (_, m) => {
    for (const p of poses(m)) {
      const lean = Math.abs(p.ch.lean) / DEG;
      if (lean < 10) continue;
      const { up, low } = drop(p);
      if (up) expect(low).toBeLessThan(-1);
      // 倾到四十度以上，大腿张不了那么开，骨盆才跟着歪一点
      else expect(low).toBeLessThan(6 + Math.max(0, lean - 40) * 0.5);
    }
  });
  it('整个人倒进弯里的错误动作，骨盆照样跟着歪', () => {
    const plank = wrong.filter((x) => /倒进弯里|往弯里倒/.test(x.name) && x.def.kind === 'turns');
    expect(plank.length).toBeGreaterThan(3);
    for (const { motion } of plank) expect(Math.max(...poses(motion).map((p) => drop(p).low))).toBeGreaterThan(15);
  });
});

/** 杖穿进裤腿多深（米）。腿有多粗，按画出来的算 */
function poleInLeg(p: Pose): number {
  let deep = 0;
  for (const { poleGrip, poleTip } of SIDES.map((s) => p.arm[s]))
    for (const { hip, knee, ankle } of SIDES.map((s) => p.leg[s]))
      for (const [a, b, ra, rb] of [[ankle, knee, 0.06, 0.068], [knee, hip, 0.068, 0.088]] as const) {
        const ab = sub(b, a);
        for (let k = 0.05; k < 1; k += 0.05) {
          const q = mad(poleGrip, sub(poleTip, poleGrip), k);
          const t = Math.min(1, Math.max(0, dot(sub(q, a), ab) / dot(ab, ab)));
          deep = Math.max(deep, lerp(ra, rb, t) - dist(q, mad(a, ab, t)));
        }
      }
  return deep;
}

const FRAME = 1 / 30;
describe.each([...right, ...wrong])('一帧一帧地看，$name', ({ motion: m, def, good }) => {
  const n = Math.ceil(m.T / FRAME) - 1;
  const shot = (i: number) => solvePose(sampleMotion(m, (i * FRAME) / m.T));
  let all: Pose[] = [];
  let steps: (readonly [Pose, Pose])[] = [];
  // 每个动作看完就放掉，不把几百个动作的画面全堆在内存里
  beforeAll(() => {
    all = Array.from({ length: n + 1 }, (_, i) => shot(i));
    steps = all.slice(1).map((b, i) => [all[i], b] as const);
  });
  afterAll(() => {
    [all, steps] = [[], []];
  });

  it('全身不会忽然弹一下：除了起跳和落地，胯的快慢在 1/60 秒里最多变 1 厘米', () => {
    const hip = ({ ch, pelvis }: Pose): V3 => sub(pelvis, [ch.x, ch.air, ch.z]);
    const jolt = (a: Pose, b: Pose, c: Pose) => dist(sub(hip(c), hip(b)), sub(hip(b), hip(a)));
    for (let i = 1; i < n; i++) {
      // 起跳前、落地后的一刹那，人就是要猛地一蹬、一缓
      if (all.slice(Math.max(0, i - 4), i + 5).some((p) => p.ch.air)) continue;
      // 先隔一帧粗看，不太对劲的地方再细看
      if (jolt(all[i - 1], all[i], all[i + 1]) < 0.01) continue;
      const [a, c] = [shot(i - 0.5), shot(i + 0.5)];
      expect(jolt(all[i - 1], a, all[i])).toBeLessThan(0.01);
      expect(jolt(a, all[i], c)).toBeLessThan(0.01);
      expect(jolt(all[i], c, all[i + 1])).toBeLessThan(0.01);
    }
  });
  if (!good) return;

  it('抬脚、放脚的时候，膝盖不往旁边跳', () => {
    // 膝盖在靴子的哪一边、偏出多少
    const aside = (p: Pose, s: Side) => dot(sub(p.leg[s].knee, p.leg[s].ankle), headingLeft(p.yaw));
    // 滑冰步、踏步，腿本来就要快快地换
    const most = 'steps' in def.spec && def.spec.steps ? 0.09 : 0.05;
    // 跳转时人在空中转过去，两条腿一起换边，不算
    const jumps = steps.flatMap(([a, b]) => (a.ch.air || b.ch.air ? [] : SIDES.map((s) => Math.abs(aside(b, s) - aside(a, s)))));
    expect(Math.max(...jumps)).toBeLessThan(most);
  });

  if ('plant' in def.spec && def.spec.plant && def.spec.arms !== 'double')
    it('点完杖，图钉还跟着那只手，等它松开雪、往前收回来，才换到另一只手', () => {
      const swaps = steps.filter(([a, b]) => handOf(a) !== handOf(b));
      expect(swaps.length).toBe(m.bends);
      for (const [a, b] of swaps) {
        const was = handOf(a) === 'L' ? b.ch.armL : b.ch.armR;
        expect(was.pin).toBe(0);
        expect(was.busy ?? 0).toBeLessThan(0.1);
      }
    });

  it('踩着雪的腿总留着一点弯，不会伸到锁死', () => {
    const bent = all.flatMap((p) => SIDES.filter((s) => !p.ch.air && (s === 'L' ? p.ch.idleL : p.ch.idleR) < 0.1).map((s) => kneeAngle(p, s)));
    expect(Math.max(...bent)).toBeLessThan(162);
  });

  if (m.poles && m.at(0).armL.pole.mode !== 'bar')
    it('杖点下去就钉在雪上，收回来不翻跟头，不穿过腿', () => {
      // 坐在雪上站起来的那一段，杖本来就压在腿下面
      const cut = all.filter((p) => p.pelvis[1] > 0.4 && poleInLeg(p) > 0.01).length;
      expect(cut / all.length).toBeLessThan(0.03);
      for (const s of SIDES) {
        const pin = (i: number) => (s === 'L' ? all[i].ch.armL : all[i].ch.armR).pin;
        const tip = (i: number) => all[i].arm[s].poleTip;
        const own = (i: number) => sub(tip(i), [all[i].ch.x, 0, all[i].ch.z]);
        for (let i = 1; i <= n; i++) {
          // 杖尖相对人，一帧里最多走这么远。以前翻身的时候，一帧走一米多
          if (dist(own(i), own(i - 1)) >= 0.36) expect.fail(`第 ${i} 帧，${s} 杖尖一下走了 ${dist(own(i), own(i - 1)).toFixed(2)} 米`);
          // 刚碰到雪的那一小会儿，杖尖在雪上一动不动
          if (i > 3 && pin(i) === 1 && pin(i - 1) === 1 && pin(i - 3) < 1 && all[i].ch.air === 0) expect(dist(tip(i), tip(i - 1))).toBeLessThan(0.05);
        }
      }
    });
});

describe('倒着滑，眼睛看得到山下', () => {
  const back = right.filter(({ motion }) => PHASES.every((p) => Math.cos(motion.at(p).yawL) < -0.8) && motion.at(0.3).speed > 0);
  it('倒滑八字在里面', () => expect(back.length).toBeGreaterThan(1));
  // 脖子最多再转八十度，剩下的靠眼睛斜着看
  it.each(back.map((x) => [x.name, x.motion] as const))('%s', (_, m) => {
    for (const p of PHASES) {
      const c = m.at(p);
      expect(Math.abs(angle(c.headYaw - c.dir)) / DEG).toBeLessThan(60);
      expect(Math.abs(angle(c.headYaw - c.torsoYaw)) / DEG).toBeLessThan(80);
    }
  });
});

describe('正面真的是正面：上身从头到尾不朝山下的动作，都写明了朝哪', () => {
  // 转圈的动作哪边都朝过，没有正面
  const facing = right.flatMap(({ name, motion }) => {
    let [x, z] = [0, 0];
    for (const p of PHASES) {
      const { torsoYaw } = motion.at(p);
      [x, z] = [x + Math.sin(torsoYaw) / PHASES.length, z + Math.cos(torsoYaw) / PHASES.length];
    }
    return Math.hypot(x, z) > 0.5 ? [[name, motion, Math.atan2(x, z)] as const] : [];
  });
  it('只有转圈的不算', () => expect(right.length - facing.length).toBeLessThanOrEqual(3));
  it.each(facing)('%s', (_, m, body) => expect(Math.abs(angle(body - (m.face ?? 0) * DEG)) / DEG).toBeLessThan(60));
});

/** 一只脚在雪面上的位置（没算抬脚时腿够不着的那一点收回） */
function footAt(c: Channels, s: Side): [number, number] {
  const yaw = (c.yawL + c.yawR) / 2;
  const [l, f] = [headingLeft(yaw), headingFwd(yaw)];
  const half = (s === 'L' ? 0.5 : -0.5) * c.stance;
  const lead = s === 'L' ? c.leadL : c.leadR;
  return [c.x + l[0] * half + f[0] * lead, c.z + l[2] * half + f[2] * lead];
}

describe('一步一步迈：脚不会瞬移，踩住的脚不会打滑', () => {
  const stepping = [...right, ...wrong].filter(({ def, motion }) => def.kind === 'clip' && (def.spec.steps || def.spec.yawL !== undefined || motion.prints));
  it('侧踏步、八字爬坡、原地转向、滑冰步、葫芦步都在里面', () => expect(stepping.length).toBeGreaterThan(15));
  /** 写明了刃咬不住的错误动作，往下溜得最快的时候每秒几米。别的都是 0 */
  const slipOf = ({ def }: Case) => (def.kind === 'clip' && Array.isArray(def.spec.slip) ? Math.max(...def.spec.slip.map(([, v]) => v)) : 0);
  it.each(stepping.map((c) => [c.name, c.motion, slipOf(c)] as const))('%s', (_, m, slip) => {
    const N = 960;
    const dt = m.T / N;
    for (const s of SIDES) {
      let last = sampleMotion(m, 0);
      let stamp: [number, number] | null = null;
      for (let i = 1; i <= (m.loop === 'cycle' ? N + 20 : N - 1); i++) {
        const now = sampleMotion(m, i / N);
        const [a, b] = [footAt(last, s), footAt(now, s)];
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const v = Math.hypot(dx, dz) / dt;
        // 迈步最快也就每秒四五米；滑着迈，再加上滑行的速度
        expect(v).toBeLessThan(Math.abs(now.speed) + 5);
        const down = Math.max(liftOf(last, s), liftOf(now, s)) < 1e-6;
        if (!down) stamp = null;
        else if (m.prints) {
          // 踩住的脚钉在原处，前后差不到两毫米
          stamp ??= a;
          expect(Math.hypot(b[0] - stamp[0], b[1] - stamp[1])).toBeLessThan(0.002);
        } else {
          // 踩着的板子顺着板头往前滑，不往旁边漂
          const yaw = s === 'L' ? now.yawL : now.yawR;
          const [fwd, side] = [headingFwd(yaw), headingLeft(yaw)];
          expect(Math.abs(dx * side[0] + dz * side[2]) / dt).toBeLessThan(0.08 + slip);
          expect((dx * fwd[0] + dz * fwd[2]) / dt).toBeCloseTo(now.speed / Math.cos(yaw - now.dir), 0);
        }
        last = now;
      }
    }
  });
});

/** 合力作用线落在雪面上的位置，离承重点有多远（侧向，米） */
function offBalance(m: Motion, p: number) {
  // 一趟十几秒的动作，前后还是只看百分之几秒
  const h = Math.min(0.004, 0.03 / m.T);
  const once = m.loop === 'once';
  const lo = once ? Math.max(0, p - h) : p - h;
  const hi = once ? Math.min(0.999, p + h) : p + h;
  const vel = (q: number): V3 => {
    const c = sampleMotion(m, q);
    const f = headingFwd(c.dir);
    return [f[0] * c.speed, 0, f[2] * c.speed];
  };
  const a = vel(lo);
  const b = vel(hi);
  const dt = (hi - lo) * m.T;
  const th = m.slope * DEG;
  const F: V3 = [(b[0] - a[0]) / dt, 9.81 * Math.cos(th), (b[2] - a[2]) / dt - 9.81 * Math.sin(th)];
  const pose = solvePose(sampleMotion(m, p));
  const k = pose.com[1] / F[1];
  const z: V3 = [pose.com[0] - F[0] * k, 0, pose.com[2] - F[2] * k];
  return dot(headingLeft(pose.yaw), sub(z, pose.support));
}

describe('站得住：连续弯的合力始终穿过承重脚', () => {
  // 踏步时重量在两脚之间倒换，留平板时板子给不出侧向力，腾空时没有支撑：这三种不算
  const steady = right.filter(({ name, def }) => {
    if (def.kind === 'clip' || name.startsWith('首页')) return false;
    const specs = [def.spec, ...(def.kind === 'line' ? def.seq : [])];
    return !specs.some((s) => s.steps || s.hold || s.hop);
  });
  it('大小快慢一路在变的弯也在里面', () => expect(steady.filter((x) => x.def.kind === 'line').length).toBeGreaterThan(5));
  it.each(steady.map((x) => [x.name, x.motion] as const))('%s', (_, m) => {
    for (const p of PHASES) expect(Math.abs(offBalance(m, p))).toBeLessThan(0.06);
  });
});

describe('路线也错了的错误动作', () => {
  it.each(ALL.flatMap((d) => d.mistakes.flatMap((m, i) => (m.reroute ? [[`${d.title}，${m.name}`, d, i] as const] : []))))('%s：走的路真的不一样', (_, d, i) => {
    const [a, b] = [drillMotion(d), mistakeMotion(d, i)];
    // 原地踏步的，一圈挪不了多少，看连着做十秒
    const far = PHASES.map((p) => (a.at(0).speed ? p : (p * 10) / a.T));
    const apart = far.map((p) => [sampleMotion(a, p), sampleMotion(b, p)]).map(([u, v]) => Math.hypot(u.x - v.x, u.z - v.z));
    expect(Math.max(...apart)).toBeGreaterThan(1);
  });
});

describe('对错对比在同一条路线上', () => {
  it.each(ALL.flatMap((d) => d.mistakes.flatMap((m, i) => (m.reroute ? [] : [[`${d.title}，${m.name}`, d, i] as const]))))('%s', (_, d, i) => {
    const a = drillMotion(d);
    const b = mistakeMotion(d, i);
    expect(b.T).toBe(a.T);
    expect(b.slope).toBe(a.slope);
    for (const p of PHASES) {
      const u = a.at(p);
      const v = b.at(p);
      expect(v.x).toBeCloseTo(u.x, 6);
      expect(v.z).toBeCloseTo(u.z, 6);
      expect(v.dir).toBeCloseTo(u.dir, 6);
    }
  });
});
