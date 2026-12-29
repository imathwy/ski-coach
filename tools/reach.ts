/** 手摸外靴：手离靴筒外沿还有多远 */
import { drillById, drillMotion } from '../src/content/index';
import { len, sub, toWorld } from '../src/engine/math';
import { solvePose } from '../src/engine/pose';
const m = drillMotion(drillById('boot-touch')!);
for (const p of [0.15, 0.2, 0.25, 0.3, 0.35, 0.75]) {
  const pose = solvePose(m.at(p));
  const s = p < 0.5 ? 'R' : 'L';
  const sg = s === 'L' ? 1 : -1;
  const boot = toWorld(pose.ski[s].origin, pose.ski[s].frame, sg * 0.1, 0.3, 0.02);
  console.log(p, '离靴筒', (len(sub(pose.arm[s].hand, boot)) * 100).toFixed(1), 'cm', '髋高', pose.pelvis[1].toFixed(2));
}
