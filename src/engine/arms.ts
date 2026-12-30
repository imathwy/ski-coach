/** 手臂和雪杖：每一种拿法一个姿势，跟着转弯和点杖的信号变 */
import { BODY } from './body';
import { DEG, V3, clamp, headingFwd, headingLeft, lerp, mix3, ramp } from './math';
import { handAt } from './poles';
import type { ArmChannels, Channels, Side, V3Like } from './pose';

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

const READY: ArmChannels = { hand: [0.33, -0.33, 0.35], toBoot: 0, toKnee: 0, toBack: 0, press: 0, pole: { mode: 'free', dir: [0.14, -0.8, -0.52] }, pin: 0, spot: [0, 0] };

/** 点杖点到哪一步了 */
export interface Tap {
  /** -1..0 把杖荡出去，0 = 杖尖碰到雪，0..1 收回来 */
  d: number;
  /** 杖尖钉得多牢，0..1 */
  pin: number;
  /** 钉在哪：从人站的地方往 x、往 z 各多少米 */
  spot: readonly [x: number, z: number];
  /** 碰到雪时，杖尖在手的哪个方向（度）：0 = 正前方，90 = 正外侧，180 = 正后方。不写就是往前点 */
  round?: number;
  /** 两根一起点时，这只手在另一边，要从身前伸过去 */
  far?: boolean;
}

export interface ArmState {
  /** 转弯信号：+1 左弯弯中，-1 右弯弯中 */
  turn: number;
  /** 这只手在点杖；不点就没有 */
  tap?: Tap | null;
}

/** 手端在哪，杖尖落在手的外侧、前方多远（米）。不写前方多远，就按杖长算 */
interface Touch {
  hand: V3Like;
  out: number;
  fwd?: number;
}
/** 碰到雪的那一刻 */
const TOUCH: Record<'one' | 'near' | 'far', Touch> = {
  one: { hand: [0.31, -0.18, 0.45], out: 0.2 },
  near: { hand: [0.42, -0.2, 0.45], out: 0.12 },
  far: { hand: [-0.08, -0.22, 0.4], out: -0.3 },
};

/** 点杖的节拍：t 是离碰雪还有几秒，碰过以后是正的。提前 lead 秒把杖荡出去，按住 stay 秒，再用 back 秒收回来 */
export function tapping(t: number, lead: number, stay = 0.3, back = 0.45): Pick<Tap, 'd' | 'pin'> | null {
  if (t < -lead || t > stay + back) return null;
  const d = t < 0 ? t / lead : t / (stay + back);
  return { d, pin: t < 0 ? ramp(d, -0.45, -0.02) : 1 - ramp(t, stay, stay + back * 0.6) };
}

/** 碰雪那一刻，杖尖点在哪。c 是那一刻的姿态 */
export function touchSpot(c: Channels, side: Side, kind: keyof typeof TOUCH, more: { out?: number; fwd?: number } = {}): [x: number, z: number] {
  const { hand, out, fwd } = { ...TOUCH[kind], ...more };
  const [x, y, z] = handAt(c, side, hand);
  const ahead = fwd ?? Math.sqrt(clamp(BODY.pole ** 2 - y * y - out * out, 0.09, 0.3));
  const f = headingFwd(c.torsoYaw);
  const l = headingLeft(c.torsoYaw);
  const o = side === 'L' ? out : -out;
  return [x + f[0] * ahead + l[0] * o, z + f[2] * ahead + l[2] * o];
}

const at = (hand: V3Like, pole: ArmChannels['pole'] = READY.pole, more: Partial<ArmChannels> = {}): ArmChannels => ({ ...READY, hand: [hand[0], hand[1], hand[2]], pole, ...more });

/** 杖荡出去、点下去、收回来 */
const swingOf = (d: number) => ramp(d, -1, -0.08) * (1 - ramp(d, 0.12, 1));
/** 杖尖从身后贴着外侧荡到身前，点完再从外侧回到身后。按胸口的方向量：0 = 正前方，90 度 = 正外侧 */
const roundOf = (d: number, to = 28) => (d < 0 ? lerp(165, to, ramp(d, -1, -0.12)) : lerp(Math.max(110, to), 165, ramp(d, 0.1, 0.8))) * DEG;

/** 端着杖的手，点一下。只动手腕，手往前送一点 */
function tap(t: Tap, touch: Touch): ArmChannels {
  const s = swingOf(t.d);
  const round = roundOf(t.d, t.round);
  return at(mix3(READY.hand as V3, touch.hand as V3, s), { mode: 'free', dir: [0.54 * Math.sin(round), -0.84, 0.54 * Math.cos(round)], swing: s }, { pin: t.pin, spot: t.spot });
}

export function arm(spec: ArmSpec, side: Side, st: ArmState): ArmChannels {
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
    case 'double':
      return st.tap ? tap(st.tap, st.tap.far ? TOUCH.far : TOUCH.near) : READY;
    case 'swing':
      return at([0.33, -0.34 + 0.05 * Math.abs(out - inn), 0.24 + 0.2 * (inn - out)], { mode: 'free', dir: [0.12, -0.72, -0.68] });
    case 'dropped':
      return at([0.33, -0.48, -0.02], { mode: 'free', dir: [0.12, -0.55, -0.82] });
    case 'wide':
      return at([0.52, -0.12, 0.05], { mode: 'free', dir: [0.35, -0.6, -0.7] });
    default:
      return st.tap ? tap(st.tap, TOUCH.one) : READY;
  }
}

/** 双杖撑滑：0 = 手在前插杖，1 = 推到身后。推的时候杖尖不动，人从杖旁边过去 */
export const pushing = (k: number, t?: Tap | null): ArmChannels =>
  at(
    [0.3, lerp(-0.12, -0.5, k), lerp(0.47, -0.16, k)],
    { mode: 'free', dir: [0.05, lerp(-0.95, -0.62, k), lerp(-0.12, -0.8, k)] },
    t ? { pin: t.pin, spot: t.spot } : {},
  );
