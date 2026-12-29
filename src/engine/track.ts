/** 雪痕：由动作直接算出来，不依赖 three.js，图标、时间轴和 3D 雪面共用 */
import { SKI } from './body';
import { headingFwd, headingLeft, mod } from './math';
import type { Motion } from './motion';
import type { Channels } from './pose';

export interface TrackPoint {
  x: number;
  z: number;
  /** 与行进方向垂直的单位向量 */
  px: number;
  pz: number;
  /** 半宽（米） */
  w: number;
  /** 0..1 深浅 */
  a: number;
}

/** 一块板在某一瞬间压出的痕迹：顺着走是细线，横着走是宽带 */
export function trackPoint(c: Channels, side: 'L' | 'R'): TrackPoint {
  const isL = side === 'L';
  const pairYaw = (c.yawL + c.yawR) / 2;
  const l = headingLeft(pairYaw);
  const f = headingFwd(pairYaw);
  const half = (isL ? 1 : -1) * c.stance * 0.5;
  const lead = isL ? c.leadL : c.leadR;
  const yaw = isL ? c.yawL : c.yawR;
  const lift = isL ? c.liftL : c.liftR;
  const load = isL ? 1 - c.loadR : c.loadR;
  const edge = isL ? c.edgeL : c.edgeR;
  const perp = headingLeft(c.dir);
  const slip = Math.abs(Math.sin(yaw - c.dir));
  const eOff = Math.sin(edge) * SKI.waistHalf;
  const w = 0.5 * 1.5 * slip + 0.026 + 0.012 * Math.abs(Math.sin(edge));
  const tail = pitchTail(c, isL);
  const on = lift > 0.02 ? 0 : 1;
  return {
    x: c.x + l[0] * (half + eOff) + f[0] * lead,
    z: c.z + l[2] * (half + eOff) + f[2] * lead,
    px: perp[0],
    pz: perp[2],
    w: tail ? 0.02 : w,
    a: on * (0.42 + 0.58 * load) * (slip > 0.06 ? 0.62 - 0.3 * Math.min(1, slip) : 1),
  };
}
const pitchTail = (c: Channels, isL: boolean) => (isL ? c.pitchL : c.pitchR) > 0.02;

/** 预先算好一个循环的轨迹，拖动时间轴时只查表 */
export class TrackTable {
  static readonly N = 240;
  readonly L: TrackPoint[] = [];
  readonly R: TrackPoint[] = [];
  constructor(readonly motion: Motion) {
    for (let i = 0; i <= TrackTable.N; i++) {
      const c = motion.at(i / TrackTable.N);
      this.L.push(trackPoint(c, 'L'));
      this.R.push(trackPoint(c, 'R'));
    }
  }
  collect(u: number, side: 'L' | 'R', now: Channels, cycles = 1.7): TrackPoint[] {
    const src = side === 'L' ? this.L : this.R;
    const N = TrackTable.N;
    const out: TrackPoint[] = [];
    if (this.motion.loop === 'once') {
      const e = Math.floor((u - Math.floor(u)) * N);
      for (let i = 0; i <= e; i++) out.push(src[i]);
    } else {
      const end = Math.floor(u * N);
      const start = Math.floor((u - cycles) * N);
      const [dx, dz] = this.motion.drift;
      for (let j = start; j <= end; j++) {
        const k = Math.floor(j / N);
        const p = src[mod(j, N)];
        out.push({ ...p, x: p.x + dx * k, z: p.z + dz * k });
      }
    }
    out.push(trackPoint(now, side));
    return out;
  }
}
