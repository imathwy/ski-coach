import type { Fault } from './types';

/** 从症状倒查练习。症状用滑手自己的话写，顺序按常见程度 */
export const FAULTS: Fault[] = [
  {
    id: 'burning-thighs',
    symptom: '大腿没滑几趟就酸了',
    cause: '你在往后坐。重心落在脚跟后面，全靠大腿硬撑。',
    fix: '脚踝先弯，小腿贴住鞋舌，手一直留在余光里。',
    show: { drill: 'straight', mistake: 0 },
    drills: ['straight', 'straight-hop', 'thousand-steps', 'shuffle', 'cradle'],
  },
  {
    id: 'tails-wash',
    symptom: '弯到后半段，板尾就甩出去',
    cause: '上身跟着板子一起转，弯尾没有东西把板尾留住。',
    fix: '胸口留在山下，转弯交给腿。弯尾继续站在外脚上，别急着起身。',
    show: { drill: 'parallel', mistake: 1 },
    drills: ['cradle', 'pole-behind', 'sideslip', 'uphill-arc', 'flat-beat'],
  },
  {
    id: 'steep-stuck',
    symptom: '坡一陡，就转不过来',
    cause: '怕速度，身体往山上躲，外脚踩不住，板子就不听话。',
    fix: '山下侧的肩膀放低，人留在外脚上方。先放平板子，再转腿。',
    show: { drill: 'traverse', mistake: 0 },
    drills: ['traverse', 'slip-set', 'garland', 'turn-stop', 'flat-beat'],
  },
  {
    id: 'too-fast',
    symptom: '越滑越快，收不住',
    cause: '弯没滑完就急着换下一个，板子一直朝着山下。',
    fix: '每个弯都滑到板子横过来再换。控制速度靠弯的形状，不靠刹车。',
    show: { drill: 'parallel', mistake: 2 },
    drills: ['parallel', 'turn-stop', 'sideslip', 'uphill-arc', 'short-turn'],
  },
  {
    id: 'stem-entry',
    symptom: '一入弯，又推回八字',
    cause: '板子还没放平就急着转，只好先推出去一只脚。',
    fix: '换弯前站高，等两块板都放平了，两只脚踝再一起滚。',
    show: { drill: 'parallel', mistake: 0 },
    drills: ['stem-turn', 'thin-wedge', 'flat-beat', 'phantom', 'stork'],
  },
  {
    id: 'one-side',
    symptom: '一边的弯顺，另一边别扭',
    cause: '弱的那条腿当外脚时站不住，人就往弯里倒。',
    fix: '弱侧单独多练几趟，先练到能单脚站住，再连起来滑。',
    show: { drill: 'stork', mistake: 0 },
    drills: ['one-foot', 'one-j', 'stork', 'airplane'],
  },
  {
    id: 'inside-foot',
    symptom: '内脚总捣乱，两块板老打架',
    cause: '内脚上还踩着重量，它就按自己的方向走。',
    fix: '重量全放到外脚，内脚轻轻贴着雪，跟着外脚走。',
    show: { drill: 'stork', mistake: 2 },
    drills: ['tap', 'stork', 'inside-foot', 'phantom', 'garland'],
  },
  {
    id: 'short-turn-stuck',
    symptom: '小弯转不快，上身跟着晃',
    cause: '胸口每个弯都要转过去再转回来，节奏被它拖住了。',
    fix: '给胸口找一个山下的目标，让腿在下面自己转。',
    show: { drill: 'short-turn', mistake: 1 },
    drills: ['cradle', 'wedge-wiggle', 'window', 'pivot-slip', 'slip-turn'],
  },
  {
    id: 'no-lines',
    symptom: '想刻滑，雪上却总是一片刷痕',
    cause: '入弯时先拧了一下脚。板尾只要滑开过，这个弯就回不到细线了。',
    fix: '在缓坡上慢下来，只倾脚踝，等板子自己转。',
    show: { drill: 'carve', mistake: 0 },
    drills: ['railroad', 'crab', 'j-turn', 'carve-garland', 'carve'],
  },
  {
    id: 'knees-touch',
    symptom: '两个膝盖总靠在一起',
    cause: '外腿往里压，内膝没有让开，两块板的角度就不一样了。',
    fix: '先动内膝，让它往弯里倒，外腿会自己跟上。',
    show: { drill: 'carve', mistake: 1 },
    drills: ['railroad', 'cowboy', 'knee-push', 'carve'],
  },
  {
    id: 'fall-inside',
    symptom: '一刻滑，就往里倒',
    cause: '整个人像木板一样倒进弯里，重量落到了内脚上。',
    fix: '腿倒，上身留在外脚上方，外侧腰夹住。',
    show: { drill: 'carve', mistake: 2 },
    drills: ['pole-drag', 'boot-touch', 'schlopy', 'stork'],
  },
  {
    id: 'hands-back',
    symptom: '一点杖，手就掉到身后',
    cause: '点完杖，手停在原地，人滑过去，手就被留在后面了。',
    fix: '手腕往前翻过杖尖。点完，手还在余光里。',
    show: { drill: 'pole-plant', mistake: 0 },
    drills: ['pole-plant', 'double-plant', 'cradle', 'window'],
  },
  {
    id: 'light-transition',
    symptom: '换弯时人往上飘，板子抓不住雪',
    cause: '换弯靠猛地站起来，雪板一下子没了压力。',
    fix: '人留在低处，换弯时收腿，让板子从身体下面过去。',
    show: { drill: 'retraction', mistake: 0 },
    drills: ['tuck', 'retraction', 'short-carve', 'white-pass'],
  },
];

export const faultById = (id: string) => FAULTS.find((f) => f.id === id);
/** 哪些毛病会推荐到这个练习 */
export const faultsFor = (drill: string) => FAULTS.filter((f) => f.drills.includes(drill));
