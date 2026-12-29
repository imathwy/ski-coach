import type { ArmSpec } from '../engine/motion';

/** 反复出现的几种错误体态，幅度比真人夸张一点，方便辨认 */

/** 后坐：重心落到靴跟后面，上身直起来，手掉下去 */
export const BACKSEAT = { fore: -0.25, pitch: -0.3, flexA: 0.64, flexT: 0.52, arms: 'dropped' as ArmSpec };
export const BACKSEAT_CLIP = { fore: -0.25, pitch: -0.3, flex: 0.6, arms: 'dropped' as ArmSpec };

/** 倒进弯里：上身比腿倒得还多，重量压在内脚 */
export const FALL_IN = { ang: 0, tilt: -10, out: 0.42 };

/** A 字腿：外膝压进去，内膝不让开 */
export const A_FRAME = { aFrame: 32, knee: 14 };
