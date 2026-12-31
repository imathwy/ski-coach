/** 雪痕：由动作直接算出来，不依赖 three.js，图标、时间轴和 3D 雪面共用 */
import { SKI } from './body';
import { clamp, fract, headingFwd, headingLeft, mod } from './math';
import type { Motion } from './motion';
import type { Channels } from './pose';

export interface TrackPoint {
  x: number;
  z: number;
  /** 与行进方向垂直的单位向量，指向左 */
  px: number;
  pz: number;
  /** 半宽（米） */
  w: number;
  /** 0..1 深浅，0 = 板子没碰到雪 */
  a: number;
  /** 左右两边前后错开多少：板子斜着刮，一边在前一边在后；正横着刮，两边齐平。痕迹的前沿就是板子本身 */
  skew: number;
  /** 推到边上的雪堆有多宽：正数堆在左边，负数堆在右边 */
  berm: number;
  /** 0..1 扬起多少雪 */
  spray: number;
  v: number;
  dir: number;
  yaw: number;
  /** 比上一个取样点，痕迹的边挪了多远（米） */
  step: number;
}

/** 板头、板尾的触雪点离靴心多远 */
const REACH = 0.66;
/** 站住不滑时，板子印出来多宽 */
const PRINT = 0.1;

/** 一块板在某一瞬间压出的痕迹：顺着走是细线，横着走是宽带 */
export function trackPoint(c: Channels, side: 'L' | 'R'): TrackPoint {
  const isL = side === 'L';
  const pairYaw = (c.yawL + c.yawR) / 2;
  const l = headingLeft(pairYaw);
  const f = headingFwd(pairYaw);
  const half = (isL ? 1 : -1) * c.stance * 0.5;
  const lead = isL ? c.leadL : c.leadR;
  const yaw = isL ? c.yawL : c.yawR;
  const dir = isL ? c.dirL : c.dirR;
  const lift = isL ? c.liftL : c.liftR;
  const load = isL ? 1 - c.loadR : c.loadR;
  const print = isL ? c.printL : c.printR;
  const edge = isL ? c.edgeL : c.edgeR;
  const tipOnly = (isL ? c.pitchL : c.pitchR) > 0.02;
  const perp = headingLeft(dir);
  const off = Math.sin(yaw - dir);
  const slip = Math.abs(off);
  const tilt = Math.abs(Math.sin(edge));
  const eOff = Math.sin(edge) * SKI.waistHalf;
  const on = lift > 0.02 || c.air > 0.01 || c.bare === side ? 0 : 1;
  const x = c.x + l[0] * (half + eOff) + f[0] * lead;
  const z = c.z + l[2] * (half + eOff) + f[2] * lead;
  if (print >= 0) {
    // 踩住不动：印下来的是一整条板子。踩着的这段时间里，从板子这一边描到那一边
    const [along, over] = [headingFwd(yaw), headingLeft(yaw)];
    const k = (print - 0.5) * PRINT;
    return { x: x + over[0] * k, z: z + over[2] * k, px: along[0], pz: along[2], w: 0.76, a: on * 0.9, skew: 0, berm: 0, spray: 0, v: 0, dir, yaw, step: 0 };
  }
  return {
    x,
    z,
    px: perp[0],
    pz: perp[2],
    w: tipOnly ? 0.02 : 0.75 * slip + 0.026 + 0.012 * tilt,
    a: on * (0.45 + 0.55 * load),
    // 只有板头点着雪，就是一道细线，没有前后之分
    skew: tipOnly ? 0 : (REACH * Math.cos(yaw - dir) * off) / Math.hypot(off, 0.06),
    // 板子往哪边立，雪就往另一边推
    berm: -Math.sign(edge) * (0.012 + 0.075 * slip * load),
    spray: on * clamp(load * (((0.9 * slip * c.speed) / 3) * (0.3 + 2 * tilt) + 0.35 * tilt * (c.speed / 8) ** 2), 0, 1),
    v: c.speed,
    dir,
    yaw,
    step: 0,
  };
}

/** 接在 last 后面：量一量痕迹的边挪了多远。原地拧板时人没走，板头板尾照样扫出去一片 */
export function follow(p: TrackPoint, last?: TrackPoint): TrackPoint {
  if (last) p.step = Math.hypot(p.x - last.x, p.z - last.z) + REACH * Math.abs(p.yaw - last.yaw);
  return p;
}

/** 预先算好一个循环的轨迹，拖动时间轴时只查表 */
export class TrackTable {
  static readonly N = 240;
  readonly L: TrackPoint[] = [];
  readonly R: TrackPoint[] = [];
  constructor(readonly motion: Motion) {
    for (let i = 0; i <= TrackTable.N; i++) {
      const c = motion.at(i / TrackTable.N);
      this.L.push(follow(trackPoint(c, 'L'), this.L[i - 1]));
      this.R.push(follow(trackPoint(c, 'R'), this.R[i - 1]));
    }
    // 循环动作里，第一个点接在最后一个点后面
    this.L[0].step = this.L[TrackTable.N].step;
    this.R[0].step = this.R[TrackTable.N].step;
  }

  /** 身后留多长的痕迹：从第几个取样点到第几个 */
  span(u: number, cycles = 1.7): [from: number, to: number] {
    const N = TrackTable.N;
    return this.motion.loop === 'once' ? [0, fract(u) * N] : [(u - cycles) * N, u * N];
  }

  /** 从旧到新，走一遍身后留下的痕迹。dx、dz 是前几个循环已经走掉的位移，j 是取样点的序号，此刻的那一点没有序号 */
  walk(u: number, side: 'L' | 'R', now: Channels, visit: (p: TrackPoint, dx: number, dz: number, j?: number) => void) {
    const src = this[side];
    const N = TrackTable.N;
    const [from, to] = this.span(u);
    const [dx, dz] = this.motion.loop === 'once' ? [0, 0] : this.motion.drift;
    for (let j = Math.ceil(from); j <= to; j++) {
      const k = Math.floor(j / N);
      visit(src[mod(j, N)], dx * k, dz * k, j);
    }
    visit(trackPoint(now, side), 0, 0);
  }

  /** 某个过去时刻的痕迹。单段动作里，开始以前什么都没有 */
  past(u: number, now: number, side: 'L' | 'R', visit: (p: TrackPoint, dx: number, dz: number) => void) {
    const N = TrackTable.N;
    if (this.motion.loop === 'once') {
      if (u >= Math.floor(now)) visit(this[side][Math.floor((u - Math.floor(now)) * N)], 0, 0);
      return;
    }
    const k = Math.floor(u);
    const [dx, dz] = this.motion.drift;
    visit(this[side][Math.floor((u - k) * N)], dx * k, dz * k);
  }
}
