export interface Term {
  term: string;
  mean: string;
  /** 在哪个练习里能看到 */
  drill?: string;
}

/** 名词按“先看懂哪个，才看得懂后面的”排序 */
export const TERMS: Term[] = [
  { term: '绿道、蓝道、黑道', mean: '雪道按难度分颜色。绿道最缓，一般是初级道。蓝道是中级道。黑道最陡，是高级道。' },
  { term: '滚落线', mean: '一个球从这里自己滚下去的方向，也就是坡最陡的方向。文中说“山下”，指的就是它。', drill: 'straight' },
  { term: '山上脚、山下脚', mean: '横着站在坡上，高的那只叫山上脚，低的那只叫山下脚。站稳靠的是山下脚。', drill: 'traverse' },
  { term: '外脚、内脚', mean: '弯外侧的那只脚叫外脚。往左转，右脚是外脚。整个弯里，重量主要在外脚。', drill: 'wedge-turn' },
  { term: '鹤弯', mean: '也叫鹤立弯。抬起内脚并且管住它，只用外脚那块板滑完整个弯，所有的力都在外脚。', drill: 'stork' },
  { term: '立刃', mean: '把板子侧过来，让板边的钢刃咬住雪。侧得越多，刃越“立”。', drill: 'sideslip' },
  { term: '内刃、外刃', mean: '每块板有两条钢刃。大脚趾那侧叫内刃，小脚趾那侧叫外刃。转弯时，外脚用的是内刃。', drill: 'crab' },
  { term: '放平', mean: '板底贴住雪面，两边的刃都不咬雪。换弯一定会经过这一刻。', drill: 'flat-beat' },
  { term: '换刃', mean: '从这一侧的刃，换到另一侧的刃。两个弯就在这里接上。', drill: 'flat-beat' },
  { term: '入弯、弯中、弯尾', mean: '一个弯的三段：板头开始往山下走，板头正对山下，板子重新横过来。弯尾也叫出弯。', drill: 'parallel' },
  { term: '反弓', mean: '腿往弯里倒，上身留在外脚上方，从正面看身体折成一个角。角度大了，还能站得住。', drill: 'carve' },
  { term: '上下分离', mean: '腿在下面转，上身继续朝着山下。双手抱杖弯专门练它。', drill: 'cradle' },
  { term: '搓雪', mean: '板子一边往前走，一边往旁边滑，雪上留下一片刷痕。中低速控制速度主要靠它。', drill: 'parallel' },
  { term: '刻滑', mean: '也叫卡宾。板尾沿着板头走过的地方走，不往旁边滑，雪上只有两条细线。', drill: 'carve' },
  { term: '半犁式', mean: '犁式入弯，平行出弯。从八字走到平行的过渡阶段。', drill: 'stem-turn' },
  { term: '点杖', mean: '换弯时，用山下侧的雪杖轻轻点一下雪，给下一个弯定节拍。', drill: 'pole-plant' },
];

/** FIS 十条雪道守则，用自己的话概括，不是官方译文 */
export const RULES: string[] = [
  '别让自己的滑行伤到别人。',
  '速度和滑法要配得上自己的水平、雪况和人流。',
  '后面的人负责避让前面的人。',
  '可以从任何一边超过别人，但要留够距离，让对方随便怎么动都碰不到你。',
  '起滑、并入雪道、往山上走之前，上下都看一眼。',
  '别停在窄处，也别停在别人看不到你的地方。摔倒了，尽快挪到雪道边。',
  '徒步上下时，走在雪道边上。',
  '看清雪道标志和提示。',
  '看到事故，要停下来帮忙。',
  '出了事故，相关的人和目击者都要留下联系方式。',
];

export const RULES_SOURCE = { label: '国际雪联 FIS 十条守则原文', href: 'https://assets.fis-ski.com/f/252177/49280306c8/fis-code-of-conduct-for-skiers-and-snowboarders-en.pdf' };
