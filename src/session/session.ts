import { drillById } from '../content';
import type { Drill } from '../content';
import type { Answer } from '../store/progress';

/**
 * 上雪流程。教练在缆车上说一句，滑一步，停下来问一句，没做到就改一句再滑。
 *
 *   开始 → [准备 → 滑 → 自查 →（没做到）问题在哪、怎么改 → 再滑 / 退一步 / 往下] × 每一步
 *        → 整个动作连起来滑一趟 → 过关标准 → 结束
 */
export type Step = { kind: 'warm'; drill: Drill } | { kind: 'run'; index: number } | { kind: 'free' };

export type Screen = 'start' | 'ready' | 'ride' | 'check' | 'unsure' | 'which' | 'fix' | 'pass' | 'end';

/** 欠着的：哪个练习的第几步，是不是也只练那一步；退出来的时候，改法那一屏说的是哪个原因、没做到几次 */
export type Owed = { drill: string; run: number; only?: number } & Partial<Pick<Session, 'mistake' | 'misses'>>;

export interface Session {
  drill: string;
  /** 热身用的练习，没有就是空 */
  warm: string | null;
  step: number;
  screen: Screen;
  answers: (Answer | null)[];
  /** 没做到是因为什么：'run' = 这一步最常见的原因；数字 = 自己认出来的错误；null = 都不像 */
  mistake: 'run' | number | null;
  /** 这一步连续没做到几次 */
  misses: number;
  ticks: boolean[];
  passed: boolean;
  day: string;
  /** 从哪里退过来的，练完这个，好回去接着滑。退了不止一层，最近的排在前面 */
  after?: Owed[];
  /** 退过来只练这一步（从 0 数），做到了就回去 */
  only?: number;
  /** 刚才说不准：这一趟只盯住自查的那一条 */
  watch?: boolean;
}

export type Action =
  | { t: 'begin' }
  | { t: 'ride' }
  | { t: 'stop' }
  | { t: 'answer'; a: Answer }
  | { t: 'other' }
  | { t: 'blame'; i: number | null }
  /** 退一步；to 是退到第几步（从 0 数），不给就是上一步 */
  | { t: 'back'; to?: number }
  | { t: 'again' }
  | { t: 'next' }
  | { t: 'tick'; i: number }
  | { t: 'finish' };

export function startSession(d: Drill, warm: Drill | null, day: string, from = 0): Session {
  return {
    drill: d.id,
    warm: warm?.id ?? null,
    step: from > 0 ? from + (warm ? 1 : 0) : 0,
    screen: 'start',
    answers: d.runs.map(() => null),
    mistake: null,
    misses: 0,
    ticks: d.pass.map(() => false),
    passed: false,
    day,
  };
}

export function stepsOf(d: Drill, warm: Drill | null): Step[] {
  return [...(warm ? [{ kind: 'warm', drill: warm } as const] : []), ...d.runs.map((_, index) => ({ kind: 'run', index }) as const), { kind: 'free' } as const];
}

export function reduce(s: Session, a: Action, steps: Step[]): Session {
  const step = steps[s.step];
  const fresh = { mistake: null, misses: 0, watch: false };
  const advance = (): Session => {
    if (step.kind === 'run' && s.only !== undefined && step.index >= s.only) return { ...s, ...fresh, screen: 'end' };
    return s.step + 1 < steps.length ? { ...s, ...fresh, step: s.step + 1, screen: 'ready' } : { ...s, ...fresh, screen: 'pass' };
  };

  switch (a.t) {
    case 'begin':
      return s.screen === 'start' ? { ...s, screen: 'ready' } : s;
    case 'ride':
      return s.screen === 'ready' || s.screen === 'fix' ? { ...s, screen: 'ride' } : s;
    case 'stop':
      if (s.screen !== 'ride') return s;
      return step.kind === 'run' ? { ...s, screen: 'check' } : advance();
    case 'answer': {
      if ((s.screen !== 'check' && s.screen !== 'unsure') || step.kind !== 'run') return s;
      if (a.a === 'u' && s.screen === 'check') return { ...s, screen: 'unsure' };
      const answers = s.answers.map((x, i) => (i === step.index ? a.a : x));
      // 第一次先说最常见的原因；自己挑过原因的，再没做到还说那一个
      if (a.a === 'n') return { ...s, answers, misses: s.misses + 1, mistake: s.misses ? s.mistake : 'run', screen: 'fix' };
      return { ...advance(), answers };
    }
    case 'other':
      return s.screen === 'fix' ? { ...s, screen: 'which' } : s;
    case 'blame':
      return s.screen === 'which' ? { ...s, mistake: a.i, screen: 'fix' } : s;
    case 'back': {
      const prev = steps[s.step - 1];
      // 没做到，退一步重新滑
      if (s.screen === 'fix' && prev?.kind === 'run') return { ...s, ...fresh, step: s.step - (step.kind === 'run' && a.to !== undefined ? step.index - a.to : 1), screen: 'ready' };
      // 点错了，往回走。上一步答过的，回到自查那一屏，马上能改
      if (s.screen === 'ready' && prev) return { ...s, ...fresh, step: s.step - 1, screen: prev.kind === 'run' && s.answers[prev.index] ? 'check' : 'ready' };
      return s;
    }
    case 'again':
      return s.screen === 'fix' || s.screen === 'unsure' ? { ...s, screen: 'ready', watch: s.screen === 'unsure' } : s;
    case 'next':
      return s.screen === 'ready' || s.screen === 'fix' ? advance() : s;
    case 'tick':
      return s.screen === 'pass' ? { ...s, ticks: s.ticks.map((x, i) => (i === a.i ? !x : x)) } : s;
    case 'finish':
      return s.screen === 'pass' ? { ...s, screen: 'end', passed: s.ticks.every(Boolean) } : s;
  }
}

/** 直接站到第 run 步的起点，不热身 */
const at = (d: Drill, day: string, run: number, only: number | undefined, after: Owed[]): Session => ({
  ...startSession(d, null, day, run),
  screen: 'ready',
  ...(only === undefined ? {} : { only }),
  ...(after.length ? { after } : {}),
});
/** 从第 run 步退出来，先去练另一个。only 是只练其中一步，不给就从头练 */
export function detour(from: Session, run: number, other: Drill, day: string, only?: number): Session {
  const { drill, mistake, misses } = from;
  const after = [{ drill, run, mistake, misses, ...(from.only === undefined ? {} : { only: from.only }) }, ...(from.after ?? [])].filter((o) => o.drill !== other.id);
  return only === undefined ? { ...startSession(other, null, day), after } : at(other, day, only, only, after);
}
/** 练完了，回到退出来的那一步。再往前还欠着的，也带上 */
export function comeBack(from: Session, day: string): Session | null {
  const [owed, ...rest] = from.after ?? [];
  const d = owed && drillById(owed.drill);
  return d ? at(d, day, owed.run, owed.only, rest) : null;
}

const KEY = 'yitang.session';
/** 存不进本机时，放在这里 */
let spare: string | null = null;
/** 练到一半的那次，存在本机。存不了就只在这个页面关掉以前有效 */
export const half = {
  get: () => {
    try {
      // 有 spare，说明最近一次没存进去：它比本机里的新
      return spare ?? localStorage.getItem(KEY);
    } catch {
      return spare;
    }
  },
  set: (s: Session | null) => {
    const raw = s && JSON.stringify(s);
    try {
      spare = null;
      if (raw) localStorage.setItem(KEY, raw);
      else localStorage.removeItem(KEY);
    } catch {
      spare = raw;
    }
  },
};

const SCREENS: Screen[] = ['start', 'ready', 'ride', 'check', 'unsure', 'which', 'fix', 'pass', 'end'];
/** 这两屏平时不用记。退过来练的要记：开始页上欠着原来的练习，练完那一屏上有回去的路 */
const OWING: Screen[] = ['start', 'end'];
/** 这几屏问的都是某一步，热身和最后一趟没有 */
const ABOUT_RUN: Screen[] = ['check', 'unsure', 'which', 'fix'];

const known = (d: Drill, m: Session['mistake']) => m === null || m === 'run' || !!d.mistakes[m];

/** 手机可能在口袋里被系统关掉页面：同一天回来，接着上次的地方。写坏的不收 */
export function restore(raw: string | null, d: Drill, day: string): Session | null {
  if (!raw) return null;
  try {
    const { after: from, ...s } = JSON.parse(raw) as Session;
    const after = Array.isArray(from) ? from.filter((o) => drillById(o?.drill)?.runs[o.run]) : [];
    if (s.drill !== d.id && after[0]?.drill === d.id && s.day === day) {
      // 退过去的那个练完了，直接打开原来的练习：接着原来那一步
      if (s.screen === 'end') return comeBack({ ...s, after }, day);
      // 还没练完就回来了，多半是按了手机的“返回”：回到刚才说改法的那一屏
      const [{ run, only, mistake = 'run', misses = 2 }, ...rest] = after;
      return { ...at(d, day, run, only, rest), screen: 'fix', mistake: known(d, mistake) ? mistake : 'run', misses };
    }
    const step = stepsOf(d, (s.warm && drillById(s.warm)) || null)[s.step];
    const ok =
      s.drill === d.id &&
      s.day === day &&
      SCREENS.includes(s.screen) &&
      (!OWING.includes(s.screen) || after.length > 0) &&
      (s.warm === null || !!drillById(s.warm)) &&
      !!step &&
      (step.kind === 'run' || !ABOUT_RUN.includes(s.screen)) &&
      Array.isArray(s.answers) &&
      s.answers.length === d.runs.length &&
      Array.isArray(s.ticks) &&
      s.ticks.length === d.pass.length &&
      known(d, s.mistake) &&
      (s.only === undefined || !!d.runs[s.only]);
    return ok ? { ...s, ...(after.length ? { after } : {}) } : null;
  } catch {
    return null;
  }
}

/** 今天滑到一半的那次，不管是哪个练习 */
export function unfinished(day: string): Session | null {
  const raw = half.get();
  try {
    const d = drillById((JSON.parse(raw ?? '{}') as Session).drill);
    const s = d ? restore(raw, d, day) : null;
    return s?.screen === 'end' ? comeBack(s, day) : s?.screen === 'start' ? null : s;
  } catch {
    return null;
  }
}
