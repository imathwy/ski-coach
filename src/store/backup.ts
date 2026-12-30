import { link } from '../router';
import type { StageId } from '../content';
import { Progress, parseProgress } from './progress';

/**
 * 把进度压成一段能放进链接的文字：
 * 1~级别~.后面一共多少个字~练习.最近日期.天数.每步自查.过关日期~……~-级别.过关标准勾了哪几条~0
 * 放在 # 后面，打开链接时不会发给服务器。
 * 字数用来发现链接被截断，也用来去掉后面粘上的话。结尾的 0 是因为聊天软件常把链接末尾的标点吃掉。
 * 1.2.0 和更早的链接没有这两样，旧版本遇到它们会跳过去。
 */
export function pack(p: Progress): string {
  const flat = (day?: string) => (day ?? '').replaceAll('-', '');
  const rows = Object.entries(p.drills).map(([id, l]) => [id, flat(l.last), l.times, l.runs.map((r) => r ?? '-').join(''), flat(l.passed)].join('.'));
  const exams = Object.entries(p.exams ?? {}).map(([id, ticks]) => `-${id}.${ticks.map(Number).join('')}`);
  const body = [...rows, ...exams, '0'].join('~');
  return `1~${p.stage ?? ''}~.${body.length}~${body}`;
}

/** 收下整条链接，或者只有后面那一段。whole：没有被截断；旧链接没有字数，说不准，是 null。认不出来就返回 null */
export function unpack(text: string): { from: Progress; whole: boolean | null } | null {
  // 聊天软件会在中间换行、夹进看不见的字（零宽空格之类），也会把 ~ 写成 %7E
  const flat = text.replace(/[\s\p{Cf}]+/gu, '').replace(/%7e/gi, '~');
  const [, stage, size, rest = ''] = /^1~([\w-]*)(?:~\.(\d+))?~?(.*)$/.exec(flat.split(/(?:#|%23)p=/).pop()!) ?? [];
  if (stage === undefined) return null;
  // 旧链接没有字数，只好读到第一个不该有的字为止
  const body = size ? rest.slice(0, Number(size)) : /^[\w~.-]*/.exec(rest)![0];
  const whole = size ? body.length === Number(size) : null;
  // 只认开头 8 位：旧链接后面粘着的话，去掉空格以后会和日期连在一起
  const day = (s?: string) => (/^\d{8}/.test(s ?? '') ? `${s!.slice(0, 4)}-${s!.slice(4, 6)}-${s!.slice(6, 8)}` : undefined);
  const drills: Record<string, unknown> = {};
  const exams: Record<string, boolean[]> = {};
  for (const r of body.split('~')) {
    const [id, last, times, runs = '', passed] = r.split('.');
    if (id.startsWith('-')) exams[id.slice(1)] = [...(last ?? '')].map((c) => c === '1');
    else if (day(last)) drills[id] = { last: day(last), times: Number(times), runs: [...runs], passed: day(passed) };
  }
  // 和本地存储走同一道检查，写坏的字段会被丢掉
  const from = parseProgress(JSON.stringify({ v: 1, stage, drills, exams }));
  return Object.keys(from.drills).length || from.exams ? { from, whole } : null;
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
