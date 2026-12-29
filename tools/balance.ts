/** 平衡核对：合力作用线在雪面上的落点（ZMP）应该落在两脚之间，靠近承重脚。node tools/run-ts.mjs tools/balance.ts [练习…] */
import { ALL, drillMotion, STAGES } from '../src/content/index';
import { DEG, dot, headingFwd, headingLeft, sub, V3 } from '../src/engine/math';
import { Motion, sampleMotion, turns } from '../src/engine/motion';
import { solvePose } from '../src/engine/pose';

const G = 9.81;
export function balance(m: Motion, p: number) {
  const h = Math.min(0.004, 0.03 / m.T);
  const vel = (q: number): V3 => {
    const c = sampleMotion(m, q);
    const f = headingFwd(c.dir);
    return [f[0] * c.speed, 0, f[2] * c.speed];
  };
  const once = m.loop === 'once';
  const a0 = once ? Math.max(0, p - h) : p - h;
  const a1 = once ? Math.min(0.999, p + h) : p + h;
  const va = vel(a0), vb = vel(a1);
  const dt = (a1 - a0) * m.T;
  const acc: V3 = [(vb[0] - va[0]) / dt, 0, (vb[2] - va[2]) / dt];
  const th = m.slope * DEG;
  // 雪面对人的力（单位质量）= a - g
  const F: V3 = [acc[0], G * Math.cos(th), acc[2] - G * Math.sin(th)];
  const pose = solvePose(sampleMotion(m, p));
  const k = pose.com[1] / F[1];
  const z: V3 = [pose.com[0] - F[0] * k, 0, pose.com[2] - F[2] * k];
  const l = headingLeft(pose.yaw), f = headingFwd(pose.yaw);
  const d = sub(z, pose.support);
  const lat = (s: 'L' | 'R') => dot(l, sub(pose.leg[s].ankle, pose.support));
  const zl = dot(l, d);
  const L = lat('L'), R = lat('R');
  return { lat: zl, fore: dot(f, d), loadR: (zl - L) / (R - L), want: pose.ch.loadR, pose, lean: Math.atan(dot(l, sub(pose.com, pose.support)) / pose.com[1]) / DEG, edgeL: pose.ski.L.edge / DEG, edgeR: pose.ski.R.edge / DEG };
}
if (process.argv[1]?.endsWith('balance.ts') || process.env.PRINT) {
  const row = (n: string, m: Motion, ps: number[]) =>
    console.log(n.padEnd(16), ps.map((p) => { const b = balance(m, p); return `${p.toFixed(2)} 侧${(b.lat * 100).toFixed(0).padStart(4)}cm 前后${(b.fore * 100).toFixed(0).padStart(4)} R${b.loadR.toFixed(2)}/${b.want.toFixed(2)} 倾${b.lean.toFixed(0)} e${b.edgeL.toFixed(0)}/${b.edgeR.toFixed(0)}`; }).join(' | '));
  const ids = process.argv.slice(3);
  // 弯一路在变的，每个弯都看弯中那一刻
  const mids = (m: Motion) => Array.from({ length: 400 }, (_, i) => i / 400).filter((p, i, a) => m.bend!(p).q >= 0.5 && (i === 0 || m.bend!(a[i - 1]).q < 0.5));
  if (!ids.length) for (const s of STAGES) row('S:' + s.id, turns(s.demo), [0.125, 0.25, 0.375]);
  for (const d of ALL.filter((x) => !ids.length || ids.includes(x.id))) {
    const m = drillMotion(d);
    row(d.id, m, d.motion.kind === 'turns' ? [0.125, 0.25, 0.375] : d.motion.kind === 'line' ? mids(m) : [0.15, 0.4, 0.65, 0.85]);
  }
}
