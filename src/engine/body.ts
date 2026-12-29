/** 小人的身体尺寸（米）。比例接近 1.72 m 成人，头略大一点更好读。 */
export const BODY = {
  shank: 0.42,
  thigh: 0.42,
  hipHalf: 0.095,
  /** 骨盆中心到腰 */
  lumbar: 0.15,
  /** 腰到颈根 */
  thorax: 0.35,
  shoulderHalf: 0.19,
  /** 肩关节比颈根低多少 */
  shoulderDrop: 0.045,
  neck: 0.1,
  headR: 0.128,
  upperArm: 0.28,
  foreArm: 0.29,
  pole: 1.08,
} as const;

export const SKI = {
  length: 1.66,
  /** 靴心到板头 / 板尾 */
  front: 0.9,
  back: 0.76,
  waistHalf: 0.045,
  tipHalf: 0.068,
  tailHalf: 0.06,
  thickness: 0.018,
  /** 侧切半径，用来算压弯后的板形 */
  sidecut: 12,
  /** 踝关节离板底的高度 */
  ankle: 0.15,
} as const;

/** 各段质量占比（用于计算重心）；雪板雪鞋贴着雪面，不计入平衡 */
export const MASS = {
  head: 0.08,
  thorax: 0.33,
  pelvis: 0.17,
  upperArm: 0.028,
  foreArm: 0.024,
  thigh: 0.11,
  shank: 0.05,
} as const;
