import type { Drill } from '../content';
import type { Answer } from '../store/progress';

/**
 * 上雪流程。教练在缆车上说一句，滑一步，停下来问一句，没做到就改一句再滑。
 *
 *   开始 → [准备 → 滑 → 自查 →（没做到）问题在哪、怎么改 → 再滑 / 退一步 / 往下] × 每一步
 *        → 正常滑一趟 → 过关标准 → 结束
 */
export type Step = { kind: 'warm'; drill: Drill } | { kind: 'run'; index: number } | { kind: 'free' };

export type Screen = 'start' | 'ready' | 'ride' | 'check' | 'unsure' | 'which' | 'fix' | 'pass' | 'end';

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
}

export type Action =
  | { t: 'begin' }
  | { t: 'ride' }
  | { t: 'stop' }
  | { t: 'answer'; a: Answer }
  | { t: 'other' }
  | { t: 'blame'; i: number | null }
  | { t: 'back' }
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
  const advance = (): Session =>
    s.step + 1 < steps.length ? { ...s, step: s.step + 1, screen: 'ready', mistake: null, misses: 0 } : { ...s, screen: 'pass', mistake: null, misses: 0 };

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
      if (a.a === 'n') return { ...s, answers, misses: s.misses + 1, mistake: 'run', screen: 'fix' };
      return { ...advance(), answers };
    }
    case 'other':
      return s.screen === 'fix' ? { ...s, screen: 'which' } : s;
    case 'blame':
      return s.screen === 'which' ? { ...s, mistake: a.i, screen: 'fix' } : s;
    case 'back': {
      const prev = steps[s.step - 1];
      // 没做到，退一步重新滑
      if (s.screen === 'fix' && prev?.kind === 'run') return { ...s, step: s.step - 1, screen: 'ready', mistake: null, misses: 0 };
      // 点错了，往回走。上一步答过的，回到自查那一屏，马上能改
      if (s.screen === 'ready' && prev) return { ...s, step: s.step - 1, screen: prev.kind === 'run' && s.answers[prev.index] ? 'check' : 'ready', mistake: null, misses: 0 };
      return s;
    }
    case 'again':
      return s.screen === 'fix' ? { ...s, screen: 'ready' } : s;
    case 'next':
      return s.screen === 'ready' || s.screen === 'fix' ? advance() : s;
    case 'tick':
      return s.screen === 'pass' ? { ...s, ticks: s.ticks.map((x, i) => (i === a.i ? !x : x)) } : s;
    case 'finish':
      return s.screen === 'pass' ? { ...s, screen: 'end', passed: s.ticks.every(Boolean) } : s;
  }
}

const KEY = 'yitang.session';
/** 练到一半的那次，存在本机。存不了就只在当前页面里有效 */
export const half = {
  get: () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  set: (s: Session | null) => {
    try {
      if (s) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch {
      /* 见上 */
    }
  },
};

/** 手机可能在口袋里被系统关掉页面：同一天回来，接着上次的地方 */
export function restore(raw: string | null, d: Drill, day: string): Session | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Session;
    const ok =
      s.drill === d.id &&
      s.day === day &&
      ['start', 'ready', 'ride', 'check', 'unsure', 'which', 'fix', 'pass'].includes(s.screen) &&
      Array.isArray(s.answers) &&
      s.answers.length === d.runs.length &&
      Array.isArray(s.ticks) &&
      s.ticks.length === d.pass.length &&
      (s.mistake === null || s.mistake === 'run' || !!d.mistakes[s.mistake]) &&
      Number.isInteger(s.step) &&
      s.step >= 0 &&
      s.step < d.runs.length + (s.warm ? 2 : 1);
    return ok && s.screen !== 'start' ? s : null;
  } catch {
    return null;
  }
}
