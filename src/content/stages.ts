import type { Stage } from './types';

const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * 半犁式的八字：换弯时推开，在 a 到 b 之间收拢，并着滑完，到下一次换弯再推开。
 * 返回半开角（度）；q 是半个循环的进度，0 = 换弯，0.5 = 板头正对山下。
 */
export const closeBetween = (a: number, b: number) => (q: number) => {
  const push = (x: number) => ease((x + 0.06) / 0.22);
  return 15 * (q > 0.94 ? push(q - 1) : push(q) * (1 - ease((q - a) / (b - a))));
};
export const stemWedge = closeBetween(0.34, 0.62);

/** 七级路线。每一级的 demo 同时用于首页小人。 */
export const STAGES: Stage[] = [
  {
    id: 'wedge',
    no: 1,
    name: '犁式',
    short: '犁式',
    tier: '初级',
    official: '国标 1–4 级',
    fit: '第一次上雪，或者还不能想停就停、想转就转。',
    goal: '想停就停，靠换脚承重转弯。',
    run: 'green',
    terrain: '魔毯区、最缓的绿道',
    demo: {
      T: 9, v: 2.7, A: 42, slope: 8, skid: 4, knee: 2, ang: 0.4, tilt: 7, sep: 0.45, out: 0.78,
      flexA: 0.38, flexT: 0.26, wedge: 18, wedgeEdge: 11, tipLead: 0, plant: false, poles: true, stance: 0.3,
    },
    exam: {
      how: '在最缓的绿道上，从上到下滑一整条，中间不摔、不慌。',
      items: ['想停就停，误差一个板长以内', '连续 10 个犁式弯，没有越滑越快', '左右每个弯，横过来时内脚都提得动', '摔倒了，能自己站起来'],
    },
    stuck: [
      { see: '八字推开了，还是慢不下来', why: '人坐在后面，板头没有重量，刃也刮不住雪。', go: 'straight', run: 0, more: 'straight-hop' },
      { see: '踩了外脚，板子还是不转', why: '身体歪在弯里，重量没有真的换过去。', go: 'airplane', run: 0, more: 'wedge-knees' },
      { see: '越滑越快，心里发慌', why: '弯只转了一半就换脚，板子一直朝着山下。', go: 'wedge-turn', run: 2, more: 'stop-mark' },
    ],
  },
  {
    id: 'stem',
    no: 2,
    name: '半犁式',
    short: '半犁',
    tier: '初级到中级',
    official: '国标 5 级',
    fit: '犁式能转能停，弯尾想把两板并起来。',
    goal: '犁式入弯，平行出弯。',
    run: 'green',
    terrain: '绿道、较缓的蓝道',
    demo: {
      T: 8.2, v: 3.6, A: 50, slope: 10, skid: 9, skidLag: 0.05, knee: 3, ang: 0.65, tilt: 4, sep: 0.5, out: 0.82,
      flexA: 0.44, flexT: 0.22, wedge: stemWedge, wedgeEdge: 10, tipLead: 0.05, plant: false, poles: true, stance: 0.3,
    },
    exam: {
      how: '在绿道上连续滑一整条半犁式，停下来回头看雪痕。',
      items: ['连续 8 个弯，每个弯结尾两块板都是平行的', '收内脚的时候，不跳、不甩', '横过来往下溜，想停就停'],
    },
    stuck: [
      { see: '内脚怎么都收不回来', why: '重量还踩在内脚上。', go: 'garland', run: 0, more: 'thin-wedge' },
      { see: '一横过来，就往下溜', why: '身体靠着山，山下脚没有重量。', go: 'traverse', run: 0, more: 'traverse-step' },
      { see: '收脚的时候，板尾甩出去', why: '外脚没有踩住，就急着并拢。', go: 'stem-turn', run: 1, more: 'uphill-arc' },
    ],
  },
  {
    id: 'parallel',
    no: 3,
    name: '平行式',
    short: '平行',
    tier: '中级',
    official: '国标 6 级的平行弯',
    fit: '能连续滑半犁式，想全程双板平行。',
    goal: '两板同时换刃，上身稳，腿在下面转。',
    run: 'blue',
    terrain: '较陡的绿道、蓝道',
    demo: {
      T: 7.4, v: 4.4, A: 58, slope: 12, skid: 14, knee: 4, ang: 0.78, tilt: 3, sep: 0.55, out: 0.85,
      flexA: 0.46, flexT: 0.2, wedge: 0, tipLead: 0.09, plant: true, poles: true, stance: 0.3,
    },
    exam: {
      how: '在蓝道上连续滑中弯，再横端着雪杖滑一趟。',
      items: ['连续 10 个弯，没有一次出现八字', '全程速度差不多，不用临时刹车', '横端着杖，弯尾杖没有跟着板头转走', '左右两侧都能急停'],
    },
    stuck: [
      { see: '一紧张，又推出八字', why: '板子没放平，就急着转。', go: 'parallel', run: 0, more: 'parallel-garland' },
      { see: '弯尾板尾甩开', why: '上身先转过去了，弯尾没有东西留住板尾。', go: 'cradle', run: 1, more: 'pole-behind' },
      { see: '总是站不稳，脚下发飘', why: '重心不在板子的正上方。', go: 'thousand-steps', run: 0, more: 'shuffle' },
      { see: '坡陡一点，就停不住', why: '板子没有完全横过来，或者人往山上躲。', go: 'hockey-stop', run: 0, more: 'turn-stop' },
    ],
  },
  {
    id: 'stork',
    no: 4,
    name: '鹤弯',
    short: '鹤弯',
    tier: '中级',
    official: '国标没有单列',
    fit: '平行式能连着滑，但重量总在两脚中间。',
    goal: '内脚抬起来、管得住，力全在外脚。',
    run: 'green',
    terrain: '绿道、缓蓝道。动作难了，坡要缓下来',
    demo: {
      T: 7.4, v: 4.3, A: 54, slope: 11, skid: 11, knee: 4, ang: 0.8, tilt: 6, sep: 0.55, out: 0.92,
      flexA: 0.46, flexT: 0.2, wedge: 0, tipLead: 0.09, plant: false, poles: true, stance: 0.3,
      inside: { lift: 0.13, tail: 11, from: 0.14 }, spread: -0.09,
    },
    exam: {
      how: '在绿道上连续滑鹤弯，左右各抬 4 次。',
      items: ['连续 8 个弯，内脚从入弯抬到弯尾', '抬着时板头点着雪，两块板平行', '内脚放回雪面，随时还能再抬起来', '左右两侧一样稳'],
    },
    stuck: [
      { see: '内脚一抬，就掉下来', why: '重心还在两脚中间，没有移到外脚上方。', go: 'one-foot', run: 2, more: 'tap' },
      { see: '抬起来了，板头却翘着', why: '人往后坐，是用大腿把脚拽起来的。', go: 'one-foot', run: 1, more: 'lift-ways' },
      { see: '抬着，就转不动', why: '外脚在硬拧，没有等板子自己转。', go: 'stork', run: 0, more: 'one-j' },
      { see: '内脚一放下，又踩上去了', why: '身体跟着内脚靠了过去。', go: 'inside-foot', run: 1, more: 'stork-bar' },
    ],
  },
  {
    id: 'transition',
    no: 5,
    name: '换弯与小弯',
    short: '换弯',
    tier: '中高级',
    official: '国标 8 级',
    fit: '蓝道平行式能连着滑，但换弯急、小弯转不快。',
    goal: '换弯不慌，窄窄一条里连续小弯。',
    run: 'blue',
    terrain: '蓝道，熟练后上缓一点的黑道',
    demo: {
      T: 3.8, v: 3.7, A: 46, slope: 14, skid: 20, knee: 6, ang: 0.88, tilt: 5, sep: 0.88, out: 0.85,
      flexA: 0.55, flexT: 0.3, flexLag: 0.06, wedge: 0, tipLead: 0.08, plant: true, poles: true, stance: 0.28,
    },
    exam: {
      how: '在蓝道上，一条压雪车道那么宽（约 5 米），连续滑小弯。',
      items: ['连续 20 个小弯，速度不涨', '每次换弯都点了杖，节奏是匀的', '胸口一直对着山下', '雪痕是圆弧，没有变成一段段横杠'],
    },
    stuck: [
      { see: '换弯总是慢半拍', why: '旧弯还没松开，就急着拧下一个。', go: 'flat-beat', run: 0, more: 'leapers' },
      { see: '一点杖，人就乱', why: '用整条胳膊在点，肩膀被带走了。', go: 'pole-plant', run: 0, more: 'double-plant' },
      { see: '腿转不快', why: '上身跟着转，腿和上身没有分开。', go: 'pivot-slip', run: 1, more: 'slip-turn' },
      { see: '小弯越滑越快', why: '弯没有滑圆，弯尾也没有吃掉速度。', go: 'short-turn', run: 1, more: 'hockey-link' },
    ],
  },
  {
    id: 'carve',
    no: 6,
    name: '卡宾入门',
    short: '卡宾',
    tier: '高级',
    official: '通往国标 9 级',
    fit: '平行式和小弯都稳，回头看弯里全是刷痕。',
    goal: '板子自己转，雪上只留两条细线。',
    run: 'blue',
    badge: '绿道、蓝道',
    terrain: '宽、压过雪、坡度均匀的绿道和蓝道',
    demo: {
      T: 7, v: 7, A: 56, slope: 12, skid: 0, knee: 6, sharp: 0.9, ang: 0.72, tilt: 3, sep: 0.42, out: 0.84,
      flexA: 0.3, flexT: 0.42, flexLag: 0.02, wedge: 0, tipLead: 0.13, lead: 0.015, plant: true, poles: true, stance: 0.33,
    },
    exam: {
      how: '在宽蓝道上连续刻中弯，停下来看自己的雪痕。',
      items: ['连续 8 个弯，入弯和出弯都是细线', '不横板，也控制得住速度', '请同伴在山下录一段看：弯中两肩差不多水平', '左右弯一样干净'],
    },
    stuck: [
      { see: '入弯那一段，总是糊的', why: '先拧了脚，后来才立刃。', go: 'railroad', run: 0, more: 'carve-garland' },
      { see: '弯中外侧板打滑', why: '人倒进弯里，重量在内脚上。', go: 'pole-drag', run: 0, more: 'crab' },
      { see: '角度怎么都上不去', why: '只敢倾脚踝，胯没有往弯里走。', go: 'boot-touch', run: 1, more: 'knee-push' },
      { see: '越刻越快', why: '弯没有刻完整。', go: 'j-turn', run: 1 },
    ],
  },
  {
    id: 'dynamic',
    no: 7,
    name: '动态刻滑',
    short: '动态',
    tier: '高级以上',
    official: '国标 9 级的刻滑',
    fit: '能刻出干净的双轨，想要更快、更大的角度。',
    goal: '换弯时人低、弯中腿长，速度和角度一起上去。',
    run: 'black',
    badge: '蓝道、黑道',
    terrain: '人少的蓝道、较缓的黑道',
    demo: {
      T: 6.6, v: 8.8, A: 62, slope: 15, skid: 0, knee: 7, sharp: 0.8, ang: 0.72, tilt: 4, sep: 0.45, out: 0.86,
      flexA: 0.22, flexT: 0.64, flexLag: 0, wedge: 0, tipLead: 0.17, lead: 0.02, plant: true, poles: true, stance: 0.35,
    },
    exam: {
      how: '趁人少，在蓝道上连续刻大弯。',
      items: ['连续 8 个大弯，全程都是细线', '回头看，板头朝山下以前，已经是两条细线', '换弯时，头不往上顶', '随时能收小弯、减速、停下'],
    },
    stuck: [
      { see: '换弯时，人被抛起来', why: '站起来换弯，板子一下子没了压力。', go: 'retraction', run: 1, more: 'outrigger' },
      { see: '弯中外脚撑不住', why: '重量没有全在外脚上。', go: 'one-ski', run: 1, more: 'skate-arc' },
      { see: '不敢往山下倒', why: '没有试过站着旧外脚滚过去。', go: 'white-pass', run: 1, more: 'inside-ski' },
      { see: '弯的上半段没有角度', why: '换弯以后，等了太久才立刃。', go: 'gs-carve', run: 1, more: 'edge-jump' },
    ],
  },
];

export const stageById = (id: string) => STAGES.find((s) => s.id === id);
