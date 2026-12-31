import type { ClipSpec, Leg } from '../../engine/motion';
import type { Drill } from '../types';
import { TRAVERSE } from '../drills/stem';
import { INSIDE_ARC, STEP_ARC, skating, traverseStep, uphillArc } from '../moves';
import { BACKSEAT, BACKSEAT_CLIP } from '../presets';
import { stageById } from '../stages';

const demo = stageById('dynamic')!.demo;
const mid = stageById('carve')!.demo;

/* ------------------------------------------------- 推胯举手 */
const SCHLOPY = { ...mid, T: 7, v: 6.6, A: 46, slope: 10, ang: 1.05, sep: 0.45, out: 0.88, arms: 'raise' as const, poles: false, plant: false, flexA: 0.42, flexT: 0.4, tipLead: 0.12 };
/** 横着站在坡上，山下手推胯，山上手举高 */
const PUSH_STILL: ClipSpec = {
  T: 6.4, loop: 'cycle', slope: 10, dir: 90, speed: 0, yaw: 84, arms: 'raise', poles: false, tipLead: 0.1, flex: 0.42, torso: 46,
  turn: [[0, 0], [0.04, 0], [0.24, 1], [0.71, 1], [0.94, 0]], edge: [[0, 9], [0.04, 9], [0.24, 18], [0.71, 18], [0.94, 9]],
  torsoLean: [[0, -4], [0.04, -4], [0.24, -18], [0.71, -18], [0.94, -4]], loadR: [[0, 0.6], [0.04, 0.6], [0.24, 0.86], [0.71, 0.86], [0.94, 0.6]],
};
/** 只刻一个弯，拐到停 */
const PUSH_ARC: ClipSpec = {
  ...uphillArc(34, 5.8, 4.8, 0), arms: 'raise', poles: false, turn: [[0, 0], [0.12, 0], [0.42, 1], [1, 1]],
  torsoLean: [[0, -3], [0.16, -4], [0.42, -13], [0.8, -17], [1, -14]],
};

/* ------------------------------------------------- 伸外腿 */
const OUTRIGGER = { ...mid, T: 7, v: 6.4, A: 48, slope: 11, stance: 0.3, spread: 0.4, out: 0.22, flexA: 0.92, flexT: 0.34, plant: false };
/** 斜着滑，站在山上脚上，把山下腿慢慢伸出去再收回来 */
const REACH_OUT: ClipSpec = {
  ...TRAVERSE, T: 6,
  stance: [[0, 0.3], [0.16, 0.3], [0.42, 0.76], [0.66, 0.76], [0.92, 0.3]], loadR: [[0, 0.6], [0.16, 0.36], [0.36, 0.12], [0.7, 0.12], [0.96, 0.6]],
  flex: [[0, 0.32], [0.16, 0.44], [0.42, 0.86], [0.66, 0.86], [0.94, 0.32]], torsoLean: [[0, -6], [0.4, -2], [0.7, -2], [1, -6]],
};

/* ------------------------------------------------- 只用内脚 */
const INSIDE = { ...mid, T: 7.4, v: 4.2, A: 42, slope: 10, skid: 6, knee: 4, ang: 0.66, tilt: 0, plant: false, flexA: 0.44, flexT: 0.26, out: 0.06, inside: { lift: 0.12, tail: 6, outer: 1, from: 0.14 } };
/** 横穿，只站山上脚 */
const UPHILL_FOOT: ClipSpec = {
  T: 5.4, loop: 'once', slope: 11, dir: 70, speed: 3, yaw: 71, edge: 8, torso: 40, torsoLean: [[0, -6], [0.2, -1], [0.82, -1], [1, -5]], tipLead: 0.09,
  loadR: [[0, 0.7], [0.12, 0.2], [0.2, 0], [0.82, 0], [0.96, 0.6]],
  liftR: [[0, 0], [0.16, 0], [0.28, 0.12], [0.76, 0.12], [0.88, 0]], tailR: [[0, 0], [0.16, 0], [0.28, 8], [0.76, 8], [0.88, 0]],
  flex: [[0, 0.32], [0.2, 0.38], [0.8, 0.38], [1, 0.32]],
};

/* ------------------------------------------------- 跨步进弯 */
/** 跟过来的那只脚，落得靠后、靠外一点：转到弯尾，两块板还隔着一脚宽 */
const SKATE_ARC: ClipSpec = { ...STEP_ARC, steps: STEP_ARC.steps!.map((s) => (s.side < 0.5 ? { ...s, side: 0.35, fwd: -0.15 } : s)) };

/* ------------------------------------------------- 左右跳刃 */
const EDGE_JUMP = { ...mid, T: 1.9, v: 4.4, A: 15, slope: 10, skid: 5, knee: 8, lead: 0.05, ang: 0.95, sep: 1, plant: false, flexA: 0.44, flexT: 0.3, hop: { n: 2, h: 0.09 } };
/** 平地上，两只脚一起左右跳 */
const SIDE_HOP: ClipSpec = {
  T: 2, loop: 'cycle', slope: 0, yaw: 0, torso: 0, flex: 0.34, hops: [[0.06, 0.1], [0.56, 0.1]], still: true, bias: 0.5,
  // 只在空中横移，落地就停。往回跳用负的速度，方向不变，雪上才不会多出一圈印子
  dir: 90, speed: [[0.058, 0], [0.07, 1.6], [0.19, 1.6], [0.202, 0], [0.558, 0], [0.57, -1.6], [0.69, -1.6], [0.702, 0]],
  edge: [[0, 13], [0.07, 12], [0.19, -13], [0.5, -13], [0.57, -12], [0.69, 13]], loadR: [[0, 0.35], [0.19, 0.65], [0.5, 0.65], [0.69, 0.35]],
};

/* ------------------------------------------------- 小弯刻滑 */
const SHORT_CARVE = { ...demo, T: 2.9, v: 5.6, A: 44, slope: 12, skid: 0, sep: 0.8, ang: 0.82, flexA: 0.32, flexT: 0.62, tipLead: 0.12, stance: 0.33 };
/** 从平时的刻滑弯，一个比一个小。最后一个先放大，才接得回开头 */
const TIGHTER: Leg[] = [
  { T: 6, v: 6.5, A: 53, sep: 0.45 },
  { T: 5, v: 6.2, A: 50, sep: 0.55 },
  { T: 4.1, v: 5.9, A: 47, sep: 0.66 },
  { T: 3.4, v: 5.6, A: 44, sep: 0.76 },
  { T: 2.9, v: 5.5, A: 43, sep: 0.8 },
  { T: 4.8, v: 5.5, A: 43, sep: 0.62 },
];

export const MORE_DYNAMIC: Drill[] = [
  {
    id: 'schlopy',
    stage: 'dynamic',
    extra: true,
    title: '推胯举手弯',
    alias: ['Schlopy Drill'],
    aim: 'edge',
    goal: '用手教会身体：胯进弯，肩膀留在外面。',
    act: '不拿杖刻中弯，外侧手把胯往弯里推，内侧手举过头顶。',
    back: 'boot-touch',
    why: '想加角度，很多人整个人往里倒。这里手来帮忙：外侧手推着胯进弯，内侧手一举高，肩膀就倒不下去，腰自己折出角度。',
    terrain: { run: 'blue', note: '平整的缓蓝道，不拿杖' },
    motion: { kind: 'turns', spec: SCHLOPY },
    view: 'front',
    reach: 1.16,
    steps: [
      '雪杖插在坡边，空着手滑起来。',
      '一进弯，外侧手按住外侧的胯，慢慢往弯里推。',
      '内侧手同时举高，举过头顶，把内侧的腰拉长。',
      '弯尾两只手一起慢慢放下，换弯，再换手。',
    ],
    beats: [[0, '两手在中间，换刃'], [0.07, '外侧手推胯，内侧手往上举'], [0.24, '胯在里，肩膀在外'], [0.41, '慢慢放下，换手']],
    cues: [
      { say: '手推着胯走', feel: '胯先进弯，肩膀还在外脚上方，外侧腰折了起来。', view: 'front', part: 'hips', overlays: ['com'] },
      { say: '脚踝一直弯着', feel: '推胯的时候，两条小腿还压着鞋舌。', view: 'side', part: 'shins' },
    ],
    mistakes: [
      {
        name: '换手太快',
        looks: '两只手一下甩过去，上身也跟着晃。',
        why: '急着做出下一个姿势，换弯那一段没有了。',
        fix: '换弯时两只手先在胸前停半拍，再慢慢分开。',
        view: 'front', part: 'hands',
        turn: { sharp: 0.3, twist: 18, ang: 0.5, tilt: -4 },
      },
      {
        name: '推成了坐下去',
        looks: '胯没有往弯里走，屁股掉到了脚后跟后面。',
        why: '脚踝伸直了，胯只能往后跑。',
        fix: '先弯脚踝，再往侧面推。推的方向是弯里，不是后面。',
        view: 'side', part: 'hips',
        turn: { ...BACKSEAT, fore: -0.32, pitch: -0.46, flexA: 0.72, arms: 'raise' },
      },
    ],
    runs: [
      {
        focus: '站着先摆一次', how: '横着站在坡上，山下手推胯，山上手举高，停三秒。',
        dose: '左右各 5 次', check: '山下那条腿，明显变重了？',
        stuck: { why: '举手的时候，整个人往山上歪了。', fix: '肩膀往山下靠，只让胯往山上去。' },
        demo: { clip: PUSH_STILL, beats: [[0, '横着站稳'], [0.05, '山下手推胯，山上手举高'], [0.24, '停三秒'], [0.72, '慢慢放下']] },
      },
      {
        focus: '一次只刻一个弯', how: '斜着出发，推胯举手，往山上刻到停。',
        dose: '左右各 4 次', check: '停下来以前，外侧板没有打滑？',
        stuck: { why: '手推得太早，板子还没立住，胯先过去了。', fix: '先倾脚踝，觉得刃咬住了，再推胯。' },
        demo: { clip: PUSH_ARC, view: 'quarter', beats: [[0, '斜着滑起来'], [0.12, '倾脚踝，推胯举手'], [0.42, '保持住，等它刻过去'], [0.84, '自己停住']] },
      },
      {
        focus: '连起来，慢慢换手', how: '连着刻中弯，每次换弯都用一秒钟换手。',
        dose: '4 趟', check: '换手的时候，上身没有晃？',
        stuck: { why: '弯和弯之间没有留时间，手只好甩过去。', fix: '弯滑大一点。放平的时候，两只手正好经过胸前。', see: 0 },
      },
    ],
    pass: ['连续 8 个弯，内侧手每次都举过头顶', '拿回雪杖以后，外侧腰还折得出来'],
    trace: '两条细线，弯中最清楚，换弯处没有甩开的痕迹。',
    caution: '不拿杖，坡要缓，人要少，手举到舒服就行。第 2 步先看山上，快停时踏一小步，把板子横过来，不然会往后溜。',
    sources: ['usst'],
  },
  {
    id: 'inside-ski',
    stage: 'dynamic',
    extra: true,
    title: '内脚弯',
    alias: ['只用内脚滑', 'Inside Ski Turn'],
    aim: 'stand',
    goal: '站在内脚上，也能把弯滑圆。',
    act: '滑中弯，抬起外脚，只用内脚的小脚趾侧把弯滑完。',
    back: 'early-switch',
    why: '内脚平时只是跟着走，真要靠它，往往站不住。角度大的时候，外脚偶尔会滑掉。内脚接得住，就没那么容易摔。',
    terrain: { run: 'green', note: '平整的绿道或缓蓝道，慢慢滑' },
    motion: { kind: 'turns', spec: INSIDE },
    view: 'front',
    overlays: ['load'],
    steps: [
      '从斜滑降开始，换到山上脚，踩住小脚趾侧。',
      '抬起另一只脚，先斜着滑一段，站稳。',
      '身体往弯里去一点，脚踝往小脚趾侧倾，等板子转。',
      '弯尾放下，换到新的内脚上。',
    ],
    beats: [[0, '站上新的内脚'], [0.07, '抬起外脚'], [0.15, '往小脚趾侧倾，等它转'], [0.41, '放下，换脚']],
    cues: [
      { say: '小脚趾侧咬住雪', feel: '内脚靴子的外侧最重，像沿着一条线在走。', view: 'front', part: 'inside', overlays: ['edge'] },
      { say: '人在内脚上方', feel: '鼻子正对着内脚的脚尖。', view: 'front', part: 'hips', overlays: ['com'] },
    ],
    mistakes: [
      {
        name: '上身还留在外面',
        looks: '外脚一抬，马上又掉下来。',
        why: '平时习惯压住外脚，内脚上面没有重量。',
        fix: '先让肚脐挪到内脚上方，再抬外脚。',
        view: 'front', part: 'chest',
        turn: { ang: 1.2, tilt: 16, out: 0.7, inside: { lift: 0.09, tail: 5, outer: 1, from: 0.1, to: 0.4 } },
      },
      {
        name: '坐在内脚后面',
        looks: '板头飘着，转到一半就停住了。',
        why: '小脚趾侧不好使劲，人就往后躲。',
        fix: '内膝往前送，小腿压住鞋舌。',
        view: 'side', part: 'hips',
        turn: { ...BACKSEAT, fore: -0.31, pitch: -0.44, flexA: 0.7, A: 16 }, reroute: true,
      },
    ],
    runs: [
      {
        focus: '横穿时只站山上脚', how: '斜滑降走直线，抬起山下脚，只用山上脚站着。',
        dose: '左右各 3 次', check: '走的还是直线，没有往下掉？',
        trace: '只有山上侧一条细线，是直的。',
        stuck: { why: '山上脚是平着踩的，刃没有咬住。', fix: '脚踝往小脚趾那一侧倾一点，膝盖往山上靠。' },
        demo: { clip: UPHILL_FOOT, beats: [[0, '斜着滑'], [0.1, '换到山上脚'], [0.18, '抬起山下脚'], [0.3, '踩住小脚趾侧，走直线'], [0.78, '放下']] },
      },
      {
        focus: '一次只做一个弯', how: '只站山上脚，往山上拐到停。',
        dose: '左右各 4 次', check: '快停下以前，抬着的脚没有落地？',
        stuck: { why: '一拐起来，上身就往外躲，内脚空了。', fix: '人跟着板子往弯里去，肚脐一直在内脚上方。', see: 0 },
        demo: { clip: INSIDE_ARC, view: 'quarter', beats: [[0, '斜着滑起来'], [0.1, '换到山上脚，抬起另一只'], [0.3, '往小脚趾侧倾，等它拐'], [0.7, '往山上走'], [0.86, '快停时放下']] },
      },
      {
        focus: '连着换', how: '每个弯都站内脚，弯尾换脚，连滑 6 个弯。',
        dose: '3 趟', check: '左右两只脚都撑得住？',
        stuck: { why: '换脚的时候，两只脚一起踩，分不清了。', fix: '弯和弯之间斜着滑一段，先换好脚，再转。' },
      },
    ],
    pass: ['左右内脚，都能单独滑完一个弯', '连续 6 个弯，外脚没有提前落地'],
    trace: '每个弯只有内侧一条线，换弯处两条线交接。',
    caution: '站内脚容易往弯里倒，人多别做。出发前先看山上，第 2 步快停时放下脚，踏一小步，把板子横过来，不然会往后溜。',
    sources: ['canada', 'psianw'],
  },
  {
    id: 'outrigger',
    stage: 'dynamic',
    extra: true,
    title: '伸外腿弯',
    alias: ['Outrigger'],
    aim: 'edge',
    goal: '敢蹲低，也敢把外腿伸出去。',
    act: '弯中蹲到内脚上，把外腿往弯外伸长，外侧板轻轻贴着雪走。',
    back: 'inside-ski',
    why: '弯中外腿长、内腿短，角度才大得起来。平时外腿总是伸不出去，是因为内腿不肯弯。这里先蹲内腿，外腿自然就长了。',
    terrain: { run: 'blue', note: '平整、宽、人少的缓蓝道' },
    motion: { kind: 'turns', spec: OUTRIGGER },
    view: 'front',
    steps: [
      '进弯时先站到内脚上，踩住小脚趾侧。',
      '内腿慢慢蹲下去，人跟着变低。',
      '外腿往弯外伸长，外侧板的内刃贴着雪，不使劲。',
      '弯尾收回外腿，站起来一点，换另一边。',
    ],
    beats: [[0, '站上内脚'], [0.08, '内腿蹲下去'], [0.17, '外腿往外伸长'], [0.36, '收回来，站高一点']],
    cues: [
      { say: '先蹲，再伸', feel: '内侧大腿先变酸。外腿是空的，膝盖留一点弯。', view: 'front', part: 'inside', overlays: ['load'] },
      { say: '外侧板贴着雪', feel: '伸出去的那块板一直沙沙地响，没有翘起来。', view: 'front', part: 'outside' },
    ],
    mistakes: [
      {
        name: '人跟着外腿出去',
        looks: '腿伸出去，身体也跟过去，角度没有了。',
        why: '还没有站稳内脚，重量就被带到了外面。',
        fix: '先蹲到内脚上，觉得外脚空了，再伸。',
        view: 'front', part: 'hips',
        turn: { out: 0.72, flexA: 0.6, spread: 0.3 },
      },
      {
        name: '一屁股坐下去',
        looks: '蹲下去的时候，屁股掉到了板尾上方。',
        why: '只弯了膝盖，脚踝没有弯。',
        fix: '内侧的小腿压住鞋舌，两只手往前伸，再往下蹲。',
        view: 'side', part: 'hips',
        turn: { fore: -0.26, pitch: -0.2, arms: 'dropped' },
      },
    ],
    runs: [
      {
        focus: '斜着滑，伸山下腿', how: '斜滑降，站在山上脚上，把山下腿慢慢伸出去，再收回来。',
        dose: '左右各 4 次', check: '腿伸出去的时候，还走直线？',
        trace: '山上侧一条直线。山下侧那条很浅，分开，又收回来。',
        stuck: { why: '重量跟着山下腿跑了，板子就往下拐。', fix: '先试着把山下脚抬起来一下，抬得动再伸。', see: 0 },
        demo: { clip: REACH_OUT, beats: [[0, '斜着滑'], [0.16, '蹲到山上脚上'], [0.32, '山下腿慢慢伸出去'], [0.68, '收回来，站高']] },
      },
      {
        focus: '伸一半', how: '中弯里，内腿蹲一半，外腿伸一半。',
        dose: '3 趟', check: '伸腿的时候，外脚是空的，手也没有撑到雪？',
        stuck: { why: '蹲得太急，人往弯里掉。', fix: '弯放大，用整个上半段慢慢蹲下去。' },
        demo: { turn: { spread: 0.2, flexA: 0.66, out: 0.3 }, beats: [[0, '站上内脚'], [0.08, '蹲一半'], [0.17, '外腿伸一半'], [0.36, '收回来']] },
      },
      {
        focus: '伸到最长', how: '内腿蹲到自己还站得起来的深度，外腿伸长，膝盖留一点弯，贴着雪滑过弯中。',
        dose: '3 趟', check: '收得回来，还接得上下一个弯？',
        stuck: { why: '蹲得太深，坐住了，站不起来。', fix: '蹲的深度减一点，留着能站起来的力气。', see: 1 },
      },
    ],
    pass: ['连续 6 个弯，外腿都伸得开，膝盖没有锁死', '外侧板从头到尾没有离开雪面'],
    trace: '内侧一条深线，外侧一条很浅的线，弯中离得很远。',
    caution: '膝盖有伤的别做。第 1 步要横穿雪道，出发前先看山上。屁股别低过膝盖，手一直在身前。伸出去的板子很占地方，左右多留一点。',
    sources: ['psianw'],
  },
  {
    id: 'skate-arc',
    stage: 'dynamic',
    extra: true,
    title: '跨步进弯',
    alias: ['蹬跨步', 'Skate to Arc'],
    aim: 'outside',
    goal: '每个弯，一开始就站满新的外脚。',
    act: '弯尾从旧的外脚蹬出去，跨到山上那只脚上，再转进新弯。',
    back: 'skate',
    why: '换弯拖拖拉拉，重量就分在两只脚上，谁也不使劲。跨这一步，蹬完就得站过去，新的外脚一开始就是满的。',
    terrain: { run: 'blue', note: '平整、宽的蓝道，中等速度' },
    motion: { kind: 'clip', spec: SKATE_ARC },
    view: 'quarter',
    start: 0.36,
    steps: [
      '弯尾把外腿弯下去，像踩住一根弹簧。',
      '从外脚蹬出去，山上那只脚往上跨一步。',
      '跨过去马上站满，另一只脚收到旁边。',
      '站满的那只脚就是新的外脚，立刃，转进新弯。',
    ],
    beats: [[0, '站满新的外脚'], [0.05, '另一只脚收过来'], [0.16, '立刃，转'], [0.35, '外腿弯下去'], [0.44, '蹬出去，往山上跨'], [0.5, '站满新的外脚'], [0.55, '另一只脚收过来'], [0.66, '立刃，转'], [0.85, '外腿弯下去'], [0.94, '蹬出去，往山上跨']],
    cues: [
      { say: '蹬完就站过去', feel: '跨过去的脚一落地就变重，旧的那只脚空了。', view: 'front', part: 'feet', overlays: ['load'] },
      { say: '往高处跨', feel: '新的外脚落在更靠山上的地方，板头还斜对着前方。', view: 'top', part: 'feet' },
    ],
    mistakes: [
      {
        name: '只挪脚，没有蹬',
        looks: '脚跨过去了，人还在原来的地方。',
        why: '腿没有先弯下去，蹬不出力气。',
        fix: '弯尾先往外脚上蹲，再往山上蹬。',
        view: 'front', part: 'hips',
        clip: { flex: 0.24, bias: 0.5, torsoLean: 0, loadR: [[0, 0.4], [0.05, 1], [0.15, 1], [0.24, 0.56], [0.38, 0.56], [0.44, 1], [0.5, 0.6], [0.55, 0], [0.65, 0], [0.74, 0.44], [0.88, 0.44], [0.94, 0]] },
      },
      {
        name: '跨出去就后坐',
        looks: '脚落在前面，人坐在后面追。',
        why: '只想着把脚跨远，身体没有跟上。',
        fix: '跨的同时手往前送，让胯落在新脚的正上方。',
        view: 'side', part: 'hips',
        clip: { ...BACKSEAT_CLIP, fore: -0.2 },
      },
    ],
    runs: [
      {
        focus: '先滑几步滑冰步', how: '几乎平的地方，蹬一下，站满一只脚，滑出去。',
        dose: '2 趟，每趟 10 步', check: '每一步都站满了，才蹬下一步？',
        stuck: { why: '蹬完人还留在两脚中间。', fix: '蹬的时候，胯直接移到新的那只脚上方。', see: 0 },
        demo: { clip: skating(3, 3.1, 13), view: 'front', beats: [[0, '蹬右脚'], [0.1, '站满左脚'], [0.48, '蹬左脚'], [0.6, '站满右脚']] },
      },
      {
        focus: '斜着滑，往山上跨', how: '斜滑降，从山下脚蹬出去，往山上跨一大步，连跨三步。',
        dose: '左右各 3 趟', check: '每跨一步，都比原来高了一截？',
        stuck: { why: '落地时板子朝着山下，又滑回去了。', fix: '山上脚落地时，板头跟原来一样横着，刃先咬住。' },
        demo: { clip: traverseStep(0.34, 3, 6.5), view: 'front', beats: [[0, '踩住山下脚'], [0.07, '蹬，往山上跨，跟上'], [0.306, '再蹬，再跨'], [0.541, '再蹬，再跨'], [0.78, '站稳，斜着滑']] },
      },
      {
        focus: '跨完就转', how: '中弯，弯尾蹬一步，跨上去，马上转进新弯。',
        dose: '4 趟', check: '跨过去的那只脚，一路站到了弯尾？',
        stuck: { why: '跨过去又想两只脚一起踩，力就散了。', fix: '跨完以后，先让另一只脚悬半拍，再放下来。', see: 0 },
      },
    ],
    pass: ['连续 8 个弯，每次换弯都跨出一步', '不跨步的时候，新外脚也是一开始就站满'],
    trace: '弯和弯之间错开一截：旧线断在下面，新线从高一点的地方开始。',
    caution: '第 2 步要横穿雪道，出发前先看山上有没有人下来。',
    sources: ['canada', 'psianw'],
  },
  {
    id: 'edge-jump',
    stage: 'dynamic',
    extra: true,
    title: '左右跳刃',
    alias: ['刃到刃跳'],
    aim: 'agile',
    goal: '从这边刃跳到那边刃，上身不动。',
    act: '朝着山下，两只脚一起左右小跳，每次都用刃落地。',
    back: 'leapers',
    why: '角度大了，换刃就得快。跳着换，两只脚踝必须同时、马上倾到另一边。慢一点，落地就是平板，会打滑。',
    terrain: { run: 'green', note: '平整、雪面不硬的缓绿道' },
    motion: { kind: 'turns', spec: EDGE_JUMP },
    view: 'front',
    start: 0.3,
    steps: [
      '两脚与胯同宽，腿弯好，两只手端在身前。',
      '两只脚一起往旁边小跳，跳得低，跳得快。',
      '在空中就把脚踝往回倾好，用刃落地。',
      '落地马上弯腿接住，借着这股劲跳回来。',
    ],
    beats: [[0.06, '用刃落地，弯腿接住'], [0.37, '跳到另一边']],
    cues: [
      { say: '落地就是斜的', feel: '脚一着地就咬住，没有往旁边滑一截。', view: 'front', part: 'shins', overlays: ['edge'] },
      { say: '只有腿在两边跑', feel: '脚在下面左右换，肚脐一直在中间。', view: 'front', part: 'chest' },
    ],
    mistakes: [
      {
        name: '整个人跟着晃',
        looks: '上身左右摇，脚反而没跳出去多远。',
        why: '用肩膀带着脚走。',
        fix: '两只手端稳，只让两条腿往两边去。',
        view: 'front', part: 'chest',
        turn: { ang: -0.2, tilt: -8, sep: 0.1, twist: 8, arms: 'wide' },
      },
      {
        name: '平着落地',
        looks: '落地时板子是平的，往旁边滑了一截。',
        why: '等脚着了地，才想起来倾脚踝。',
        fix: '人还在空中，膝盖就先往回倾：往左跳，膝盖指向右边。',
        view: 'front', part: 'shins',
        turn: { knee: -18, skid: 16, flexA: 0.2, flexT: 0.14 },
      },
    ],
    runs: [
      {
        focus: '平地上左右跳', how: '站在平地，两只脚一起左右跳，落地用刃站住。',
        dose: '20 下，做 2 组', check: '每次落地，都没有往旁边滑？',
        stuck: { why: '脚踝没有倾，落地是平的。', fix: '跳得近一点。先把落地的样子摆对，再跳远。', see: 1 },
        demo: { clip: SIDE_HOP, beats: [[0, '往左跳'], [0.2, '用刃落地，站住'], [0.5, '往右跳'], [0.7, '用刃落地，站住']] },
      },
      {
        focus: '滑着慢慢跳', how: '缓坡朝着山下，跳一下，落稳，再跳下一下。',
        dose: '3 趟，每趟 10 下', check: '落地以后，板子还朝着山下走？',
        stuck: { why: '跳的时候脚也跟着拧，板子就转过去了。', fix: '脚尖一直对着山下，只往旁边挪。' },
        demo: { turn: { T: 2.8, v: 3.8, lead: 0.07, knee: 15 } },
      },
      {
        focus: '跳低一点，快一点', how: '几乎不离地，左右换得越来越快。',
        dose: '3 趟，每趟 20 下', check: '快起来以后，头还是稳的？',
        stuck: { why: '腿累了，就靠上身来甩。', fix: '头一晃就停。宁可少跳几下，每一下都用腿。', see: 0 },
        demo: { turn: { T: 1.5, hop: { n: 2, h: 0.05 } }, beats: [[0, '跳得低，换得快']] },
      },
    ],
    pass: ['连续左右跳 20 下，每一下都咬得住', '盯着坡底的一个点，它没有左右晃'],
    trace: '一左一右两排短短的斜线，中间空着。',
    caution: '朝着山下跳，速度涨得快，只在绿道做。累了就停。结冰、膝盖不舒服，就别跳。',
    sources: ['common'],
  },
  {
    id: 'short-carve',
    stage: 'dynamic',
    extra: true,
    title: '小弯刻滑',
    alias: ['短弯刻滑', 'Short Carved Turns'],
    aim: 'rhythm',
    goal: '弯变小了，雪上还是两条细线。',
    act: '在两条压雪车道宽的地方，连着刻小弯，换弯低，立刃快。',
    back: 'retraction',
    why: '刻大弯，有的是时间慢慢立刃。小弯没有。换刃快、换弯低、上身不动，三样都到位，板子才来得及自己转回来。',
    terrain: { run: 'blue', note: '平整、不太陡、人少的蓝道。用转弯半径小的板，更容易' },
    motion: { kind: 'turns', spec: SHORT_CARVE },
    view: 'front',
    steps: [
      '先滑几个平时的刻滑弯，把速度带起来。',
      '弯尾松开外腿，膝盖往胸口收，人低低地过去。',
      '两只脚踝马上滚到新刃，腿往外伸。',
      '板子一弹回来就放，接下一个，拍子要匀。',
    ],
    beats: [[0, '低低过去，换刃'], [0.09, '腿往外伸，撑住'], [0.3, '松开，收腿']],
    cues: [
      { say: '换刃要早', feel: '板子还横着，脚踝已经倾到新的那一边了。', view: 'front', part: 'shins', overlays: ['edge'] },
      { say: '上身挂在中间', feel: '两条腿在下面左右甩，上身只管往山下走。', view: 'back', part: 'chest' },
    ],
    mistakes: [
      {
        name: '弯一小就拧',
        looks: '两条细线变成了一片片刷痕。',
        why: '等不及板子自己转，就用脚去扫。',
        fix: '弯放大一点，刃立得早一点，等它自己回来。',
        view: 'top', part: 'feet',
        turn: { skid: 26, skidLag: 0.03 },
      },
      {
        name: '站起来换弯',
        looks: '换弯时人往上蹿，板子飘了一下。',
        why: '弯尾腿顶直了，板子一下没了压力。',
        fix: '弯尾先软外腿，让膝盖上来，头别上来。',
        view: 'side', part: 'knees',
        turn: { flexA: 0.56, flexT: 0.04, hop: { n: 2, h: 0.06 } },
      },
    ],
    runs: [
      {
        focus: '脚踝快快地滚', how: '最缓的绿道上，不求拐弯，两只脚踝一左一右快快地滚。',
        dose: '3 趟', check: '两条线都是细的，没有刮糊？',
        trace: '两条细线，差不多是直的，微微左右弯。',
        stuck: { why: '想拐弯，就又用脚去拧了。', fix: '脚尖对着山下不动，只让膝盖左右倒。' },
        demo: { turn: { T: 2.6, v: 5, A: 13, slope: 8, flexA: 0.32, flexT: 0.3, plant: false, sep: 0.9 }, beats: [[0, '脚踝滚过去'], [0.12, '咬住，马上滚回来']] },
      },
      {
        focus: '一个比一个小', how: '从平时的刻滑弯开始，一个比一个小，线糊了就停。',
        dose: '4 趟', check: '线糊掉以前，弯已经小了一半？',
        stuck: { why: '一下子收得太多，来不及立刃。', fix: '每个弯只比上一个小一点点，拍子跟着快一点。', see: 0 },
        demo: { move: { kind: 'line', spec: SHORT_CARVE, seq: TIGHTER }, view: 'back', beats: [[0, '平时的刻滑弯'], [0.23, '小一点'], [0.42, '再小一点'], [0.7, '最小的弯'], [0.82, '放大，再来一遍']] },
      },
      {
        focus: '连刻 10 个', how: '两条压雪车道宽，拍子匀匀地连刻 10 个小弯。',
        dose: '3 趟', check: '第 10 个弯，还是两条细线？',
        stuck: { why: '越滑越快，人被甩在后面，只好站起来换弯。', fix: '换缓一点的坡。每个弯多刻一点，再换下一个。', see: 1 },
      },
    ],
    pass: ['两条压雪车道宽以内，连续 10 个小弯都是细线', '换弯时，头没有上下跳'],
    trace: '两条细线，一串小小的 S，换弯处没有断，也没有糊。',
    caution: '弯小、劲大，腿累了就收工。只在平整、人少的雪道上做。',
    sources: ['common'],
  },
];
