import { describe, expect, it } from 'vitest';
import { DRILLS, STAGES, drillMotion, mistakeMotion, runMotion } from '../src/content';
import { BODY, SKI } from '../src/engine/body';
import { DEG, V3, cross, dist, dot, headingFwd, headingLeft, norm, sub } from '../src/engine/math';
import { Motion, sampleMotion, turns } from '../src/engine/motion';
import { Pose, Side, solvePose } from '../src/engine/pose';

const SIDES: Side[] = ['L', 'R'];
const PHASES = Array.from({ length: 48 }, (_, i) => i / 48);

interface Case {
  name: string;
  motion: Motion;
}
const right: Case[] = [
  ...STAGES.map((s) => ({ name: `首页 ${s.name}`, motion: turns(s.demo) })),
  ...DRILLS.map((d) => ({ name: d.title, motion: drillMotion(d) })),
  ...DRILLS.flatMap((d) => d.runs.flatMap((r, i) => (runMotion(d, i) === drillMotion(d) ? [] : [{ name: `${d.title}，${r.focus}`, motion: runMotion(d, i) }]))),
];
const wrong: Case[] = DRILLS.flatMap((d) => d.mistakes.map((m, i) => ({ name: `${d.title}，${m.name}`, motion: mistakeMotion(d, i) })));

const poses = (m: Motion) => PHASES.map((p) => solvePose(sampleMotion(m, p)));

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

describe.each([...right, ...wrong])('$name', ({ motion }) => {
  const all = poses(motion);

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
        expect(dot(sub(knee, mid), p.ski[s].frame.fwd)).toBeGreaterThan(-0.02);
      }
  });

  it('板子不穿进雪里，身体不碰雪', () => {
    for (const p of all) {
      for (const s of SIDES) expect(p.ski[s].origin[1]).toBeGreaterThanOrEqual(-1e-6);
      expect(p.pelvis[1]).toBeGreaterThan(0.25);
      expect(p.head[1]).toBeGreaterThan(p.pelvis[1]);
    }
  });

  it('抬起来的板子悬在雪面上，板头板尾都不戳进雪里', () => {
    for (const p of all)
      for (const s of SIDES) {
        if ((s === 'L' ? p.ch.liftL : p.ch.liftR) < 0.05) continue;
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

  if (motion.loop === 'cycle')
    it('循环首尾相接', () => {
      const a = motion.at(0);
      const b = motion.at(1);
      for (const k of ['dir', 'yawL', 'yawR', 'edgeL', 'edgeR', 'flex', 'torsoYaw', 'lean', 'loadR'] as const) expect(b[k]).toBeCloseTo(a[k], 3);
    });
});

/** 合力作用线落在雪面上的位置，离承重点有多远（侧向，米） */
function offBalance(m: Motion, p: number) {
  const h = 0.004;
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
  const steady = DRILLS.flatMap((d) => {
    if (d.motion.kind !== 'turns' || d.motion.spec.steps) return [];
    const { spec } = d.motion;
    const all = [{ name: d.title, spec, motion: drillMotion(d) }, ...d.runs.flatMap((r, i) => (r.demo?.turn ? [{ name: `${d.title}，${r.focus}`, spec: { ...spec, ...r.demo.turn }, motion: runMotion(d, i) }] : []))];
    return all.filter((x) => !x.spec.hold);
  });
  it.each(steady.map((x) => [x.name, x.motion] as const))('%s', (_, m) => {
    for (const p of PHASES) expect(Math.abs(offBalance(m, p))).toBeLessThan(0.06);
  });
});

describe('对错对比在同一条路线上', () => {
  it.each(DRILLS.flatMap((d) => d.mistakes.map((m, i) => [`${d.title}，${m.name}`, d, i] as const)))('%s', (_, d, i) => {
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
