import { DEG, clamp } from './math';
import type { Channels } from './pose';

/** 实时微调：叠加在当前动作上，用于“自己摆一摆” */
export interface Tuning {
  /** 上下分离的增减，-1 跟着板头转，+1 始终朝山下 */
  sep: number;
  /** 立刃增减（度） */
  edge: number;
  /** 屈膝增减 */
  flex: number;
  /** 重心前后（米） */
  fore: number;
  /** 反弓增减，-1 整个人一起倒，+1 腰折得更多 */
  ang: number;
}
export const NO_TUNING: Tuning = { sep: 0, edge: 0, flex: 0, fore: 0, ang: 0 };

export function tune(c: Channels, t: Tuning): Channels {
  if (!t.sep && !t.edge && !t.flex && !t.fore && !t.ang) return c;
  const yaw = (c.yawL + c.yawR) / 2;
  const s = clamp((c.edgeL + c.edgeR) / (2 * 25 * DEG), -1, 1);
  const o = { ...c };
  o.torsoYaw = c.torsoYaw + (t.sep > 0 ? -c.torsoYaw * t.sep : (yaw * 1.12 - c.torsoYaw) * -t.sep);
  o.headYaw = c.headYaw + (o.torsoYaw - c.torsoYaw) * 0.6;
  const e = t.edge * DEG * s;
  o.edgeL += e;
  o.edgeR += e;
  o.lean += e;
  o.torsoLean = c.torsoLean + e * 0.35 + (t.ang > 0 ? -t.ang * 16 * DEG * s : (c.lean - c.torsoLean) * -t.ang);
  o.flex = clamp(c.flex + t.flex, 0, 1);
  o.fore = c.fore + t.fore;
  return o;
}
