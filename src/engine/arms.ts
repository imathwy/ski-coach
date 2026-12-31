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
  /** 错误示范：只有里侧的杖拖着雪，外侧的悬在空中 */
  | 'dragIn'
  | 'touch'
  | 'hips'
  /** 双手抱在胸前 */
  | 'chest'
  /** 双手在身后握住横杖 */
  | 'behind'
  /** 手扶膝盖 */
  | 'knees'
  /** 错误示范：按的是里侧的膝盖 */
  | 'kneesIn'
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
  /** 错误示范：点完杖，那只手留在身后，过半拍才回来 */
  | 'trail'
  /** 错误示范：起跳时两只手往上甩 */
  | 'fling'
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
  /** 正在跳：0 = 还站着，1 = 刚蹬起来 */
  hop?: number;
}

/** 手端在哪，杖尖落在手的外侧、前方多远（米）。不写前方多远，就按杖长算 */
interface Touch {
  hand: V3Like;
  out: number;
  fwd?: number;
}
/** 碰到雪的那一刻 */
const TOUCH = {
  one: { hand: [0.31, -0.18, 0.45], out: 0.2 },
  /** 错误示范：伸长胳膊去点 */
  wide: { hand: [0.62, -0.08, 0.36], out: 0.34 },
  near: { hand: [0.42, -0.2, 0.45], out: 0.12 },
  far: { hand: [-0.08, -0.22, 0.4], out: -0.3 },
} satisfies Record<string, Touch>;
export type TouchKind = keyof typeof TOUCH;
/** 这种拿法点杖，手伸到哪 */
export const touchOf = (arms: ArmSpec): TouchKind => (arms === 'double' ? 'near' : arms === 'wide' ? 'wide' : 'one');

/** 点杖的节拍：t 是离碰雪还有几秒，碰过以后是正的。提前 lead 秒把杖荡出去，按住 stay 秒，再用 back 秒收回来 */
export function tapping(t: number, lead: number, stay = 0.3, back = 0.45): Pick<Tap, 'd' | 'pin'> | null {
  if (t < -lead || t > stay + back) return null;
  const d = t < 0 ? t / lead : t / (stay + back);
  return { d, pin: t < 0 ? ramp(d, -0.45, -0.02) : 1 - ramp(t, stay, stay + back * 0.6) };
}

/** 碰雪那一刻，杖尖点在哪。c 是那一刻的姿态 */
export function touchSpot(c: Channels, side: Side, kind: TouchKind, more: { out?: number; fwd?: number } = {}): [x: number, z: number] {
  const { hand, out, fwd }: Touch = { ...TOUCH[kind], ...more };
  const [x, y, z] = handAt(c, side, hand);
  const ahead = fwd ?? Math.sqrt(clamp(BODY.pole ** 2 - y * y - out * out, 0.09, 0.5));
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

/** 端着杖的手，点一下。只动手腕，手往前送一点。rest：不点的时候，手和杖放在哪 */
function tap(t: Tap, touch: Touch, rest: ArmChannels = READY): ArmChannels {
  const s = swingOf(t.d);
  const round = roundOf(t.d, t.round);
  const dir: V3 = [0.54 * Math.sin(round), -0.84, 0.54 * Math.cos(round)];
  const still = (rest.pole as { dir: V3Like }).dir as V3;
  return at(mix3(rest.hand as V3, touch.hand as V3, s), { mode: 'free', dir: mix3(dir, still, ramp(Math.abs(t.d), 0.7, 1)), swing: s }, { pin: t.pin, spot: t.spot, busy: Math.max(s, rest.busy ?? 0) });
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
    case 'dragIn':
      // 杖尖斜着朝下，碰到雪就贴着雪走。外侧手一抬，那根杖就悬空了
      return at([0.42 + 0.04 * out, -0.42 + 0.2 * out, 0.2], { mode: 'free', dir: [0.2, -1 + 0.3 * out, -0.48 - 0.12 * out] });
    case 'touch':
      return at([0.4 + 0.14 * inn, -0.25 + 0.3 * inn, 0.28], READY.pole, { toBoot: ramp(out, 0.25, 0.95) });
    case 'hips':
      return at([0.24, -0.4, 0.04]);
    case 'chest':
      return at([-0.07, -0.13 - 0.03 * (side === 'L' ? 1 : -1), 0.27]);
    case 'behind':
      return at([0.23, -0.31, -0.24], { mode: 'bar', row }, { toBack: 1 });
    case 'knees':
      // 弯外侧的手按实，里侧的手抬起来一点，看得出在按哪边
      return at([0.24, -0.36, 0.3], READY.pole, { toKnee: 1 - 0.6 * inn });
    case 'kneesIn':
      // 该按的外侧手，反倒离开了膝盖
      return at([0.24 + 0.1 * out, -0.36 + 0.14 * out, 0.3], READY.pole, { toKnee: 1 - out });
    case 'press':
      return at([0.24, -0.42, 0.24], READY.pole, { toKnee: 1, press: out - inn });
    case 'raise': {
      const k = ramp(inn, 0.1, 0.9);
      const h = ramp(out, 0.1, 0.9);
      return at([0.34 - 0.12 * k - 0.1 * h, -0.2 + 0.68 * k - 0.21 * h, 0.26 - 0.12 * k - 0.24 * h]);
    }
    case 'tuck':
      return at([0.07, 0.05, 0.48], { mode: 'free', dir: [0.33, -0.46, -0.83] });
    case 'double':
      return st.tap ? tap(st.tap, st.tap.far ? TOUCH.far : TOUCH.near) : READY;
    case 'swing':
      return at([0.33, -0.34 + 0.05 * Math.abs(out - inn), 0.24 + 0.2 * (inn - out)], { mode: 'free', dir: [0.12, -0.72, -0.68] });
    case 'dropped':
      return at([0.33, -0.48, -0.02], { mode: 'free', dir: [0.12, -0.55, -0.82] });
    case 'trail': {
      // 刚点过的那只手，在新的弯里是里侧手
      const busy = ramp(inn, 0, 0.6);
      const behind = at(mix3(READY.hand as V3, [0.4, -0.42, -0.24], busy), READY.pole, { busy });
      return st.tap ? tap(st.tap, TOUCH.one, behind) : behind;
    }
    case 'fling':
      return at(mix3([0.4, -0.38, 0.16], [0.6, 0.32, 0.24], st.hop ?? 0), { mode: 'free', dir: [0.3, -0.72, -0.62] });
    case 'wide': {
      const open = at([0.52, -0.12, 0.05], { mode: 'free', dir: [0.35, -0.6, -0.7] });
      return st.tap ? tap(st.tap, TOUCH.wide, open) : open;
    }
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
