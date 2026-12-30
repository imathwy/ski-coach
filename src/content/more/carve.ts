import type { ClipSpec } from '../../engine/motion';
import type { Drill } from '../types';
import { CRAB, SWIZZLE } from '../moves';
import { A_FRAME, FALL_IN } from '../presets';
import { stageById } from '../stages';

const demo = stageById('carve')!.demo;

/** 只画一个葫芦：直滑，分开，合拢，再直滑 */
const ONE_SWIZZLE: ClipSpec = {
  T: 6, loop: 'once', slope: 4, dir: 0, speed: 2.4, stance: 0.24, loadR: 0.5, torso: 0,
  yawL: [[0, 0], [0.16, 0], [0.26, 2.1], [0.33, 2.7], [0.41, 2.1], [0.5, 0], [0.59, -2.1], [0.67, -2.7], [0.74, -2.1], [0.84, 0], [1, 0]],
  yawR: [[0, 0], [0.16, 0], [0.26, -2.1], [0.33, -2.7], [0.41, -2.1], [0.5, 0], [0.59, 2.1], [0.67, 2.7], [0.74, 2.1], [0.84, 0], [1, 0]],
  inner: [[0, 0], [0.12, 0], [0.21, -8], [0.3, -6], [0.42, 11], [0.58, 12], [0.72, -6], [0.8, -5], [0.88, 0], [1, 0]],
  flex: [[0, 0.24], [0.16, 0.24], [0.5, 0.42], [0.86, 0.24], [1, 0.24]],
};
/** 一只脚走直线，另一只脚画半个葫芦；前半圈右脚画，后半圈左脚画 */
const half = (t: ClipSpec['yawL'], from: number, k = 1): [number, number][] => [
  ...(from > 0 ? [[0, 0], [from - 0.02, 0]] as [number, number][] : []),
  ...(t as [number, number][]).map(([p, x]): [number, number] => [from + p / 2, x * k]),
  ...(from > 0 ? [] : [[0.5, 0], [0.98, 0]] as [number, number][]),
];
const SOLO_EDGE: [number, number][] = [[0, 0], [0.06, -8], [0.2, -8], [0.44, 11], [0.68, 12], [0.9, -4], [0.98, 0]];
const SWIZZLE_SOLO: ClipSpec = {
  ...SWIZZLE, T: 7, inner: 0, yawR: half(SWIZZLE.yawR, 0), yawL: half(SWIZZLE.yawL, 0.5),
  edgeR: half(SOLO_EDGE, 0), edgeL: half(SOLO_EDGE, 0.5, -1), loadR: [[0, 0.5], [0.1, 0.36], [0.4, 0.36], [0.5, 0.5], [0.6, 0.64], [0.9, 0.64]],
};
/** 用脚跟去推：板头不动，板尾横着刮出去，再硬拽回来 */
const PUSHED: Partial<ClipSpec> = { yawL: undefined, yawR: undefined, wedge: [[0, 1], [0.25, 12], [0.5, 15], [0.75, 8]], inner: 0, stance: 0.24 };

/** 只往一边走：从八字直滑，站到右脚上，一路往左斜着走 */
const CRAB_ONE: ClipSpec = {
  T: 5, loop: 'once', slope: 9, dir: [[0, 0], [0.18, 0], [0.34, 12], [1, 12]], speed: 2.5, yaw: 0, wedge: 12, wedgeEdge: 17,
  edge: [[0, 0], [0.18, 0], [0.34, 9], [1, 9]], loadR: [[0, 0.5], [0.18, 0.5], [0.34, 0.92], [1, 0.92]], torso: 0, head: 0,
  torsoLean: [[0, 0], [0.18, 0], [0.34, -5], [1, -5]], flex: 0.42, stance: 0.34,
};

/** 换得快的螃蟹步：换脚占的时间放宽，人才不会被甩出去 */
const swap = (a: number, b: number): [number, number][] => [[0, a], [0.32, a], [0.5, b], [0.82, b]];
const CRAB_QUICK: ClipSpec = { ...CRAB, T: 3.6, dir: swap(12, -12), edge: swap(9, -9), loadR: swap(0.9, 0.1), torsoLean: swap(-5, 5) };

/** 横穿时重复 n 次：每一次写一遍，再首尾接起来 */
const row = (n: number, first: number, last: number, one: [number, number][]): [number, number][] => [
  [0, first], ...Array.from({ length: n }, (_, i) => one.map(([p, x]): [number, number] => [(i + p) / n, x])).flat(), [1, last],
];
/** 刻滑花环：板头朝哪就往哪走，所以不写 yaw，雪痕才是两条细线。low 是板头最朝下时，离正下方还差几度 */
const carved = (v: number, n: number, low: number, beat = 3.4): ClipSpec => ({
  T: beat * n, loop: 'once', slope: 11, torsoLean: -5, tipLead: 0.1,
  dir: row(n, 78, 80, [[0.48, low], [0.95, 80]]),
  speed: row(n, v * 0.88, v * 0.86, [[0.56, v * 1.06], [0.98, v * 0.88]]),
  // 往下拐得越多，刃也往山下那侧多倾一点，腿和板子才对得上
  edge: row(n, 13, 17, [[0.14, 0], [0.31, (low - 80) * 0.21], [0.46, 0], [0.72, 24], [0.96, 17]]),
  loadR: row(n, 0.74, 0.78, [[0.16, 0.54], [0.34, 0.45], [0.5, 0.56], [0.72, 0.86], [0.97, 0.78]]),
  torso: row(n, 44, 48, [[0.48, low * 0.7], [0.95, 47]]),
  flex: row(n, 0.34, 0.36, [[0.3, 0.2], [0.74, 0.46]]),
});
const RINGS = carved(5.2, 3, 38);

/** 横着站稳，手把膝盖往山上推，刃就立起来 */
const PRESS_STILL: ClipSpec = {
  T: 4, loop: 'cycle', slope: 10, dir: 0, speed: 0, yaw: 90, face: 76, poles: false, arms: 'press', stance: 0.32, torso: 72, head: 60,
  edge: [[0, 5], [0.22, 5], [0.42, 24], [0.68, 24], [0.9, 5]], turn: [[0, 0], [0.22, 0], [0.42, 1], [0.68, 1], [0.9, 0]],
  loadR: 0.6, tipLead: 0.06, flex: 0.62,
};
const PRESS = { ...demo, T: 7, v: 6, A: 46, slope: 9, arms: 'press' as const, poles: false, plant: false, flexA: 0.62, flexT: 0.34 };
const TUCK = { ...demo, T: 7, v: 8.5, A: 26, slope: 10, arms: 'tuck' as const, plant: false, flexA: 0.92, flexT: 0.86, pitch: 0.7, sep: 0.1 };

export const MORE_CARVE: Drill[] = [
  {
    id: 'swizzle',
    stage: 'carve',
    extra: true,
    title: '葫芦步',
    alias: ['画葫芦', 'Swizzles'],
    aim: 'edge',
    goal: '不推不拧，两块板自己分开，又自己合上。',
    act: '缓坡直滑，两只脚踝一起往外倾，板子分开。再一起往里倾，板子合拢。',
    back: 'straight',
    why: '卡宾板两边是收腰的，倾到哪条边，就往哪边拐。两块板一起往外、一起往里，这件事一趟就看得清清楚楚。',
    terrain: { run: 'green', note: '几乎平的绿道，压过的雪面' },
    motion: { kind: 'clip', spec: SWIZZLE },
    view: 'front',
    steps: [
      '缓坡直滑，两脚与胯同宽，膝盖弯着。',
      '两只脚踝一起往小脚趾那侧倾，板子慢慢分开。',
      '分到跟肩差不多宽，换成往大脚趾那侧倾，等它们合拢。',
      '快靠近时再往外倾，一路画下去。',
    ],
    beats: [[0.28, '脚踝往里倾，等它合拢'], [0.8, '脚踝往外倾，让它分开']],
    cues: [
      { say: '倾脚踝，不用推', feel: '脚跟没有往外蹬，是板子自己走开的。', view: 'front', part: 'shins', overlays: ['edge'] },
      { say: '两边画得一样', feel: '左右两块板分得一样开，人一直在正中间。', view: 'top', part: 'feet' },
    ],
    mistakes: [
      {
        name: '用脚跟往外推',
        looks: '板头没动，板尾先刮出去，成了八字刹车。',
        why: '习惯了推板尾，脚踝没有先倾。',
        fix: '想着脚尖往外走，脚跟只是跟着。',
        view: 'top', part: 'feet',
        clip: PUSHED,
      },
      {
        name: '膝盖锁着',
        looks: '两条腿绷得直直的，要用大腿使劲才夹得回来。',
        why: '膝盖没有弯，脚踝就倾不动。',
        fix: '先把膝盖弯下去，再往里倾。跟肩一样宽就该换了。',
        view: 'front', part: 'knees',
        clip: { flex: 0.02, pitch: -0.08 },
      },
    ],
    runs: [
      {
        focus: '先画一个', how: '几乎平的地方直滑，分开一次，合拢，再直滑。',
        dose: '6 次', check: '合拢的时候，没有用大腿往里拽？',
        stuck: { why: '分得太开了，只好硬收。', fix: '早一点换成往里倾，跟肩一样宽就换。', see: 1 },
        demo: { clip: ONE_SWIZZLE, beats: [[0, '直着滑'], [0.13, '脚踝往外倾，分开'], [0.34, '换成往里倾'], [0.5, '板子自己合拢'], [0.82, '放平，直着滑']] },
      },
      {
        focus: '连着画', how: '分开，合拢，分开，合拢，一直画到坡底。',
        dose: '3 趟', check: '每个葫芦一样大？',
        stuck: { why: '一只脚倾得多，一只脚倾得少，葫芦就歪了。', fix: '看着正前方，两只膝盖同时往外、同时往里。' },
      },
      {
        focus: '一只脚画', how: '左脚走直线，右脚出去再回来，画半个葫芦。然后换脚。',
        dose: '4 趟', check: '走直线的那只脚，没有跟着拐？',
        stuck: { why: '重量跟着画的那只脚跑出去了。', fix: '先站稳走直线的那只脚，另一只只管倾脚踝。' },
        demo: { clip: SWIZZLE_SOLO, beats: [[0, '左脚走直线，右脚出去'], [0.16, '右脚往里倾，等它回来'], [0.5, '右脚走直线，左脚出去'], [0.66, '左脚往里倾，等它回来']] },
      },
    ],
    pass: ['连着画 8 个葫芦，大小一样，雪痕都是细线', '左右脚都能单独画，另一只脚走直线'],
    trace: '两条细线，一会儿鼓出去，一会儿收回来，像一串葫芦。',
    sources: ['canada', 'psianw'],
  },
  {
    id: 'crab',
    stage: 'carve',
    extra: true,
    title: '螃蟹步',
    alias: ['锁住一条内刃', 'Crab Walk'],
    aim: 'edge',
    goal: '一条内刃咬住，人就顺着它走。',
    act: '小八字往下滑，站到一只脚上，内刃咬住，斜着走一段，再换另一只脚。',
    back: 'swizzle',
    why: '刻滑的时候，咬住雪的板子只往板头的方向走，不往旁边滑。八字里站到一只脚上，马上就能体会到：这块板走细线，另一块在旁边蹭。',
    terrain: { run: 'green', note: '平整的绿道' },
    motion: { kind: 'clip', spec: CRAB },
    view: 'front',
    steps: [
      '小八字直滑，两条内刃都轻轻碰着雪。',
      '站到右脚上，整条小腿往里倾，内刃咬实。',
      '右板朝哪，人就往哪走，也就是往左斜着滑。左板放松，跟着蹭。',
      '滑出四五个板长，换到左脚上，往右斜着走。',
    ],
    beats: [[0, '站右脚，往左斜着走'], [0.4, '换脚'], [0.5, '站左脚，往右斜着走'], [0.9, '换脚']],
    cues: [
      { say: '站实的那块走细线', feel: '脚底像踩在一根轨道上，没有往旁边滑。', view: 'top', part: 'outside' },
      { say: '另一块放松', feel: '它差不多是平的，在雪上蹭着走，没有跟你较劲。', view: 'front', part: 'inside' },
    ],
    mistakes: [
      {
        name: '两只脚一样重',
        looks: '两块板都在刮雪，哪边都没有细线。',
        why: '重量留在两脚中间，哪条刃都没有踩实。',
        fix: '先试着把另一只脚提起来一点，站稳了再走。',
        view: 'top', part: 'feet',
        clip: { loadR: 0.5, edge: 0, torsoLean: 0, wedge: 22, wedgeEdge: 9 },
      },
      {
        name: '身体先倒过去',
        looks: '肩膀歪向要去的那边，脚下的刃反而松了。',
        why: '想往那边走，就把身体先送过去。',
        fix: '肩膀留在站实的那只脚上方，只把小腿往里倾。',
        view: 'front', part: 'chest',
        clip: { torsoLean: [[0, 24], [0.4, 24], [0.5, -24], [0.9, -24]], loadR: [[0, 0.55], [0.4, 0.55], [0.5, 0.45], [0.9, 0.45]], edge: [[0, 2], [0.4, 2], [0.5, -2], [0.9, -2]] },
      },
    ],
    runs: [
      {
        focus: '只往一边走', how: '从小八字开始，站到一只脚上，斜着走到雪道边，停。',
        dose: '左右各 3 次', check: '站实的那块板，留下的是一条细线？',
        stuck: { why: '刃只是搭在雪上，没有压实，一路在往旁边滑。', fix: '小腿再往里倾一点，膝盖对着脚尖，整个人站上去。', see: 0 },
        demo: { clip: CRAB_ONE, beats: [[0, '小八字直滑'], [0.18, '站到右脚上，内刃咬实'], [0.36, '顺着右板往左走']] },
      },
      {
        focus: '左右来回换', how: '走四五个板长就换脚，往另一边走。',
        dose: '4 趟', check: '换脚以后，马上就往另一边走？',
        stuck: { why: '换脚的时候人先歪了过去，新的那条刃没有咬住。', fix: '八字不变，肩膀不动，只换踩哪只脚。', see: 1 },
      },
      {
        focus: '越换越快', how: '走两三个板长就换脚。',
        dose: '4 趟', check: '换得快了，还看得见细线？',
        stuck: { why: '还没站实就换，两条刃都是松的。', fix: '慢半拍，每次都等到脚底踩实了再换。', see: 0 },
        demo: { clip: CRAB_QUICK, beats: [[0, '站右脚，往左走'], [0.44, '站左脚，往右走'], [0.94, '站右脚，往左走']] },
      },
    ],
    pass: ['左右两边都能走出一条细线', '换脚的时候，八字的大小没有变'],
    trace: '站实的那边是一条细线，另一边是一片刮痕，左右来回换。',
    caution: '斜着走会横过雪道。出发前先看山上，换方向以前再看一眼。',
    sources: ['psia', 'psianw'],
  },
  {
    id: 'carve-garland',
    stage: 'carve',
    extra: true,
    title: '刻滑花环',
    alias: ['细线花环', 'Carved Garland'],
    aim: 'edge',
    goal: '放平往下走，立刃刻回来，全是细线。',
    act: '斜着滑，放平让板头往下走，再立刃等它自己刻回来，一次横穿做三个。',
    back: 'j-turn',
    why: '刻一整个弯要过正下方，速度一下就上来了。花环往下走一点就刻回来，不用怕快，专心练最要紧的那一下：立刃，然后等。',
    terrain: { run: 'green', note: '很宽的绿道或缓蓝道' },
    motion: { kind: 'clip', spec: RINGS },
    view: 'quarter',
    steps: [
      '斜着滑起来，两块板放平，让板头自己往下走。',
      '两只脚踝和膝盖一起往山上倾，立住刃。',
      '脚不要拧，等板子自己刻回来。',
      '横过来了，再放平，做下一个。',
    ],
    beats: [[0, '放平，板头往下走'], [0.16, '立刃，等它刻回来'], [0.34, '放平，板头往下走'], [0.5, '立刃，等它刻回来'], [0.67, '放平，板头往下走'], [0.83, '立刃，等它刻回来']],
    cues: [
      { say: '立好就等', feel: '没有哪一下是拧过来的，是板子带着人往回走。', view: 'top', part: 'feet' },
      { say: '山下脚撑住', feel: '刻回来的时候，山下那条腿结实地撑在雪上。', view: 'quarter', part: 'lower' },
    ],
    mistakes: [
      {
        name: '拧着收回来',
        looks: '细线断了，中间变成一片刷痕。',
        why: '怕板子回不来，就用脚拧了一下。',
        fix: '立刃以后数“一、二”。没回来也别动，再等一拍。',
        view: 'top', part: 'feet',
        clip: { yaw: row(3, 78, 88, [[0.46, 40], [0.74, 106], [0.97, 90]]) },
      },
      {
        name: '靠身体立刃',
        looks: '人歪向山里，山下那块板打滑。',
        why: '想要角度，就把整个人靠了过去。',
        fix: '山下侧的肩膀放低，角度从膝盖和脚踝来。',
        view: 'quarter', part: 'chest',
        clip: {
          torsoLean: row(3, 8, 22, [[0.18, 0], [0.44, 4], [0.7, 28], [0.96, 20]]),
          loadR: row(3, 0.46, 0.36, [[0.18, 0.5], [0.46, 0.48], [0.7, 0.26], [0.96, 0.36]]),
        },
      },
    ],
    runs: [
      {
        focus: '一次横穿刻一个', how: '放平，往下走一点，立刃刻回来，停下来回头看。',
        dose: '左右各 4 次', check: '刻回来的那一段是细线？',
        stuck: { why: '一立刃就想让它快点回来，脚先拧了。', fix: '坡再缓一点，立好以后什么都不做，只数数。', see: 0 },
        demo: { clip: carved(4.4, 1, 46, 4.6), beats: [[0, '放平，板头往下走'], [0.48, '立刃，别拧'], [0.68, '等它刻回来']] },
      },
      {
        focus: '连着刻三个', how: '放平、立刃，一次横穿刻三个。',
        dose: '左右各 3 趟', check: '三段都是细线？',
        stuck: { why: '后面几个没有完全放平，就急着立刃。', fix: '每次都先站高，脚底真的平了，再倾过去。' },
      },
      {
        focus: '板头再朝下一点', how: '每次都让板头更接近正下方，再刻回来。',
        dose: '左右各 3 趟', check: '快起来以后，还是没有拧？',
        stuck: { why: '越朝下越快，心里一急就拧。', fix: '回到上一步的深度，三段都干净了再往下加。', see: 0 },
        demo: { clip: carved(5.6, 3, 18, 3.8) },
      },
    ],
    pass: ['一次横穿刻 3 个，回头看全是细线', '左右两个方向一样干净'],
    trace: '两条细线，一浪一浪往下斜，没有一处刷开。',
    caution: '横穿时速度比平时快，会很快到雪道边。出发前先看山上，再看前面。',
    sources: ['psianw'],
  },
  {
    id: 'cowboy',
    stage: 'carve',
    extra: true,
    title: '宽站弯',
    alias: ['牛仔弯', 'Cowboy Turns'],
    aim: 'edge',
    goal: '两条腿各倾各的，倾得一样多。',
    act: '两脚站得比肩宽，像骑在马上，刻中弯。',
    back: 'railroad',
    why: '站得近，内腿可以偷懒，跟着外腿走就行。站得很宽，内腿不自己倾过去，马上就成了 A 字腿。练的就是让内腿也动起来。',
    terrain: { run: 'green', note: '宽、平整的绿道，熟了再上缓蓝道' },
    motion: { kind: 'turns', spec: { ...demo, T: 7, v: 6.4, A: 46, slope: 10, stance: 0.5, spread: 0.04, fore: 0.05, flexA: 0.62, flexT: 0.56, plant: false } },
    view: 'front',
    steps: [
      '两脚站到比肩还宽，膝盖弯下去，像骑马。',
      '先直滑，把两块板放平。',
      '两只膝盖一起往弯里倾，内侧那只先走。',
      '滑完一个弯，放平，再往另一边倾。',
    ],
    beats: [[0, '站宽，放平'], [0.06, '内膝先往弯里倾'], [0.2, '两条小腿一样斜'], [0.4, '慢慢放平']],
    cues: [
      { say: '内膝先走', feel: '内侧膝盖往弯里让开，外侧那条腿自己就跟上了。', view: 'front', part: 'inside' },
      { say: '站低一点', feel: '大腿有点酸，头的高低差不多没变。', view: 'side', part: 'hips' },
    ],
    mistakes: [
      {
        name: 'A 字腿',
        looks: '外侧膝盖往里塌，内腿还直直地立着。',
        why: '只有外腿在倾，内腿没有跟上。',
        fix: '内脚先往小脚趾侧倾，内膝往弯里让。',
        view: 'front', part: 'knees',
        turn: A_FRAME,
      },
      {
        name: '腿是直的',
        looks: '两条腿绷得直直的，膝盖不动，整个人左右晃过去。',
        why: '膝盖没有弯，两条腿像两根棍子。',
        fix: '先蹲下去，膝盖在脚尖上方，再开始倾。',
        view: 'front', part: 'knees',
        turn: { flexA: 0.03, flexT: 0.02, ang: 0.3, arms: 'wide' },
      },
    ],
    runs: [
      {
        focus: '直滑着左右倾', how: '站宽直滑，只倾脚踝和膝盖，左一下，右一下。',
        dose: '3 趟', check: '两条小腿一直一样斜？',
        stuck: { why: '习惯了只用外腿，内腿忘了动。', fix: '嘴里只喊内腿：往左倾就喊“左”，往右倾就喊“右”。', see: 0 },
        demo: { turn: { T: 4.6, v: 5, A: 15 }, beats: [[0, '放平'], [0.08, '两膝一起倾'], [0.3, '慢慢放平']] },
      },
      {
        focus: '连着刻中弯', how: '一直站宽，连着刻中弯。',
        dose: '4 趟', check: '两块板留下的都是细线？',
        stuck: { why: '蹲得不够，内腿没有地方让开。', fix: '再站低一点，让内膝有地方往弯里走。', see: 1 },
      },
      {
        focus: '收回平时的宽度', how: '前半趟站宽，后半趟收到与胯同宽。',
        dose: '3 趟', check: '收窄以后，内膝还是自己让开的？',
        stuck: { why: '一收窄，两只膝盖又靠到一起去了。', fix: '想着膝盖中间夹着一个球，别把它夹扁。', see: 0 },
        demo: { turn: { stance: 0.33, spread: 0, flexA: 0.46, flexT: 0.44 }, beats: [[0, '与胯同宽，放平'], [0.06, '内膝先往弯里倾'], [0.2, '两条小腿一样斜'], [0.4, '慢慢放平']] },
      },
    ],
    pass: ['站宽连续刻 8 个弯，没有 A 字腿', '收到平时的宽度，两条小腿还是平行的'],
    trace: '两条离得很远的细线，从头到尾一样宽。',
    sources: ['psianw', 'canada'],
  },
  {
    id: 'knee-push',
    stage: 'carve',
    extra: true,
    title: '手推膝弯',
    alias: ['双手推膝盖', 'Hands on Knees'],
    aim: 'edge',
    goal: '膝盖往弯里送，刃一下就立起来。',
    act: '不拿杖，两手放在膝盖上，把两只膝盖一起往弯里推。',
    back: 'cowboy',
    why: '刃立不起来，多半是膝盖没有跟着脚踝走。用手推一把，就知道膝盖还能往弯里送多少。',
    terrain: { run: 'green', note: '缓坡，雪杖先插在坡边' },
    motion: { kind: 'turns', spec: PRESS },
    view: 'front',
    steps: [
      '雪杖插在坡边，别人滑不到的地方。',
      '两手放在膝盖上，头抬起来看前面。',
      '往左转，两手一起把膝盖往左推。往右转，往右推。',
      '推到底就停在那里，等板子自己转。',
    ],
    beats: [[0, '手放松，板子放平'], [0.06, '把两膝往弯里推'], [0.2, '推住，等板子转'], [0.4, '慢慢松开']],
    cues: [
      { say: '两膝一起走', feel: '两只膝盖中间的空当，从头到尾没有变。', view: 'front', part: 'knees' },
      { say: '只推膝盖', feel: '膝盖进了弯，肩膀没有跟着倒。', view: 'front', part: 'chest', overlays: ['com'] },
    ],
    mistakes: [
      {
        name: '只推了外膝',
        looks: '外侧膝盖压进来，顶到了内侧膝盖。',
        why: '内侧那只手没有把内膝往弯里带。',
        fix: '内侧的手先动，把内膝往弯里带，外侧的手再跟上。',
        view: 'front', part: 'knees',
        turn: A_FRAME,
      },
      {
        name: '推的是整个人',
        looks: '手一推，肩膀也倒进了弯里。',
        why: '胳膊撑直了，推膝盖就等于推上身。',
        fix: '手肘弯着，肩膀停在原处，只有小臂在用力。',
        view: 'front', part: 'chest',
        turn: { ...FALL_IN, arms: 'press' },
      },
    ],
    runs: [
      {
        focus: '站着推一推', how: '横着站稳，两手把膝盖往山上推，看刃立起来，再放平。',
        dose: '左右侧各 10 下', check: '一推，板子就咬住雪？',
        stuck: { why: '膝盖是直的，推不动。', fix: '先蹲低一点，手放在膝盖正上方再推。' },
        demo: { clip: PRESS_STILL, beats: [[0, '横着站稳'], [0.24, '把两膝往山上推'], [0.44, '刃立起来，咬住'], [0.72, '慢慢放平']] },
      },
      {
        focus: '直滑着左右推', how: '缓坡直滑，左推一下，右推一下。',
        dose: '3 趟', check: '推完等一拍，板子自己拐了？',
        stuck: { why: '推一下就松手，板子来不及转。', fix: '推住以后数“一、二”，再放。' },
        demo: { turn: { T: 4.6, v: 5, A: 16, slope: 7 }, beats: [[0, '放平'], [0.07, '往弯里推'], [0.3, '慢慢松开']] },
      },
      {
        focus: '连着刻中弯', how: '推住膝盖，一直推到弯滑完，再换边。',
        dose: '4 趟', check: '左右两边推得一样深？',
        stuck: { why: '不顺手的那边，身体跟着手一起倒了。', fix: '那一边先单独做：斜着滑，往山上推，拐到停。', see: 1 },
      },
    ],
    pass: ['连续 8 个弯，都是膝盖先进弯，肩膀不倒', '手拿开以后，膝盖还送得进去'],
    trace: '两条细线，弯中间最深。',
    caution: '弯着腰看不远，速度要慢，头一直抬着看前面。膝盖不舒服就别做。',
    sources: ['canada'],
  },
  {
    id: 'tuck',
    stage: 'carve',
    extra: true,
    title: '团身弯',
    alias: ['蹲身弯', 'Tuck Turns'],
    aim: 'stand',
    goal: '缩成一团，也能只靠脚踝转弯。',
    act: '两手并在身前，背放平，团着身子刻又大又浅的弯。',
    back: 'carve',
    why: '团着身子，上身想帮忙也帮不上，弯只能从脚踝和膝盖开始。两只脚哪里踩得不匀，马上就会晃。',
    terrain: { run: 'green', note: '最宽最缓的绿道，坡底有平地，没什么人' },
    motion: { kind: 'turns', spec: TUCK },
    view: 'quarter',
    steps: [
      '先直滑，膝盖弯下去，背放平。',
      '两只手并在下巴前面，杖夹在腋下。',
      '头抬起来，一直看得到坡底。',
      '只倾脚踝和膝盖，左右各拐一点，弯又大又浅。',
    ],
    beats: [[0, '团住，板子放平'], [0.06, '脚踝膝盖往弯里倾'], [0.2, '等它自己转'], [0.4, '慢慢放平']],
    cues: [
      { say: '背放平', feel: '后背差不多跟雪面平行，胸口贴近大腿。', view: 'side', part: 'chest' },
      { say: '小腿顶住鞋舌', feel: '蹲得再低，重量也还在脚掌上。', view: 'side', part: 'shins' },
    ],
    mistakes: [
      {
        name: '屁股太高',
        looks: '上身趴下去了，腿却是直的。',
        why: '大腿没力气，偷偷站了起来。',
        fix: '先练团着直滑，撑得住十秒，再转弯。',
        view: 'side', part: 'hips',
        turn: { flexA: 0.14, flexT: 0.1, pitch: 0.85 },
      },
      {
        name: '坐在脚跟上',
        looks: '团是团住了，重量全在后面，板头抓不住雪。',
        why: '只弯了膝盖，脚踝没有弯。',
        fix: '膝盖往脚尖前面送，手往前伸一点。',
        view: 'side', part: 'hips',
        turn: { fore: -0.24, pitch: 0.12, flexA: 1, flexT: 0.96 },
      },
    ],
    runs: [
      {
        focus: '团着直滑', how: '找一段很缓、坡底有平地的绿道直滑，团住，数到十，再站起来。',
        dose: '4 趟', check: '数到十，还团得住？',
        stuck: { why: '腿酸了，屁股就越抬越高。', fix: '先数到五，歇一下再来，慢慢加长。', see: 0 },
        demo: { clip: { T: 4, loop: 'cycle', slope: 7, dir: 0, speed: 6, arms: 'tuck', flex: [[0, 0.9], [0.5, 0.86]], pitch: 0.7, torso: 0 }, beats: [[0, '背放平，手并在身前'], [0.5, '抬头看前面']] },
      },
      {
        focus: '很浅的弯', how: '团着，脚踝往左倾一点，再往右倾一点。',
        dose: '3 趟', check: '拐的时候，上身没有动？',
        stuck: { why: '想转弯，就用肩膀去够。', fix: '手一直指着正前方，只动靴子里面。' },
        demo: { turn: { T: 5.4, v: 7, A: 13, slope: 8 }, beats: [[0, '团住，放平'], [0.08, '脚踝倾一点'], [0.3, '慢慢放平']] },
      },
      {
        focus: '拐得再多一点', how: '同样团着，倾得多一点，板头拐得更横。',
        dose: '3 趟', check: '弯中也没有站起来？',
        stuck: { why: '一有力压过来，腿就顶直，人站起来了。', fix: '先拐得浅一点，腿一直弯着，头别往上起。', see: 0 },
      },
    ],
    pass: ['团着连续刻 6 个浅弯，没有站起来', '两条雪痕都是细线'],
    trace: '两条拉得很长的细线，左右只弯一点点。',
    caution: '团着身子，速度涨得很快。前面看得远、没有人才做，一次只拐两三个弯，就站起来滑圆，慢下来再团。',
    sources: ['canada', 'psianw'],
  },
];
