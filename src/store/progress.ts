import { signal } from '@preact/signals';
import { DRILLS, STAGES, drillById, drillsOf } from '../content';
import type { Drill, StageId } from '../content';

/** 自查答案：y 做到了 / n 没做到 / u 说不准 */
export type Answer = 'y' | 'n' | 'u';

export interface DrillLog {
  /** 最近一次练的日期，YYYY-MM-DD */
  last: string;
  /** 上雪练过几天 */
  times: number;
  /** 每一组最近一次的自查 */
  runs: (Answer | null)[];
  /** 过关的日期 */
  passed?: string;
}

export interface Progress {
  v: 1;
  /** 用户选的级别 */
  stage?: StageId;
  drills: Record<string, DrillLog>;
  /** 滑行中用语音提醒 */
  voice?: boolean;
}

export const EMPTY: Progress = { v: 1, drills: {} };
export type Status = 'new' | 'doing' | 'passed';

/* -------------------------------------------------------- 纯函数，便于测试 */

export function statusOf(p: Progress, id: string): Status {
  const log = p.drills[id];
  return log?.passed ? 'passed' : log ? 'doing' : 'new';
}

/** 从某一级开始，下一个该练什么；这一级都过了就往上走 */
export function nextDrill(p: Progress, stage: StageId): Drill {
  const from = DRILLS.findIndex((d) => d.stage === stage);
  const open = DRILLS.slice(from).find((d) => statusOf(p, d.id) !== 'passed');
  if (open) return open;
  // 全部过关：挑最久没练的一个复习
  return [...DRILLS.slice(from)].sort((a, b) => (p.drills[a.id]?.last ?? '').localeCompare(p.drills[b.id]?.last ?? ''))[0];
}

export function countPassed(p: Progress, stage: StageId): [passed: number, all: number] {
  const list = drillsOf(stage);
  return [list.filter((d) => statusOf(p, d.id) === 'passed').length, list.length];
}

/** 还没做到的第一组；都做到了返回 -1 */
export function openRun(p: Progress, d: Drill): number {
  const runs = p.drills[d.id]?.runs;
  return runs ? d.runs.findIndex((_, i) => runs[i] !== 'y') : -1;
}

/** 每答完一组就记一次；同一天重复调用不会多算 */
export function logSession(p: Progress, d: Drill, answers: (Answer | null)[], passed: boolean, day: string): Progress {
  const old = p.drills[d.id];
  const log: DrillLog = {
    last: day,
    times: old ? old.times + (old.last === day ? 0 : 1) : 1,
    runs: d.runs.map((_, i) => answers[i] ?? old?.runs[i] ?? null),
  };
  if (passed || old?.passed) log.passed = passed ? day : old!.passed;
  return { ...p, drills: { ...p.drills, [d.id]: log } };
}

/** 本地存储里的内容可能来自旧版本或被改过，只收下认得的部分 */
export function parseProgress(raw: string | null): Progress {
  if (!raw) return EMPTY;
  try {
    const o = JSON.parse(raw) as Partial<Progress>;
    if (!o || typeof o !== 'object' || o.v !== 1) return EMPTY;
    const drills: Progress['drills'] = {};
    for (const [id, l] of Object.entries(o.drills ?? {})) {
      const d = drillById(id);
      if (!d || !l || typeof l !== 'object' || typeof l.last !== 'string') continue;
      drills[id] = {
        last: l.last,
        times: Number.isFinite(l.times) ? Math.max(1, Math.floor(l.times)) : 1,
        runs: d.runs.map((_, i) => (Array.isArray(l.runs) && ['y', 'n', 'u'].includes(l.runs[i] as string) ? l.runs[i] : null)),
        ...(typeof l.passed === 'string' ? { passed: l.passed } : {}),
      };
    }
    return {
      v: 1,
      drills,
      ...(STAGES.some((s) => s.id === o.stage) ? { stage: o.stage } : {}),
      ...(typeof o.voice === 'boolean' ? { voice: o.voice } : {}),
    };
  } catch {
    return EMPTY;
  }
}

/** 本地日期，不用 UTC，避免晚上练的算成前一天 */
export function today(d = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/* ------------------------------------------------------------- 浏览器存储 */

const KEY = 'yitang.progress';
export const progress = signal<Progress>(EMPTY);
/** 浏览器不让存（无痕模式、存储已满）时为 false */
export const canSave = signal(true);

export function loadProgress() {
  try {
    progress.value = parseProgress(localStorage.getItem(KEY));
  } catch {
    canSave.value = false;
  }
}

export function saveProgress(next: Progress) {
  progress.value = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    canSave.value = true;
  } catch {
    canSave.value = false;
  }
}

/** 另一个标签页改了进度，这里跟着变 */
export function watchProgress() {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) loadProgress();
  });
}
