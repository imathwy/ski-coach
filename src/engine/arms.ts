/** 手臂和雪杖：每一种拿法一个姿势，跟着转弯和点杖的信号变 */
import { clamp, lerp, ramp } from './math';
import type { ArmChannels, V3Like } from './pose';

export type ArmSpec =
  | 'ready'
  | 'none'
  /** 双手抱杖 */
  | 'cradle'
  /** 双杖竖起来当取景框 */
  | 'frame'
  | 'plane'
  | 'planeIn'
  | 'tucked'
  /** 两根杖都拖在雪上 */
  | 'drag'
  | 'touch'
  | 'hips'
  /** 双手抱在胸前 */
  | 'chest'
  /** 双手在身后握住横杖 */
  | 'behind'
  /** 手扶膝盖 */
  | 'knees'
  /** 手在膝盖外侧，把两膝往弯里推 */
  | 'press'
  /** 外手推胯，内手举高 */
  | 'raise'
  /** 团身，杖夹在腋下 */
  | 'tuck'
  /** 两根杖一起点在弯外 */
  | 'double'
  /** 前后摆臂 */
  | 'swing'
  | 'dropped'
  | 'wide';

const READY: ArmChannels = { hand: [0.33, -0.33, 0.35], toBoot: 0, toKnee: 0, toBack: 0, press: 0, pole: { mode: 'free', dir: [0.14, -0.8, -0.52] } };

export interface ArmState {
  /** 转弯信号：+1 左弯弯中，-1 右弯弯中 */
  turn: number;
  /** 点杖进度，-1..1 之外为不点；0 = 触雪 */
  plant: number | null;
  /** 另一只手的点杖进度 */
  other?: number | null;
}

const at = (hand: V3Like, pole: ArmChannels['pole'] = READY.pole, more: Partial<ArmChannels> = {}): ArmChannels => ({ ...READY, hand: [hand[0], hand[1], hand[2]], pole, ...more });

/** 杖荡出去、点下去、收回来 */
const swingOf = (d: number) => ramp(d, -1, -0.08) * (1 - ramp(d, 0.12, 1));
const poleOf = (d: number) => lerp(-0.52, 0.34, ramp(d, -1, -0.05)) * (1 - ramp(d, 0.02, 0.5)) + -0.52 * ramp(d, 0.02, 0.5);

export function arm(spec: ArmSpec, side: 'L' | 'R', st: ArmState): ArmChannels {
  // out：这只手此刻是不是在弯外侧（0..1）
  const out = clamp(side === 'R' ? st.turn : -st.turn, 0, 1);
  const inn = clamp(side === 'R' ? -st.turn : st.turn, 0, 1);
  const row = side === 'L' ? 0.5 : -0.5;
  switch (spec) {
    case 'cradle':
      return at([0.25, -0.09, 0.45], { mode: 'bar', row });
    case 'frame':
      return at([0.3, 0.09, 0.46], { mode: 'free', dir: [0.03, 1, -0.24] });
    case 'plane':
      return at([0.68 - 0.06 * out, -0.04 - 0.27 * out + 0.14 * inn, 0.14]);
    case 'planeIn':
      // 错误示范：翅膀往弯里倾
      return at([0.66, -0.06 - 0.3 * inn + 0.16 * out, 0.1]);
    case 'tucked':
      // 错误示范：端着杖却把手缩回胸口
      return at([0.25, -0.27, 0.2], { mode: 'bar', row });
    case 'drag':
      return at([0.4, -0.4, 0.2], { mode: 'drag', side: 0.5, back: 0.4 });
    case 'touch':
      return at([0.4 + 0.14 * inn, -0.25 + 0.3 * inn, 0.28], READY.pole, { toBoot: ramp(out, 0.25, 0.95) });
    case 'hips':
      return at([0.24, -0.4, 0.04]);
    case 'chest':
      return at([-0.07, -0.13 - 0.03 * (side === 'L' ? 1 : -1), 0.27]);
    case 'behind':
      return at([0.23, -0.31, -0.24], { mode: 'bar', row }, { toBack: 1 });
    case 'knees':
      return at([0.22, -0.42, 0.24], READY.pole, { toKnee: 1 });
    case 'press':
      return at([0.24, -0.42, 0.24], READY.pole, { toKnee: 1, press: out - inn });
    case 'raise': {
      const k = ramp(inn, 0.1, 0.9);
      const h = ramp(out, 0.1, 0.9);
      return at([0.34 - 0.12 * k - 0.1 * h, -0.2 + 0.68 * k - 0.21 * h, 0.26 - 0.12 * k - 0.24 * h]);
    }
    case 'tuck':
      return at([0.07, -0.1, 0.43], { mode: 'free', dir: [0.34, -0.16, -0.92] });
    case 'double': {
      const near = st.plant !== null;
      const d = st.plant ?? st.other ?? null;
      if (d === null) return READY;
      const s = swingOf(d);
      const reach: V3Like = near ? [0.46, -0.31, 0.44] : [-0.1, -0.27, 0.46];
      const lean = near ? 0.12 : -0.5;
      return at(
        [lerp(0.33, reach[0], s), lerp(-0.33, reach[1], s), lerp(0.35, reach[2], s)],
        { mode: 'free', dir: [lerp(0.14, lean, s), -0.86, poleOf(d)] },
      );
    }
    case 'swing':
      return at([0.33, -0.34 + 0.05 * Math.abs(out - inn), 0.24 + 0.2 * (inn - out)], { mode: 'free', dir: [0.12, -0.72, -0.68] });
    case 'dropped':
      return at([0.33, -0.48, -0.02], { mode: 'free', dir: [0.12, -0.55, -0.82] });
    case 'wide':
      return at([0.52, -0.12, 0.05], { mode: 'free', dir: [0.35, -0.6, -0.7] });
    default: {
      if (st.plant === null) return READY;
      const swing = swingOf(st.plant);
      return at([0.33 - 0.02 * swing, -0.33 + 0.03 * swing, 0.35 + 0.1 * swing], { mode: 'free', dir: [0.14 - 0.08 * swing, -0.86, poleOf(st.plant)] });
    }
  }
}

/** 双杖撑滑：0 = 手在前插杖，1 = 推到身后 */
export const pushing = (k: number): ArmChannels =>
  at([0.3, lerp(-0.12, -0.5, k), lerp(0.47, -0.16, k)], { mode: 'free', dir: [0.05, lerp(-0.95, -0.62, k), lerp(-0.12, -0.8, k)] });
