/** 动作：给一个相位，得到这一刻的全部姿态通道。怎么生成，看 turns.ts（连续弯）和 clip.ts（单段动作） */
import { clamp } from './math';
import type { Channels } from './pose';

export type { ArmSpec } from './arms';
export type { Key } from './math';
export type { Hop } from './path';
export * from './turns';
export * from './clip';

export type Loop = 'cycle' | 'once';

/** 摆在雪上的东西：横放的杖、短桩，或者用杖尖划的一条横线 */
export interface Prop {
  kind: 'bar' | 'stub' | 'line';
  at: [x: number, z: number];
}

export interface Motion {
  /** 一个循环的秒数 */
  T: number;
  loop: Loop;
  /** 坡度（度） */
  slope: number;
  /** 是否拿雪杖 */
  poles: boolean;
  /** 雪上摆的东西，每个循环重复一遍 */
  props?: Prop[];
  /** 原地迈步：板子踩在哪，就印在哪 */
  prints?: boolean;
  /** 人面朝哪（度）。不朝山下的动作写上，机位跟着转，“正面”才真的是正面 */
  face?: number;
  /** 连续弯：一个循环里有几个弯，此刻在第几个（从 0 数，双数是左弯）、滑到几成 */
  bends?: number;
  bend?(p: number): { i: number; q: number };
  at(p: number): Channels;
  /** 每个循环的净位移 [x, z] */
  drift: [number, number];
}

/** 时间 u（以循环为单位）→ 相位与世界位置 */
export function sampleMotion(m: Motion, u: number): Channels {
  if (m.loop === 'once') return m.at(clamp(u - Math.floor(u), 0, 1));
  const k = Math.floor(u);
  const c = m.at(u - k);
  c.x += m.drift[0] * k;
  c.z += m.drift[1] * k;
  return c;
}
