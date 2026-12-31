/**
 * 第 1 步连着做不到时，退到哪个练习的哪一步（从 1 数）。做到了就回来，不用把那个练习从头练一遍。
 * 挑法：只留下这一步最缺的那一样，坡更缓、动作更少；平地上做不到的，不叫人上坡去找。
 * 没写的，就退回整个 back。
 */
export const EASIER: Record<string, [drill: string, step: number]> = {
  // 1 犁式
  straight: ['glide', 1],
  'wedge-stop': ['glide', 3],
  herringbone: ['glide', 3],
  'step-turn': ['glide', 3],
  'straight-hop': ['straight', 2],
  'stop-mark': ['wedge-stop', 2],
  'wedge-knees': ['wedge-stop', 3],
  'wedge-lift': ['wedge-turn', 2],
  backward: ['wedge-stop', 2],
  // 2 半犁式
  sideslip: ['side-step', 1],
  'stem-turn': ['garland', 1],
  'falling-leaf': ['sideslip', 2],
  'slip-set': ['sideslip', 1],
  'traverse-step': ['traverse', 2],
  'wedge-wiggle': ['wedge-turn', 1],
  'thin-wedge': ['wedge-stop', 3],
  // 3 平行式
  parallel: ['stem-turn', 3],
  'thousand-steps': ['straight', 3],
  'hockey-stop': ['sideslip', 1],
  'pole-behind': ['cradle', 1],
  shuffle: ['straight', 3],
  'pole-hop': ['straight-hop', 2],
  // 4 鹤弯
  'one-foot': ['glide', 2],
  stork: ['one-foot', 3],
  javelin: ['one-foot', 1],
  skate: ['glide', 2],
  'one-j': ['one-foot', 3],
  tap: ['stork', 1],
  'early-switch': ['side-step', 1],
  'stork-bar': ['stork', 1],
  phantom: ['one-foot', 1],
  'one-ski-only': ['one-foot', 1],
  // 5 换弯
  'flat-beat': ['parallel', 1],
  'pivot-slip': ['sideslip', 1],
  window: ['cradle', 2],
  spin: ['sideslip', 2],
  'double-plant': ['pole-plant', 1],
  'hockey-link': ['hockey-stop', 1],
  leapers: ['straight-hop', 2],
  'slip-turn': ['pivot-slip', 1],
  'hop-turn': ['leapers', 1],
  // 6 卡宾
  railroad: ['traverse', 3],
  'j-turn': ['railroad', 2],
  'pole-drag': ['airplane', 1],
  'boot-touch': ['pole-drag', 2],
  swizzle: ['railroad', 1],
  crab: ['swizzle', 3],
  cowboy: ['railroad', 1],
  'knee-push': ['side-step', 1],
  tuck: ['straight', 2],
  // 7 动态
  'one-ski': ['one-foot', 2],
  'white-pass': ['early-switch', 1],
  retraction: ['straight', 2],
  'inside-ski': ['early-switch', 1],
  outrigger: ['inside-ski', 1],
  'skate-arc': ['skate', 2],
  'edge-jump': ['straight-hop', 1],
  'short-carve': ['railroad', 1],
};

/** 同一个练习里没做到，退一步。上一步反而更难的，写明退到第几步：[练习][第几步] → 第几步（都从 1 数） */
export const STEP_BACK: Record<string, Record<number, number>> = {
  cradle: { 4: 2 }, // 第 3 步弯更小、腿更快
  'slip-set': { 3: 1 }, // 第 2 步要会点杖
};
