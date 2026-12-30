import { describe, expect, it } from 'vitest';
import { ALL, STAGES } from '../src/content';
import { merge, pack, unpack } from '../src/store/backup';
import { EMPTY, Progress } from '../src/store/progress';

const some: Progress = {
  v: 1,
  stage: 'transition',
  drills: {
    cradle: { last: '2027-01-09', times: 3, runs: ['y', 'y', 'y', 'y'], passed: '2027-01-09' },
    'pivot-slip': { last: '2027-01-16', times: 1, runs: ['u', 'n', null] },
  },
  exams: { parallel: [true, true, true, true], stork: [true, false, false, true] },
};
const url = (p: Progress) => `https://example.com/ski-coach/about/#p=${pack(p)}`;
/** 完整地认出来的进度；少了一截的算 null */
const read = (text: string) => {
  const got = unpack(text);
  return got?.whole ? got.from : null;
};

describe('带走进度', () => {
  it('复制再粘贴，一个字段都不少', () => {
    expect(read(url(some))).toEqual(some);
    expect(read(pack(some))).toEqual(some);
  });

  it('全部练习都练过时，链接也不会太长，而且不含需要转义的字符', () => {
    const all: Progress = { v: 1, stage: 'dynamic', drills: Object.fromEntries(ALL.map((d) => [d.id, { last: '2027-01-09', times: 12, runs: d.runs.map(() => 'y' as const), passed: '2027-01-09' }])), exams: Object.fromEntries(STAGES.map((s) => [s.id, s.exam.items.map(() => true)])) };
    expect(read(url(all))).toEqual(all);
    expect(pack(all).length).toBeLessThan(3200);
    expect(pack(all)).toMatch(/^[\w.~-]+$/);
  });

  it('在聊天软件里走一趟：换行、改写 ~、后面粘着别的话，都认得出来', () => {
    const { exams, ...plain } = some;
    expect(exams).toBeDefined();
    for (const p of [some, plain]) {
      const s = url(p);
      // 结尾是数字，不会被当成标点吃掉
      expect(s).toMatch(/\d$/);
      const mid = s.length - 30;
      for (const t of [`  ${s}\n`, `${s.slice(0, mid)}\n${s.slice(mid)}`, s.replaceAll('~', '%7E'), `${s}。快看`, `${s} see you`, `这是我的进度 ${s}`]) expect(read(t), t).toEqual(p);
      // 看不见的字：零宽空格、连接符、左右方向标记、软连字符
      for (const c of ['\u200b', '\u200d', '\u2060', '\ufeff', '\u200e', '\u2068', '\u00ad']) expect(read(`${c}${s.slice(0, mid)}${c}${s.slice(mid)}${c}`), c.codePointAt(0)!.toString(16)).toEqual(p);
    }
  });

  it('链接被截断：说得出来，认得出的部分也还在', () => {
    const s = url(some);
    const cut = unpack(s.slice(0, s.indexOf('pivot-slip') + 14))!;
    expect(cut.whole).toBe(false);
    expect(cut.from.drills).toEqual({ cradle: some.drills.cradle });
    for (let n = s.indexOf('cradle') + 20; n < s.length; n++) expect(unpack(s.slice(0, n))?.whole, `截到第 ${n} 个字`).toBe(false);
  });

  it('乱七八糟的文字：不报错，也不会写进坏数据', () => {
    for (const bad of ['', '你好', 'https://example.com', '#p=', '#p=1~parallel', '#p=2~parallel~cradle.20270109.1.yyyy.', '#p=1~x~__proto__.20270109.1.y.', '#p=1~~cradle.xx.1.y.', '100%']) expect(unpack(bad), bad).toBeNull();
    const odd = unpack('#p=1~nope~cradle.20270109.-5.yq.99~__proto__.20270109.1.y.')!;
    expect(odd.from).toEqual({ v: 1, drills: { cradle: { last: '2027-01-09', times: 1, runs: ['y', null, null, null] } } });
    for (const bad of ['#p=1~~-stork.', '#p=1~~-stork', '#p=1~~-__proto__.111', '#p=1~~-stork.0000']) expect(unpack(bad), bad).toBeNull();
  });

  it('1.0 到 1.2 版复制出来的链接，照样能并进来。没有字数，少没少说不准', () => {
    const old = 'https://example.com/ski-coach/about/#p=1~transition~stork.20270110.1.yn--.~cradle.20270109.3.yyyy.20270109';
    const all = {
      v: 1,
      stage: 'transition',
      drills: {
        stork: { last: '2027-01-10', times: 1, runs: ['y', 'n', null, null] },
        cradle: { last: '2027-01-09', times: 3, runs: ['y', 'y', 'y', 'y'], passed: '2027-01-09' },
      },
    };
    // 后面粘着别的话，哪怕去掉空格以后和日期连在一起，过关记录也不能丢
    for (const t of [old, `${old}\n发自手机`, `${old} see you`, `${old}\n2027-01-11 10:21`, `${old.slice(0, 80)}\u200b${old.slice(80)}`]) expect(unpack(t), t).toEqual({ from: all, whole: null });
    // 结尾的点被吃掉了
    expect(unpack('#p=1~~stork.20270110.1.yn--')!.from.drills).toEqual({ stork: all.drills.stork });
    // 截掉半条也认不出来，所以不能说它是完整的
    expect(unpack(old.slice(0, old.indexOf('~cradle')))).toEqual({ from: { ...all, drills: { stork: all.drills.stork } }, whole: null });
  });

  it('合并：取最近一次，过关记录不丢，本机独有的也留着', () => {
    const here: Progress = {
      v: 1,
      stage: 'parallel',
      voice: true,
      drills: {
        cradle: { last: '2027-01-20', times: 1, runs: ['y', 'n', null, null] },
        carve: { last: '2027-01-02', times: 2, runs: [null, null, null, null] },
      },
      exams: { stork: [false, true, false, false], carve: [true, false, false, false] },
    };
    const m = merge(here, some);
    expect(m.drills.cradle).toEqual({ last: '2027-01-20', times: 3, runs: ['y', 'n', 'y', 'y'], passed: '2027-01-09' });
    expect(m.drills.carve).toEqual(here.drills.carve);
    expect(m.drills['pivot-slip']).toEqual(some.drills['pivot-slip']);
    expect([m.stage, m.voice]).toEqual(['parallel', true]);
    expect(m.exams).toEqual({ parallel: [true, true, true, true], stork: [true, true, false, true], carve: [true, false, false, false] });
    // 合并两遍，结果一样
    expect(merge(m, some)).toEqual(m);
  });

  it('新手机上还没练过：连级别一起带过来', () => {
    expect(merge({ ...EMPTY, stage: 'wedge' }, some)).toEqual(some);
  });
});
