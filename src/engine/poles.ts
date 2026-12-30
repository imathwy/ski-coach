/** 手臂弯到哪，两根杖怎么放：不戳进雪里，不穿过腿；点下去以后，杖尖钉在雪上，人从旁边滑过去 */
import { BODY } from './body';
import { Frame, V3, add, clamp, dot, headingFwd, headingLeft, len, lerp, mad, mix3, mul, norm, ramp, sub, toWorld } from './math';
import type { ArmPose, Channels, LegPose, Side, SkiPose, V3Like } from './pose';

const SIDES: readonly Side[] = ['L', 'R'];
const POLE = BODY.pole;

/** 手的参考系里，胳膊肘朝哪弯：往外、往下、往后 */
const elbowOut = (frame: Frame, sg: number): V3 => norm(add(add([0, -0.6, 0], mul(frame.lat, sg * 0.75)), mul(frame.fwd, -0.35)));

/** 肩膀不动，把手伸到 target，胳膊肘弯在哪；够不着就伸到最远 */
export function reachArm(shoulder: V3, target: V3, frame: Frame, sg: number): ArmPose {
  const { upperArm: U, foreArm: F } = BODY;
  const pole = elbowOut(frame, sg);
  const d0 = sub(target, shoulder);
  const d = clamp(len(d0), 0.1, (U + F) * 0.985);
  const n = norm(d0);
  const hand = mad(shoulder, n, d);
  const a = (U * U - F * F + d * d) / (2 * d);
  const r = Math.sqrt(Math.max(0, U * U - a * a));
  const p = norm(mad(pole, n, -dot(pole, n)));
  return { shoulder, elbow: add(mad(shoulder, n, a), mul(p, r)), hand, poleGrip: hand, poleTip: hand };
}

/** 还没解出姿势以前，估一下手在哪：[从人站的地方往 x 多远, 离雪多高, 往 z 多远]。差几厘米不要紧，点杖只要一个固定的地方 */
export function handAt(c: Channels, side: Side, hand: V3Like): V3 {
  const yaw = (c.yawL + c.yawR) / 2;
  const l = headingLeft(yaw);
  const chest = headingFwd(c.torsoYaw);
  const bend = 0.3 + 0.52 * c.flex + c.pitch;
  const com = 1.07 - 0.45 * c.flex;
  const left = c.stance * (0.5 - c.bias) + (c.gx * l[0] + c.gz * l[2]) * com + 0.29 * Math.tan(clamp(c.torsoLean, -1, 1));
  const [s, k] = [Math.sin(0.45 * bend), Math.cos(0.45 * bend)];
  const ahead = 0.12 * bend - 0.02 + hand[2] * k + hand[1] * s;
  const shoulders = add(mul(l, left), mad(mul(headingFwd(yaw), c.fore), chest, ahead));
  const at = mad(shoulders, headingLeft(c.torsoYaw), (side === 'L' ? 1 : -1) * hand[0]);
  return [at[0], c.air + com + 0.4 - 0.19 * bend + hand[1] * k - hand[2] * s, at[2]];
}

/** 荡杖的时候，手至少离雪多高。人蹲得很低时，手再抬也不高过肩膀下面一拳，要不胳膊肘就架起来了 */
const SWING_HAND = 0.86;
const BELOW_SHOULDER = 0.17;

/** 杖尖要戳进雪里了，就再放平一点，朝哪边还是朝哪边 */
function clear(hand: V3, dir: V3, snow: number): V3 {
  const drop = clamp((hand[1] - snow) / POLE, 0, 0.999);
  if (-dir[1] <= drop) return dir;
  const k = Math.sqrt(1 - drop * drop) / Math.max(1e-6, Math.hypot(dir[0], dir[2]));
  return [dir[0] * k, -drop, dir[2] * k];
}

/** 杖尖从 a 荡到 b，走到 t。绕着手画一道弧，不从手底下直着穿过去 */
function arc(hand: V3, a: V3, b: V3, t: number, out: V3, ahead: V3): V3 {
  if (t >= 1) return b;
  const polar = (p: V3) => {
    const v = sub(p, hand);
    const [x, z] = [dot(v, ahead), dot(v, out)];
    // 0 = 正前方，90 度 = 正外侧。落到身后偏里侧的，接着外侧往后数
    const turn = Math.atan2(z, x);
    return [turn < -Math.PI * 0.6 ? turn + 2 * Math.PI : turn, Math.hypot(x, z), v[1]];
  };
  const [p, q] = [polar(a), polar(b)];
  const [round, far, up] = [0, 1, 2].map((i) => lerp(p[i], q[i], t));
  return add(add(mad(hand, ahead, far * Math.cos(round)), mul(out, far * Math.sin(round))), [0, up, 0]);
}

/** 裤腿和雪鞋有多粗：[从踝到膝几成 | 从膝到髋几成, 半径]。加上杖的粗细，再留一指 */
const SHANK = [[0, 0.085], [0.25, 0.085], [0.5, 0.085], [0.75, 0.088]] as const;
const THIGH = [[0, 0.092], [0.25, 0.096], [0.5, 0.1], [0.75, 0.106]] as const;
/** 离腿这么近就开始让，让得才不突然 */
const NEAR = 0.12;

/** 杖要往外让多少才不穿过腿：手往外挪几米，杖尖那头再往外转多少 */
function dodge(hand: V3, dir: V3, out: V3, legs: Record<Side, LegPose>): [shift: number, turn: number] {
  let [shift, turn] = [0, 0];
  const side = dot(dir, out);
  const flat = mad(dir, out, -side);
  const f2 = Math.max(1e-6, dot(flat, flat));
  const see = (c: V3, r: number) => {
    const v = sub(c, hand);
    const lat = dot(v, out);
    const w = mad(v, out, -lat);
    const t = clamp(dot(w, flat) / f2, 0, POLE);
    const gap = len(mad(w, flat, -t));
    if (gap > r + NEAR) return;
    const need = (Math.sqrt(Math.max(0, r * r - gap * gap)) - (side * t - lat)) * (1 - ramp(gap, r, r + NEAR));
    if (need <= 0) return;
    // 越靠近手的地方碰上，越要靠挪手；越靠近杖尖，转一转手腕就行
    const m = 0.0225 + 0.25 * t * t;
    shift = Math.max(shift, (need * 0.0225) / m);
    turn = Math.max(turn, (need * 0.25 * t) / m);
  };
  for (const s of SIDES) {
    const { ankle, knee, hip } = legs[s];
    for (const [k, r] of SHANK) see(mix3(ankle, knee, k), r);
    for (const [k, r] of THIGH) see(mix3(knee, hip, k), r);
  }
  return [Math.min(shift, 0.2), Math.min(turn, 0.8)];
}

/** 两根杖并在一起横着，双手一起端住 */
function holdBar(ch: Channels, arms: Record<Side, ArmPose>, frame: Frame) {
  const c = mix3(arms.L.hand, arms.R.hand, 0.5);
  const axis = norm(sub(arms.L.hand, arms.R.hand));
  for (const s of SIDES) {
    const p = (s === 'L' ? ch.armL.pole : ch.armR.pole) as { row: number };
    const o = mad(mad(c, frame.up, p.row * 0.034), frame.fwd, 0.02);
    const sgn = s === 'L' ? 1 : -1;
    arms[s].poleGrip = mad(o, axis, sgn * POLE * 0.5);
    arms[s].poleTip = mad(o, axis, -sgn * POLE * 0.5);
  }
}

/** 腿和身子都定了，再放杖。杖要让开腿，或者杖尖钉在雪上时，手跟着挪一点，胳膊重新弯一次 */
export function holdPoles(ch: Channels, arms: Record<Side, ArmPose>, frame: Frame, skis: Record<Side, SkiPose>, legs: Record<Side, LegPose>) {
  if (ch.armL.pole.mode === 'bar' && ch.armR.pole.mode === 'bar') return holdBar(ch, arms, frame);
  const snow = -ch.air;
  for (const s of SIDES) {
    const sg = s === 'L' ? 1 : -1;
    const a = s === 'L' ? ch.armL : ch.armR;
    const out = mul(headingLeft(ch.torsoYaw), sg);
    let hand = arms[s].hand;
    let dir: V3;
    if (a.pole.mode === 'drag') {
      // 杖长固定：杖尖落在雪面上
      const yaw = (ch.yawL + ch.yawR) / 2;
      const o = skis[s].origin;
      const goal = add([o[0], snow + 0.01, o[2]], mad(mul(headingLeft(yaw), sg * a.pole.side), headingFwd(yaw), -a.pole.back));
      const drop = clamp((hand[1] - snow) / POLE, 0.05, 0.98);
      const flat = norm([goal[0] - hand[0], 0, goal[2] - hand[2]]);
      const hor = Math.sqrt(1 - drop * drop);
      dir = [flat[0] * hor, -drop, flat[2] * hor];
    } else if (a.pole.mode === 'free') {
      const [x, y, z] = a.pole.dir;
      dir = norm(toWorld([0, 0, 0], frame, sg * x, y, z));
    } else dir = [0, -1, 0];

    if (!a.empty) {
      if (a.pole.mode === 'free') {
        const k = a.pole.swing ?? 0;
        // 蹲得低的时候，手要抬起来一点，杖才荡得过去
        if (k > 0) hand = [hand[0], hand[1] + k * Math.max(0, Math.min(SWING_HAND + snow, arms[s].shoulder[1] - BELOW_SHOULDER) - hand[1]), hand[2]];
        dir = clear(hand, dir, snow + 0.05 * k);
      }
      let pinned = 0;
      if (a.pin > 0) {
        const spot: V3 = [ch.x + a.spot[0], snow, ch.z + a.spot[1]];
        const ahead = headingFwd(ch.torsoYaw);
        const away = sub(hand, spot);
        // 杖尖在身前，手往下够一够；到了身后，就别让杖把手拽过去。离得太远，杖尖从雪里带出来
        const behind = ramp(dot(away, ahead) / POLE, 0, 0.5);
        const down = lerp(0.08, 0.03, behind);
        pinned = a.pin * (1 - ramp(len(away), POLE * lerp(1.1, 1.05, behind), POLE * 1.3));
        const goal = arc(hand, mad(hand, dir, POLE), spot, pinned, out, ahead);
        const d = sub(hand, goal);
        const n = len(d);
        hand = mad(hand, d, (clamp(POLE - n, -down, 0.22) * pinned) / n);
        dir = clear(hand, norm(sub(goal, hand)), snow);
      }
      if (a.pole.mode === 'free' && pinned < 1) {
        const [shift, turn] = dodge(hand, dir, out, legs);
        if (shift + turn > 0) {
          hand = mad(hand, out, shift * (1 - pinned));
          dir = norm(mad(dir, out, turn * (1 - pinned)));
        }
      }
      if (hand !== arms[s].hand) {
        arms[s] = reachArm(arms[s].shoulder, hand, frame, sg);
        hand = arms[s].hand;
      }
    }
    arms[s].poleGrip = hand;
    arms[s].poleTip = mad(hand, dir, POLE);
  }
}
