import type { ClipSpec, Leg, TurnSpec } from '../engine/motion';
import type { Overlay, Run as RunLevel } from '../engine/scene';
import type { Part } from '../engine/skier';
import type { ViewName } from '../engine/stage';

export type StageId = 'wedge' | 'stem' | 'parallel' | 'stork' | 'transition' | 'carve' | 'dynamic';

export type MotionDef =
  | { kind: 'turns'; spec: Partial<TurnSpec> }
  /** 大小、快慢一路在变的弯，每一项是半个弯 */
  | { kind: 'line'; spec: Partial<TurnSpec>; seq: Leg[] }
  | { kind: 'clip'; spec: ClipSpec };

/** 练什么 */
export type Aim = 'stand' | 'outside' | 'steer' | 'edge' | 'rhythm' | 'speed' | 'agile';

/** 要领：点开后小人会转到对应视角、标出对应部位 */
export interface Cue {
  /** 不超过 9 个字，滑的时候能记住 */
  say: string;
  /** 怎么感觉到它做对了 */
  feel: string;
  view: ViewName;
  part: Part;
  overlays?: Overlay[];
}

export interface Mistake {
  name: string;
  /** 看起来 / 感觉起来是什么样 */
  looks: string;
  /** 问题出在哪 */
  why: string;
  fix: string;
  view: ViewName;
  part?: Part;
  /** 覆盖到正确动作上的参数 */
  turn?: Partial<TurnSpec>;
  clip?: Partial<ClipSpec>;
  /** 连着变的弯里，错只出在后面几个：一个弯一项，盖在那个弯上。平时每个弯都一样的，写上就是一个弯比一个弯糟 */
  legs?: Partial<TurnSpec>[];
  /** 连走的路线都不一样，例如弯没滑完就换、停不住一路溜下去。这种不能叠在正确动作上比，小人整段换过去演 */
  reroute?: true;
}

/** 没做到：多半卡在哪，马上怎么改 */
export interface Stuck {
  why: string;
  fix: string;
  /** 像哪个常见错误，小人可以演给你看。要和 why 说的是一回事，对不上就不写 */
  see?: number;
}

/** 某一步单独的示范 */
export interface Demo {
  /** 在完整动作上改几个参数 */
  turn?: Partial<TurnSpec>;
  /** 或者整段换成另一个动作 */
  clip?: ClipSpec;
  move?: MotionDef;
  view?: ViewName;
  overlays?: Overlay[];
  /** 不填就沿用完整动作的口令 */
  beats?: [number, string][];
}

/** 一趟只练一件事 */
export interface PracticeRun {
  /** 这一趟唯一要想的事 */
  focus: string;
  how: string;
  /** 滑多少 */
  dose: string;
  /** 停下来后的自查问题，答案只有做到 / 没做到。去掉问号就是“做到的样子” */
  check: string;
  stuck: Stuck;
  /** 和完整动作不一样时才需要 */
  demo?: Demo;
  /** 这一步该留下的雪痕，和整个动作的说法对不上时才写 */
  trace?: string;
}

export interface Drill {
  id: string;
  stage: StageId;
  /** 主线以外的“更多动作”：过关不看它，挑着练 */
  extra?: true;
  title: string;
  alias?: string[];
  /** 主要练什么 */
  aim: Aim;
  /** 一句话：练成了会怎样 */
  goal: string;
  /** 一句话：在雪上做什么 */
  act: string;
  /** 整个动作做不好时，退回哪个练习。第 1 步就做不到的，见 easier.ts */
  back?: string;
  why: string;
  terrain: { run: RunLevel; note: string };
  motion: MotionDef;
  /** 打开页面时的视角 */
  view: ViewName;
  /** 画幅倍率：举着杖等动作需要拉远一点 */
  reach?: number;
  /** 板子横着，胸口一直朝着山下（横滑一类）：自己摆的时候，上身拖到朝着山下不算错 */
  downhill?: true;
  /** “力踩在哪”按山上脚、山下脚叫。还没换弯就先换脚的动作，叫外脚、内脚会反着来 */
  byHill?: boolean;
  /** 从哪一刻开始放，静态图也停在这里；不填就按动作类型定 */
  start?: number;
  /** 一直开着的标注 */
  overlays?: Overlay[];
  steps: string[];
  /** 跟着动作走的口令：[相位, 文字]，连续弯只写半个循环 */
  beats: [number, string][];
  cues: Cue[];
  mistakes: Mistake[];
  runs: PracticeRun[];
  pass: string[];
  /** 停下回头看，雪上应该留下什么 */
  trace: string;
  caution?: string;
  sources: SourceId[];
}

/** 真人示范。视频在 YouTube 上，这里只放链接 */
export interface Video {
  /** YouTube 的视频编号 */
  id: string;
  /** 频道名 */
  by: string;
  /** 不填就是英文 */
  lang?: '中文' | '日文' | '法文';
}

/** common：教练常用、但下面几份公开资料里没有单独条目的练习 */
export type SourceId = 'cn2019' | 'psia' | 'psianw' | 'canada' | 'usst' | 'youth' | 'club' | 'skitalk' | 'common';

export interface Stage {
  id: StageId;
  no: number;
  name: string;
  /** 滑杆下面用的短名 */
  short: string;
  /** 用户习惯的叫法 */
  tier: string;
  /** 国标对应 */
  official: string;
  /** 谁该从这里开始 */
  fit: string;
  /** 这一级练成的样子 */
  goal: string;
  run: RunLevel;
  /** 不止一种雪道的，首页标牌旁边写什么。不写就按 run */
  badge?: string;
  terrain: string;
  /** 首页演示用的弯 */
  demo: Partial<TurnSpec>;
  /** 这一级怎样算过关 */
  exam: { how: string; items: string[] };
  /** 走不下去时：看到什么、问题在哪、回到哪个练习的第几步（从 0 数）；more 是这一级“更多动作”里能治它的那个 */
  stuck: { see: string; why: string; go: string; run: number; more?: string }[];
}

export interface Fault {
  id: string;
  /** 用滑手自己的话说 */
  symptom: string;
  cause: string;
  fix: string;
  /** 用哪个练习的哪个错误动作来演示 */
  show: { drill: string; mistake: number };
  drills: string[];
}
