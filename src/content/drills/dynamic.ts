import type { ClipSpec } from '../../engine/motion';
import type { Drill } from '../types';
import { INSIDE_ARC, TURN_STOP } from '../moves';
import { A_FRAME, BACKSEAT, FALL_IN } from '../presets';
import { stageById } from '../stages';

const demo = stageById('dynamic')!.demo;
const mid = stageById('carve')!.demo;

/** 一只脚直滑，滑到自己停，再放下另一只 */
const GLIDE_OUT: ClipSpec = {
  T: 8, loop: 'once', slope: 4, dir: 0, speed: [[0, 3.2], [0.2, 3.1], [0.6, 1.7], [0.82, 0.3], [0.88, 0], [1, 0]], torso: 0,
  flex: [[0, 0.3], [0.5, 0.4], [1, 0.32]], loadR: [[0, 0.5], [0.07, 1], [0.93, 1], [1, 0.6]], liftL: [[0, 0], [0.06, 0], [0.12, 0.14], [0.9, 0.14], [0.96, 0]],
};
/** 只刻一个弯：重量先换到外脚，内脚整块提起来，一直提到停 */
const ONE_FOOT_STOP: ClipSpec = {
  ...TURN_STOP, yaw: [[0, -62], [0.1, -61], [0.36, 3], [0.62, 82], [0.77, 100], [1, 100]], plantL: undefined,
  loadR: [[0, 0.3], [0.08, 1], [0.9, 1], [1, 0.76]], liftL: [[0, 0], [0.07, 0], [0.14, 0.12], [0.88, 0.12], [0.95, 0]],
};
/** 直滑着收腿：先站高，一下把膝盖收上来，再慢慢站高 */
const PULL_UP: ClipSpec = { T: 4, loop: 'cycle', slope: 7, dir: 0, speed: 4.4, torso: 0, flex: [[0, 0.12], [0.2, 0.08], [0.31, 0.84], [0.46, 0.84], [0.92, 0.12]] };
/** 只做一个内脚起弯：站着旧外脚滚过去，板头快朝山下，再放下新外脚 */
const LATE_STOP: ClipSpec = {
  ...TURN_STOP, yaw: [[0, -62], [0.1, -61], [0.36, 3], [0.62, 84], [0.77, 100], [1, 100]], plantL: undefined,
  loadR: [[0, 0.24], [0.04, 0], [0.29, 0], [0.4, 0.86], [0.8, 0.8], [1, 0.76]],
  liftR: [[0, 0], [0.03, 0], [0.09, 0.11], [0.24, 0.11], [0.31, 0]], tailR: [[0, 0], [0.03, 0], [0.09, 6], [0.24, 6], [0.31, 0]],
};

export const DYNAMIC: Drill[] = [
  {
    id: 'one-ski',
    stage: 'dynamic',
    title: '单脚刻滑',
    alias: ['鹤弯进阶', '外脚单脚弯', 'Outside Ski Turn'],
    aim: 'outside',
    goal: '内脚整块离地，外脚一只刻完整个弯。',
    act: '内脚从头到尾离开雪面，只用外侧板的刃把弯刻完。',
    back: 'stork',
    why: '这是鹤弯的下一步：速度更快，刃立得更多，内侧板整块离地。速度一快，弯中的力几乎都压在外脚上。单脚撑得住，双脚才敢加角度。',
    terrain: { run: 'blue', note: '先在缓蓝道，压过的雪面' },
    motion: {
      kind: 'turns',
      spec: { ...mid, T: 7.2, v: 5.4, A: 54, slope: 11, skid: 4, knee: 5, sharp: 1, ang: 0.85, tilt: 7, sep: 0.5, out: 0.95, flexA: 0.38, flexT: 0.3, plant: false, inside: { lift: 0.12, from: -0.02, to: 0.84 } },
    },
    view: 'front',
    overlays: ['load'],
    steps: [
      '进弯前，先把重量全部移到新的外脚上。',
      '抬起内脚，整块板离地，和外侧板平行。',
      '外脚滚到新刃，撑住。内脚整个弯都不放下来。',
      '弯尾放下，换脚，抬另一只。从慢速、缓坡开始，不晃了再加速度。',
    ],
    beats: [[0.07, '外脚滚上新刃'], [0.16, '撑住，内脚不放'], [0.35, '放下，重量换过去'], [0.47, '整块抬起另一只']],
    cues: [
      { say: '整块板离地', feel: '板头板尾一样高，说明人站在正中间。', view: 'side', part: 'inside', overlays: ['com'] },
      { say: '站满外脚', feel: '脚弓正中发力，脚趾没有抠着鞋底。', view: 'front', part: 'outside' },
      { say: '内侧胯提起来', feel: '内脚是从胯提上来的，上身没有歪。', view: 'front', part: 'hips' },
    ],
    mistakes: [
      {
        name: '倒进弯里',
        looks: '内脚刚抬起来，就得落地救自己。',
        why: '还没站到新的外脚上，身体已经往弯里走了。',
        fix: '换弯时先把重量全换过去，再抬。',
        view: 'front', part: 'chest',
        turn: { ...FALL_IN, inside: { lift: 0.09, from: -0.02, to: 0.34 } },
      },
      {
        name: '仰着抬',
        looks: '板头翘得高，板尾还在雪里。',
        why: '用大腿把脚往上拽，人往后坐来配重。',
        fix: '小腿压住鞋舌，把整块板平着提起来。',
        view: 'side', part: 'inside',
        turn: { ...BACKSEAT, arms: 'ready', inside: { lift: 0.14, tail: -9, from: -0.02, to: 0.84 } },
      },
    ],
    runs: [
      {
        focus: '一只脚滑到停', how: '在最缓的绿道上直滑，一只脚滑到自己停，再换另一只。',
        dose: '左右各 2 趟', check: '滑到停都没有放下来？',
        stuck: { why: '重心偏在脚的里侧或后面，越滑越晃。', fix: '脚掌踩满，膝盖弯着，两手往旁边张开一点。' },
        demo: {
          clip: GLIDE_OUT,
          beats: [[0, '直着滑，站到右脚上'], [0.07, '提起左脚'], [0.3, '小腿贴着鞋舌，等它慢下来'], [0.88, '停住了，再放下']],
        },
      },
      {
        focus: '抬着滑完一个弯', how: '一次只做一个弯，做完停下。',
        dose: '左右各 4 个', check: '内脚全程没碰到雪？',
        stuck: { why: '进弯时人先倒了，只好放下内脚来救。', fix: '换弯时先把重量全换过去，站稳了再滚到新刃。', see: 0 },
        demo: { clip: ONE_FOOT_STOP, view: 'quarter', beats: [[0, '重量换到外脚'], [0.07, '整块提起内脚'], [0.16, '外脚滚上刃，撑住'], [0.6, '横过来，慢下来'], [0.85, '停住了，再放下']] },
      },
      {
        focus: '连起来', how: '换弯时落下、换脚，连续 6 个弯。',
        dose: '4 趟', check: '弱的那一侧也撑住了？',
        stuck: { why: '弱侧换脚时没站稳，就急着进弯。', fix: '弱侧单独多做几个，再连起来。', see: 0 },
      },
    ],
    pass: ['连续 6 个弯，内脚都没有中途落地', '外侧板的线是圆的，没有断', '左右两侧差不多稳'],
    trace: '每个弯只有一条线，换弯处两条线交接。',
    caution: '第 1 步只在坡底平的绿道做。第 2 步先看清山上。单脚不好刹车，速度别快。',
    sources: ['psia', 'canada', 'youth'],
  },
  {
    id: 'white-pass',
    stage: 'dynamic',
    title: '内脚起弯',
    alias: ['White Pass Turn'],
    aim: 'rhythm',
    goal: '敢站在旧的外脚上滚过去，提前进入新弯。',
    act: '弯尾站着旧外脚滚过去，板头快朝山下再换脚。',
    back: 'one-ski',
    why: '平时还是先站新的外脚，这个练习故意倒过来：进弯时先站在内脚上，外脚晚一点落下来接住你。做得出来，说明重心真的往新弯里走了。',
    terrain: { run: 'green', note: '先在宽绿道，熟了再上缓蓝道' },
    motion: {
      kind: 'turns',
      spec: { ...mid, T: 7.4, v: 5.2, A: 52, slope: 11, skid: 5, knee: 4, sharp: 1, ang: 0.8, tilt: 4, sep: 0.5, flexA: 0.4, flexT: 0.34, plant: false, late: true },
    },
    view: 'front',
    steps: [
      '弯尾还站在外脚上，抬起另一只脚，不急着换。',
      '身体往山下倒，脚下这只滚到小脚趾侧的刃。',
      '板头快朝山下时，把新的外脚放下来，重量换过去。',
      '站在新外脚上滑完，再重复。',
    ],
    beats: [[0, '站着旧外脚，滚过去'], [0.11, '新外脚还抬着'], [0.2, '放下，接住'], [0.32, '站在新外脚上滑完'], [0.42, '抬起另一只']],
    cues: [
      { say: '别急着换脚', feel: '多站半拍，旧的外脚会变成新的内脚。', view: 'front', part: 'inside' },
      { say: '往山下倒', feel: '有一点往下掉的感觉就对了，外脚会接住你。', view: 'front', part: 'hips', overlays: ['com'] },
      { say: '轻轻落下', feel: '外脚落地没有声音，落下时已经立着刃。', view: 'quarter', part: 'outside', overlays: ['edge'] },
    ],
    mistakes: [
      {
        name: '外脚放得太早',
        looks: '还没滚过去就换了脚，变成普通换弯。',
        why: '不敢单脚站着往山下倒。',
        fix: '心里数“一、二”，再放。',
        view: 'front', part: 'outside',
        turn: { late: false },
      },
      {
        name: '往后坐着倒',
        looks: '重心在后面，脚滚不过去。',
        why: '往山下倒的时候，屁股留在了后面。',
        fix: '倒的方向是前下方，让肚脐带头。',
        view: 'side', part: 'hips',
        turn: BACKSEAT,
      },
    ],
    runs: [
      {
        focus: '站内脚画小弧', how: '缓坡，先用内脚画一个小弧，感觉小脚趾侧的刃。',
        dose: '左右各 3 次', check: '内脚撑得住一小段？',
        stuck: { why: '从来没用过小脚趾侧的刃，一踩就晃。', fix: '先看山上，再横穿雪道，只站山上脚走一段，找到小脚趾侧咬住雪的感觉。' },
        demo: { clip: INSIDE_ARC, view: 'quarter', overlays: ['load'], beats: [[0, '斜着滑起来'], [0.08, '站到山上脚，抬起另一只'], [0.28, '往小脚趾侧倾，等它拐'], [0.86, '快停时放下']] },
      },
      {
        focus: '滚过去，再放下', how: '一次只做一个，做完停。',
        dose: '左右各 4 次', check: '放下外脚时，板头已经快朝山下了？',
        stuck: { why: '觉得要倒，就提前把脚放下来接。', fix: '坡再缓一点，心里数“一、二”，再放。', see: 0 },
        demo: { clip: LATE_STOP, view: 'quarter', beats: [[0, '站着旧外脚，抬起另一只'], [0.09, '往山下倒，滚过去'], [0.24, '快朝山下了，放下接住'], [0.4, '站在新外脚上滑完'], [0.85, '停住']] },
      },
      {
        focus: '连起来', how: '连续 4 到 6 个，节奏放慢。',
        dose: '4 趟', check: '换脚时没有突然掉下去？',
        stuck: { why: '外脚落地时还没有立刃，踩空了一下。', fix: '外脚落下以前，先把脚踝倾好。' },
      },
    ],
    pass: ['连续 4 个弯，都撑到板头快朝山下再换脚', '换脚时，身体没有上下跳', '左右都做得到'],
    trace: '每个弯，前半段只有内侧一条线。后半段，外侧那条清楚，内侧那条很浅。',
    caution: '往山下倒，一点一点来，旁边有人别做。第 1 步先看山上，快停时放下脚，踏一小步，把板子横过来，不然会往后溜。',
    sources: ['psia', 'psianw'],
  },
  {
    id: 'retraction',
    stage: 'dynamic',
    title: '屈腿换弯',
    alias: ['压缩换弯', '低重心换弯'],
    aim: 'rhythm',
    goal: '换弯时腿收得最短，弯中外腿最长。',
    act: '换弯时把腿收短，弯中把外腿伸长，头不上下跳。',
    back: 'flat-beat',
    why: '速度快了还站起来换弯，人会被抛离雪面。反过来，弯尾把腿收起来，让板子从身体下面穿过去，板就一直贴着雪。',
    terrain: { run: 'blue', note: '平整的蓝道，中等速度' },
    motion: {
      kind: 'turns',
      spec: { ...demo, T: 6.4, v: 7.4, A: 58, slope: 13, flexA: 0.2, flexT: 0.7 },
    },
    view: 'front',
    steps: [
      '弯尾不再顶着外腿，主动松开，膝盖往胸口收。',
      '人低低地从板子上方过去，板子从脚下穿到另一边。',
      '一进新弯就把腿伸出去，撑住外脚。',
      '头的高度几乎不变。',
    ],
    beats: [[0, '腿收最短，板子穿过去'], [0.09, '腿往外伸'], [0.22, '外腿最长，撑住'], [0.36, '松开，收腿']],
    cues: [
      { say: '松开，别顶', feel: '弯尾像放掉一根弹簧，腿软下来。', view: 'quarter', part: 'knees' },
      { say: '头走直线', feel: '头不上下跳，忙的是两条腿。', view: 'front', part: 'head' },
      { say: '早点伸腿', feel: '刚换完刃，腿就开始往外伸，去找雪。', view: 'back', part: 'outside', overlays: ['edge'] },
    ],
    mistakes: [
      {
        name: '站起来换弯',
        looks: '头往上顶，板子飘离了雪面。',
        why: '以前学的是站高换弯，速度一快就不管用了。',
        fix: '想象头顶上有个很低的天花板。',
        view: 'front', part: 'head',
        turn: { flexA: 0.5, flexT: 0.04, hop: { n: 2, h: 0.07 } },
      },
      {
        name: '收腿变后坐',
        looks: '屁股掉到了脚后跟后面。',
        why: '收的是屁股，不是膝盖。',
        fix: '收腿的时候手往前、往山下送，小腿别离开鞋舌。',
        view: 'side', part: 'hips',
        turn: { ...BACKSEAT, flexA: 0.4, flexT: 0.74 },
      },
    ],
    runs: [
      {
        focus: '直滑时收腿', how: '最缓的绿道直滑，先站高，再一下把膝盖往胸口收，慢慢站起来。',
        dose: '3 趟，每趟 5 次', check: '收腿那一下，板子变轻了？',
        stuck: { why: '是慢慢坐下去的，板子没有变轻。', fix: '像脚下突然踩空一样，一下就收。手留在身前，小腿别离开鞋舌。' },
        demo: { clip: PULL_UP, view: 'side', beats: [[0, '站高'], [0.2, '一下把膝盖收上来'], [0.46, '慢慢站起来']] },
      },
      {
        focus: '换弯时收腿', how: '中等速度，换弯那一下，特意把腿收到最短。',
        dose: '4 趟', check: '头没有往上顶？',
        stuck: { why: '还是习惯站起来换弯。', fix: '弯尾先松外腿，让膝盖往胸口走。', see: 0 },
        demo: { turn: { T: 7.2, v: 6.4, flexA: 0.34 }, beats: [[0, '腿最短，头不往上顶'], [0.13, '踩住新的外脚'], [0.34, '先松外腿'], [0.42, '膝盖往胸口收']] },
      },
      {
        focus: '换弯低，弯中长', how: '再加上早点伸腿，感觉腿一收一放。',
        dose: '4 趟', check: '弯中外腿是撑长的？',
        stuck: { why: '收完腿就一直蹲着，没有伸出去。', fix: '刚换完刃，外脚就往弯外伸，去找雪。' },
        demo: { view: 'quarter', beats: [[0.07, '外脚往外伸，找雪'], [0.2, '放，外腿撑到最长'], [0.36, '收，低低地过去']] },
      },
    ],
    pass: ['连续 8 个弯，看着远处，眼前的画面没有上下跳', '弯中外腿撑长，板子没有离开过雪', '换弯以后，小腿还贴着鞋舌'],
    trace: '换弯处的两条细线没有断，也没有糊。',
    sources: ['common'],
  },
  {
    id: 'gs-carve',
    stage: 'dynamic',
    title: '大弯刻滑',
    alias: ['国标 9 级', 'GS 弯'],
    aim: 'edge',
    goal: '高速、大弯、全程刻住。',
    act: '宽道上刻大弯，低低换弯，早早立刃，全程细线。',
    back: 'carve',
    why: '前面的每一项都在这里合起来：外脚、分离、早立刃、低换弯。国标九级考的就是它。',
    terrain: { run: 'blue', note: '人少、宽、压过的蓝道。刻稳了，再上缓黑道' },
    motion: { kind: 'turns', spec: { ...demo, T: 7.6, v: 10, A: 58, flexT: 0.58 } },
    view: 'front',
    steps: [
      '低低地换弯，早早立刃。',
      '弯的上半段就把外腿撑长，胯往弯里放。',
      '弯中上身稳住，外侧腰折住，肩膀别跟着倒。',
      '弯尾慢慢松开，别一直锁着不放。',
    ],
    beats: [[0, '低换弯'], [0.05, '立刃'], [0.14, '外腿撑长'], [0.25, '胯往里，肩往外'], [0.38, '慢慢松开']],
    cues: [
      { say: '上半段就立住', feel: '板头朝山下的时候，角度已经最大。', view: 'back', part: 'shins', overlays: ['edge'] },
      { say: '胯往里，肩往外', feel: '外侧腰折住，外脚踩得最实。', view: 'front', part: 'hips', overlays: ['com'] },
      { say: '出弯就松', feel: '弯滑完马上放，这股力会把你送进下一个弯。', view: 'quarter', part: 'knees' },
    ],
    mistakes: [
      {
        name: '全靠倒',
        looks: '整个人像棍子一样倒进去，外侧板一滑就摔。',
        why: '速度够了就放心往里倒，忘了上身要留在外脚上方。',
        fix: '先减速度，做两趟“拖杖弯”，把肩膀找回来。',
        view: 'front', part: 'chest',
        turn: { ang: 0, tilt: -2, out: 0.56 },
      },
      {
        name: '角度来得晚',
        looks: '上半段没有刃，弯尾一下压死，雪往外喷。',
        why: '怕上半段加速，不敢早立刃。',
        fix: '换弯以后第一件事，就是倾脚踝。',
        view: 'back', part: 'shins',
        turn: { lead: -0.055, skid: 14, skidLag: 0.06, sharp: 1.5 },
      },
      {
        name: 'A 字腿',
        looks: '外腿压进去了，内膝挡在中间。',
        why: '外腿使劲，内腿没有跟着让开。',
        fix: '内膝让开，带头往弯里倒。',
        view: 'front', part: 'knees',
        turn: A_FRAME,
      },
    ],
    runs: [
      {
        focus: '慢速，先刻干净', how: '用七成速度热身，检查两条线。',
        dose: '2 趟', check: '两条线都干净？',
        stuck: { why: '腿还没热开，入弯就先拧了。', fix: '退回去滑一趟基础刻滑，线干净了再加速。' },
        demo: { turn: { T: 8.4, v: 7, A: 52 } },
      },
      {
        focus: '上半段就立住', how: '注意板头朝山下以前的那一段。',
        dose: '4 趟', check: '弯的上半段，角度已经出来了？',
        stuck: { why: '换弯以后，等了太久才立刃。', fix: '板子一放平，脚踝马上往新弯里倾。', see: 1 },
        demo: { view: 'back', overlays: ['edge'], beats: [[0, '板子一平，脚踝就倾'], [0.12, '还没朝山下，刃已立住'], [0.24, '朝山下，刃最大'], [0.38, '慢慢松开']] },
      },
      {
        focus: '出弯就松', how: '弯尾主动放，低低地换弯。',
        dose: '4 趟', check: '没有在弯尾卡住，或者被甩出去？',
        stuck: { why: '弯尾还死压着，力没有地方去。', fix: '板子快横过来时，先软外腿，让人从板子上方过去。' },
        demo: { view: 'quarter', beats: [[0, '人从板子上面过去'], [0.1, '立刃，撑住'], [0.32, '快横过来，软外腿'], [0.42, '低低地换弯']] },
      },
      {
        focus: '整条道连起来', how: '状态好再滑整条道，腿累了就停。',
        dose: '2 趟', check: '最后几个弯，和前面一样干净？',
        stuck: { why: '腿累了，角度和承重都跟不上。', fix: '分成两段滑，中间停下来歇。累了就收工。' },
      },
    ],
    pass: ['蓝道上连续 8 个大弯，全程细线', '速度上来以后，仍然能提前立刃', '随时能收小弯、减速、停下'],
    trace: '两条又长又细的弧线，中间没有断，也没有糊。',
    caution: '速度很快。戴好头盔，选人少的时段和一眼能看到底的雪道，看不清前方就减速。',
    sources: ['cn2019', 'psia'],
  },
];
