import { link } from '../router';
import type { StageId } from '../content';
import { Progress, parseProgress } from './progress';

/**
 * 把进度压成一段能放进链接的文字：
 * 1~级别~练习.最近日期.天数.每步自查.过关日期~……~-级别.过关标准勾了哪几条
 * 放在 # 后面，打开链接时不会发给服务器。
 */
export function pack(p: Progress): string {
  const flat = (day?: string) => (day ?? '').replaceAll('-', '');
  const rows = Object.entries(p.drills).map(([id, l]) => [id, flat(l.last), l.times, l.runs.map((r) => r ?? '-').join(''), flat(l.passed)].join('.'));
  const exams = Object.entries(p.exams ?? {}).map(([id, ticks]) => `-${id}.${ticks.map(Number).join('')}`);
  return ['1', p.stage ?? '', ...rows, ...exams].join('~');
}

/** 收下整条链接，或者只有后面那一段。认不出来就返回 null */
export function unpack(text: string): Progress | null {
  const [v, stage, ...rows] = text.trim().split('#p=').pop()!.split('~');
  if (v !== '1') return null;
  const day = (s?: string) => (/^\d{8}$/.test(s ?? '') ? `${s!.slice(0, 4)}-${s!.slice(4, 6)}-${s!.slice(6)}` : undefined);
  const drills: Record<string, unknown> = {};
  const exams: Record<string, boolean[]> = {};
  for (const r of rows) {
    const [id, last, times, runs = '', passed] = r.split('.');
    if (id.startsWith('-')) exams[id.slice(1)] = [...(last ?? '')].map((c) => c === '1');
    else if (day(last)) drills[id] = { last: day(last), times: Number(times), runs: [...runs], passed: day(passed) };
  }
  // 和本地存储走同一道检查：不认识的练习、写坏的字段都会被丢掉
  const p = parseProgress(JSON.stringify({ v: 1, stage, drills, exams }));
  return Object.keys(p.drills).length || p.exams ? p : null;
}

export const backupUrl = (p: Progress) => `${location.origin}${link.about()}#p=${pack(p)}`;

/** 两份合成一份：同一个练习取最近练的那次，过关记录和勾过的标准都不会丢 */
export function merge(here: Progress, from: Progress): Progress {
  const drills = { ...here.drills };
  for (const [id, b] of Object.entries(from.drills)) {
    const a = drills[id];
    if (!a) {
      drills[id] = b;
      continue;
    }
    const [late, early] = b.last > a.last ? [b, a] : [a, b];
    const passed = late.passed ?? early.passed;
    drills[id] = {
      last: late.last,
      times: Math.max(a.times, b.times),
      runs: late.runs.map((r, i) => r ?? early.runs[i]),
      ...(passed ? { passed } : {}),
    };
  }
  // 新手机上还没练过，就用带过来的级别
  const fresh = !Object.keys(here.drills).length && !here.exams;
  const stage = fresh ? (from.stage ?? here.stage) : (here.stage ?? from.stage);
  const exams = { ...here.exams };
  for (const [id, b] of Object.entries(from.exams ?? {}) as [StageId, boolean[]][]) exams[id] = b.map((x, i) => x || !!exams[id]?.[i]);
  return { ...here, drills, ...(stage ? { stage } : {}), ...(Object.keys(exams).length ? { exams } : {}) };
}
