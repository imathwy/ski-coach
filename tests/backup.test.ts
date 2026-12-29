import { describe, expect, it } from 'vitest';
import { DRILLS, STAGES } from '../src/content';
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

describe('带走进度', () => {
  it('复制再粘贴，一个字段都不少', () => {
    expect(unpack(url(some))).toEqual(some);
    expect(unpack(pack(some))).toEqual(some);
    expect(unpack(`  ${url(some)}\n`)).toEqual(some);
  });

  it('全部练习都练过时，链接也不会太长，而且不含需要转义的字符', () => {
    const all: Progress = { v: 1, stage: 'dynamic', drills: Object.fromEntries(DRILLS.map((d) => [d.id, { last: '2027-01-09', times: 12, runs: d.runs.map(() => 'y' as const), passed: '2027-01-09' }])), exams: Object.fromEntries(STAGES.map((s) => [s.id, s.exam.items.map(() => true)])) };
    expect(unpack(url(all))).toEqual(all);
    expect(pack(all).length).toBeLessThan(1600);
    expect(pack(all)).toMatch(/^[\w.~-]+$/);
  });

  it('聊天软件吃掉结尾的点，也不影响', () => {
    const { exams, ...plain } = some;
    expect(exams).toBeDefined();
    const cut = url(plain).replace(/\.$/, '');
    expect(cut).not.toBe(url(plain));
    expect(unpack(cut)).toEqual(plain);
  });

  it('乱七八糟的文字：不报错，也不会写进坏数据', () => {
    for (const bad of ['', '你好', 'https://example.com', '#p=', '#p=1~parallel', '#p=2~parallel~cradle.20270109.1.yyyy.', '#p=1~x~nope.20270109.1.y.', '#p=1~~cradle.xx.1.y.']) expect(unpack(bad), bad).toBeNull();
    const odd = unpack('#p=1~nope~cradle.20270109.-5.yq.99~__proto__.20270109.1.y.')!;
    expect(odd).toEqual({ v: 1, drills: { cradle: { last: '2027-01-09', times: 1, runs: ['y', null, null, null] } } });
    for (const bad of ['#p=1~~-stork.', '#p=1~~-stork', '#p=1~~-nope.111', '#p=1~~-__proto__.111', '#p=1~~-stork.0000']) expect(unpack(bad), bad).toBeNull();
  });

  it('1.0 版复制出来的链接，照样能并进来', () => {
    const old = 'https://example.com/ski-coach/about/#p=1~transition~cradle.20270109.3.yyyy.20270109~stork.20270110.1.yn--.';
    expect(unpack(old)).toEqual({
      v: 1,
      stage: 'transition',
      drills: {
        cradle: { last: '2027-01-09', times: 3, runs: ['y', 'y', 'y', 'y'], passed: '2027-01-09' },
        stork: { last: '2027-01-10', times: 1, runs: ['y', 'n', null, null] },
      },
    });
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
