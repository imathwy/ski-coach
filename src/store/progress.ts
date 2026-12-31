import { signal } from '@preact/signals';
import { DRILLS, STAGES, drillById, drillsOf, stageById } from '../content';
import type { Drill, StageId } from '../content';
import { t } from '../lang';

/** 自查答案：y 做到了 / n 没做到 / u 说不准 */
export type Answer = 'y' | 'n' | 'u';

export interface DrillLog {
  /** 最近一次练的日期，YYYY-MM-DD */
  last: string;
  /** 上雪练过几天 */
  times: number;
  /** 每一步最近一次的自查 */
  runs: (Answer | null)[];
  /** 过关的日期 */
  passed?: string;
}

export interface Progress {
  v: 1;
  /** 在哪一级：自己选的，或者练到更高的一级时跟上去的 */
  stage?: StageId;
  drills: Record<string, DrillLog>;
  /** 每一级的过关标准，勾了哪几条 */
  exams?: Partial<Record<StageId, boolean[]>>;
  /** 滑行中用语音提醒 */
  voice?: boolean;
  /** 用谁的声音，自己选过才有 */
  who?: Who;
}

export type Who = 'f' | 'm';
/** 没选过声音时用哪个。英文先用母语是英语的那个 */
export const WHO: Who = t('f', 'm');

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

/** 还没做到的第一步；都做到了返回 -1 */
export function openRun(p: Progress, d: Drill): number {
  const runs = p.drills[d.id]?.runs;
  return runs ? d.runs.findIndex((_, i) => runs[i] !== 'y') : -1;
}

/** 练到更高的一级，首页就跟到那一级；回头复习，不往回退 */
function climb(p: Progress, to: StageId): Progress {
  const no = (id?: StageId) => STAGES.findIndex((s) => s.id === id);
  return no(to) > no(p.stage) ? { ...p, stage: to } : p;
}

/** 上次最后练的那个，要是还没过关。同一天练的，排在后面的更新；1.2.0 存下的顺序是第一次练的先后，所以先比日期 */
export function lastOpen(p: Progress): Drill | null {
  const id = Object.keys(p.drills)
    .filter(drillById)
    .reduce((a, b) => (a && p.drills[a].last > p.drills[b].last ? a : b), '');
  return id && !p.drills[id].passed ? drillById(id)! : null;
}

/** 每答完一步就记一次；同一天重复调用不会多算 */
export function logSession(p: Progress, d: Drill, answers: (Answer | null)[], passed: boolean, day: string): Progress {
  const { [d.id]: old, ...others } = p.drills as Record<string, DrillLog | undefined>;
  const log: DrillLog = {
    last: day,
    times: old ? old.times + (old.last === day ? 0 : 1) : 1,
    runs: d.runs.map((_, i) => answers[i] ?? old?.runs[i] ?? null),
  };
  if (passed || old?.passed) log.passed = passed ? day : old!.passed;
  return climb({ ...p, drills: { ...(others as Progress['drills']), [d.id]: log } }, d.stage);
}

/** 没进上雪模式，在页面上自己勾：这一步做到了，或者取消 */
export function markRun(p: Progress, d: Drill, i: number, on: boolean, day: string): Progress {
  if (on) return logSession(p, d, d.runs.map((_, j) => (j === i ? 'y' : null)), false, day);
  const { [d.id]: old, ...others } = p.drills;
  if (!old) return p;
  const runs = old.runs.map((x, j) => (j === i ? null : x));
  // 一步都不剩，就当没练过
  return { ...p, drills: runs.some(Boolean) || old.passed ? { ...p.drills, [d.id]: { ...old, runs } } : others };
}

/** 这一级的过关标准，勾上或者取消第 i 条。全勾上就去下一级 */
export function tickExam(p: Progress, stage: StageId, i: number): Progress {
  const now = stageById(stage)!.exam.items.map((_, j) => (p.exams?.[stage]?.[j] ?? false) !== (j === i));
  const next = STAGES[STAGES.findIndex((s) => s.id === stage) + 1];
  return climb({ ...p, exams: { ...p.exams, [stage]: now } }, next && now.every(Boolean) ? next.id : stage);
}
export const passedStage = (p: Progress, stage: StageId): boolean => stageById(stage)!.exam.items.every((_, i) => p.exams?.[stage]?.[i]);

/**
 * 不认识的动作和级别，多半是更新的版本加的。原样留着：不然旧页面一保存，就把它们抹掉了。
 * 名字要像个编号，别的不收
 */
const ID = /^[a-z][a-z0-9-]{0,40}$/;
/** 认得的，长短和现在的内容对齐；不认得的，有几个算几个 */
const slots = (known: unknown[] | undefined, list: unknown[]) => Array.from({ length: known?.length ?? list.length }, (_, i) => list[i]);

/** 一条都没勾的级别不留 */
function parseExams(raw: unknown): Progress['exams'] {
  const out: Progress['exams'] = {};
  for (const [id, list] of Object.entries(raw && typeof raw === 'object' ? raw : {}))
    if (ID.test(id) && Array.isArray(list) && list.some((x) => x === true)) out[id as StageId] = slots(stageById(id as StageId)?.exam.items, list).map((x) => x === true);
  return Object.keys(out).length ? out : undefined;
}

/** 本地存储里的内容可能来自别的版本或被改过，写坏的不收 */
export function parseProgress(raw: string | null): Progress {
  if (!raw) return EMPTY;
  try {
    const o = JSON.parse(raw) as Partial<Progress>;
    if (!o || typeof o !== 'object' || o.v !== 1) return EMPTY;
    const drills: Progress['drills'] = {};
    for (const [id, l] of Object.entries(o.drills ?? {})) {
      if (!ID.test(id) || !l || typeof l !== 'object' || typeof l.last !== 'string') continue;
      drills[id] = {
        last: l.last,
        times: Number.isFinite(l.times) ? Math.max(1, Math.floor(l.times)) : 1,
        runs: slots(drillById(id)?.runs, Array.isArray(l.runs) ? l.runs : []).map((x) => (['y', 'n', 'u'].includes(x as string) ? (x as Answer) : null)),
        ...(typeof l.passed === 'string' ? { passed: l.passed } : {}),
      };
    }
    const exams = parseExams(o.exams);
    return {
      v: 1,
      drills,
      ...(exams ? { exams } : {}),
      ...(STAGES.some((s) => s.id === o.stage) ? { stage: o.stage } : {}),
      ...(typeof o.voice === 'boolean' ? { voice: o.voice } : {}),
      ...(o.who === 'f' || o.who === 'm' ? { who: o.who } : {}),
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

/** 以后要换格式，就换一个键名：旧页面认不出新格式，会当成没练过，再存回去 */
const KEY = 'yitang.progress';
export const progress = signal<Progress>(EMPTY);
/** 上一次没存进去（浏览器不让存，或者存满了） */
export const canSave = signal(true);

export function loadProgress() {
  try {
    progress.value = parseProgress(localStorage.getItem(KEY));
  } catch {
    /* 连读都不让读：等到要存的时候再说 */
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
  // 按“返回”，浏览器可能把整页原样放回来，中间别的页面记的它不知道
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) loadProgress();
  });
}
