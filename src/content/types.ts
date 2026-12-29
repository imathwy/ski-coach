import type { ClipSpec, TurnSpec } from '../engine/motion';
import type { Overlay, Run as RunLevel } from '../engine/scene';
import type { Part } from '../engine/skier';
import type { ViewName } from '../engine/stage';

export type StageId = 'wedge' | 'stem' | 'parallel' | 'transition' | 'carve' | 'dynamic';

export type MotionDef = { kind: 'turns'; spec: Partial<TurnSpec> } | { kind: 'clip'; spec: ClipSpec };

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
  fix: string;
  view: ViewName;
  part?: Part;
  /** 覆盖到正确动作上的参数 */
  turn?: Partial<TurnSpec>;
  clip?: Partial<ClipSpec>;
}

/** 一趟只练一件事 */
export interface PracticeRun {
  /** 这一趟唯一要想的事 */
  focus: string;
  how: string;
  /** 滑多少 */
  dose: string;
  /** 停下来后的自查问题，答案只有做到 / 没做到 */
  check: string;
}

export interface Drill {
  id: string;
  stage: StageId;
  title: string;
  alias?: string[];
  /** 一句话：练成了会怎样 */
  goal: string;
  why: string;
  terrain: { run: RunLevel; note: string };
  motion: MotionDef;
  /** 打开页面时的视角 */
  view: ViewName;
  /** 画幅倍率：举着杖等动作需要拉远一点 */
  reach?: number;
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

/** common：教练常用、但下面几份公开资料里没有单独条目的练习 */
export type SourceId = 'cn2019' | 'psia' | 'psianw' | 'canada' | 'youth' | 'common';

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
  terrain: string;
  /** 首页演示用的弯 */
  demo: Partial<TurnSpec>;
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
