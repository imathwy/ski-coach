import { describe, expect, it } from 'vitest';
import { DRILLS, drillById } from '../src/content';
import { ALL_PATHS, metaOf } from '../src/meta';
import { parse } from '../src/router';
import { Action, Session, reduce, restore, startSession, stepsOf } from '../src/session/session';
import { EMPTY, Progress, countPassed, logSession, nextDrill, openRun, parseProgress, statusOf, today } from '../src/store/progress';

const cradle = drillById('cradle')!;
const parallel = drillById('parallel')!;
const DAY = '2027-01-09';

function play(s: Session, warm: typeof cradle | null, ...as: Action[]) {
  const steps = stepsOf(drillById(s.drill)!, warm);
  return as.reduce((x, a) => reduce(x, a, steps), s);
}

describe('上雪流程', () => {
  it('每组都做到：热身、四组、正常滑一趟，然后看过关标准', () => {
    let s = startSession(cradle, parallel, DAY);
    s = play(s, parallel, { t: 'begin' }, { t: 'ride' }, { t: 'stop' });
    expect(s).toMatchObject({ step: 1, screen: 'ready' });
    for (let i = 0; i < cradle.runs.length; i++) s = play(s, parallel, { t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'y' });
    expect(s.answers).toEqual(['y', 'y', 'y', 'y']);
    expect(stepsOf(cradle, parallel)[s.step].kind).toBe('free');
    s = play(s, parallel, { t: 'ride' }, { t: 'stop' });
    expect(s.screen).toBe('pass');
    s = play(s, parallel, ...cradle.pass.map((_, i) => ({ t: 'tick', i }) as Action), { t: 'finish' });
    expect(s).toMatchObject({ screen: 'end', passed: true });
  });

  it('没做到：先认错误，再给改法，可以重来，也可以往下走', () => {
    const at = play(startSession(cradle, null, DAY), null, { t: 'begin' }, { t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'n' });
    expect(at).toMatchObject({ screen: 'which', misses: 1 });
    const fix = play(at, null, { t: 'blame', i: 1 });
    expect(fix).toMatchObject({ screen: 'fix', mistake: 1 });
    expect(play(fix, null, { t: 'again' })).toMatchObject({ screen: 'ready', step: 0, misses: 1 });
    expect(play(fix, null, { t: 'next' })).toMatchObject({ screen: 'ready', step: 1, misses: 0, mistake: null });
    expect(play(fix, null, { t: 'again' }, { t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'n' }).misses).toBe(2);
  });

  it('说不准：先教怎么判断，再回答一次', () => {
    const s = play(startSession(cradle, null, DAY), null, { t: 'begin' }, { t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'u' });
    expect(s).toMatchObject({ screen: 'unsure', step: 0 });
    expect(play(s, null, { t: 'answer', a: 'u' })).toMatchObject({ screen: 'ready', step: 1, answers: ['u', null, null, null] });
  });

  it('过关标准差一条，就不算过关', () => {
    const s: Session = { ...startSession(cradle, null, DAY), screen: 'pass', ticks: [true, true, false] };
    expect(play(s, null, { t: 'finish' })).toMatchObject({ screen: 'end', passed: false });
  });

  it('口袋里误触无效的操作，状态不变', () => {
    const s = play(startSession(cradle, null, DAY), null, { t: 'begin' }, { t: 'ride' });
    for (const a of [{ t: 'begin' }, { t: 'ride' }, { t: 'next' }, { t: 'finish' }, { t: 'answer', a: 'y' }] as Action[]) expect(play(s, null, a)).toBe(s);
  });

  it('每个练习都能从头走到尾', () => {
    for (const d of DRILLS) {
      let s = play(startSession(d, null, DAY), null, { t: 'begin' });
      let guard = 0;
      while (s.screen !== 'pass' && guard++ < 50) s = play(s, null, { t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'y' });
      expect(s.screen, d.id).toBe('pass');
    }
  });

  it('页面被系统关掉后，同一天能接着练，隔天重新开始', () => {
    const s = play(startSession(cradle, null, DAY), null, { t: 'begin' }, { t: 'ride' });
    const raw = JSON.stringify(s);
    expect(restore(raw, cradle, DAY)).toEqual(s);
    expect(restore(raw, cradle, '2027-01-10')).toBeNull();
    expect(restore(raw, parallel, DAY)).toBeNull();
    expect(restore('{坏数据', cradle, DAY)).toBeNull();
    expect(restore(JSON.stringify({ ...s, step: 99 }), cradle, DAY)).toBeNull();
  });
});

describe('进度', () => {
  const log = (p: Progress, id: string, passed: boolean, day = DAY) => logSession(p, drillById(id)!, [], passed, day);

  it('按顺序推荐，过关了才换下一个，这一级都过了就往上走', () => {
    expect(nextDrill(EMPTY, 'parallel').id).toBe('parallel');
    let p = log(EMPTY, 'parallel', false);
    expect(nextDrill(p, 'parallel').id).toBe('parallel');
    p = log(p, 'parallel', true);
    expect(nextDrill(p, 'parallel').id).toBe('cradle');
    for (const id of ['cradle', 'stork', 'thousand-steps', 'hockey-stop']) p = log(p, id, true);
    expect(countPassed(p, 'parallel')).toEqual([5, 5]);
    expect(nextDrill(p, 'parallel').stage).toBe('transition');
  });

  it('全部过关以后，推荐最久没练的复习', () => {
    let p = EMPTY;
    DRILLS.forEach((d, i) => (p = log(p, d.id, true, `2027-01-${String((i % 28) + 1).padStart(2, '0')}`)));
    p = log(p, 'glide', true, '2026-12-01');
    expect(nextDrill(p, 'wedge').id).toBe('glide');
  });

  it('过关以后再练，不会退回没过关；自查结果会合并', () => {
    let p = logSession(EMPTY, cradle, ['y', 'n', null, null], true, DAY);
    p = logSession(p, cradle, [null, 'y', null, 'u'], false, '2027-01-10');
    expect(p.drills.cradle).toEqual({ last: '2027-01-10', times: 2, runs: ['y', 'y', null, 'u'], passed: DAY });
    expect(openRun(p, cradle)).toBe(2);
    expect(statusOf(p, 'cradle')).toBe('passed');
  });

  it('同一天每答一组就记一次，只算练了一天', () => {
    let p = logSession(EMPTY, cradle, ['y', null, null, null], false, DAY);
    p = logSession(p, cradle, ['y', 'n', null, null], false, DAY);
    expect(p.drills.cradle).toEqual({ last: DAY, times: 1, runs: ['y', 'n', null, null] });
  });

  it('坏数据不会让页面打不开', () => {
    for (const raw of [null, '', 'null', '[]', '{}', '{"v":2}', '{"v":1,"drills":{"没有":{}}}', '{"v":1,"drills":{"cradle":5}}', '{"v":1,"stage":"x"}']) expect(parseProgress(raw).drills).toEqual({});
    const ok = parseProgress('{"v":1,"stage":"carve","voice":true,"drills":{"cradle":{"last":"2027-01-01","times":-3,"runs":["y","z"]}}}');
    expect(ok).toEqual({ v: 1, stage: 'carve', voice: true, drills: { cradle: { last: '2027-01-01', times: 1, runs: ['y', null, null, null] } } });
  });

  it('日期按本地时间算', () => expect(today(new Date(2027, 0, 9, 23, 50))).toBe('2027-01-09'));
});

describe('地址', () => {
  const B = '/ski-coach/';
  it('每个预渲染地址都能对上页面，并有自己的标题', () => {
    const titles = ALL_PATHS.map((p) => {
      const r = parse(B + p, B);
      expect(r.name, p).not.toBe('missing');
      return metaOf(r).title;
    });
    expect(new Set(titles).size).toBe(titles.length);
  });
  it('不认识的地址给出“没有这一页”', () => {
    for (const p of ['d/', 'd/nope/', 'go/', 'fix/nope/', 'x/', 'd/cradle/more/']) expect(parse(B + p, B).name, p).toBe('missing');
    expect(parse('/ski-coach', B).name).toBe('home');
    expect(parse('/ski-coach/d/cradle/index.html', B)).toEqual({ name: 'drill', id: 'cradle' });
  });
});
