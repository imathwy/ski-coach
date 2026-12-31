import { describe, expect, it } from 'vitest';
import { ALL, DRILLS, drillById, easierThan, stageById } from '../src/content';
import { STEP_BACK, stepBack } from '../src/content/easier';
import { ALL_PATHS, metaOf } from '../src/meta';
import { parse } from '../src/router';
import { Action, Session, comeBack, detour, half, reduce, restore, startSession, stepsOf, unfinished } from '../src/session/session';
import { EMPTY, Progress, countPassed, lastOpen, logSession, markRun, nextDrill, openRun, parseProgress, passedStage, statusOf, tickExam, today } from '../src/store/progress';

const cradle = drillById('cradle')!;
const parallel = drillById('parallel')!;
const DAY = '2027-01-09';

function play(s: Session, warm: typeof cradle | null, ...as: Action[]) {
  const steps = stepsOf(drillById(s.drill)!, warm);
  return as.reduce((x, a) => reduce(x, a, steps), s);
}

describe('上雪流程', () => {
  it('每一步都做到：热身、四步、整个动作连起来滑一趟，然后看过关标准', () => {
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

  it('没做到：马上给这一步最常见的原因和改法；不像的话再自己认；可以重来，也可以往下走', () => {
    const at = play(startSession(cradle, null, DAY), null, { t: 'begin' }, { t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'n' });
    expect(at).toMatchObject({ screen: 'fix', mistake: 'run', misses: 1 });
    const which = play(at, null, { t: 'other' });
    expect(which.screen).toBe('which');
    const fix = play(which, null, { t: 'blame', i: 1 });
    expect(fix).toMatchObject({ screen: 'fix', mistake: 1, misses: 1 });
    expect(play(fix, null, { t: 'again' })).toMatchObject({ screen: 'ready', step: 0, misses: 1 });
    expect(play(fix, null, { t: 'next' })).toMatchObject({ screen: 'ready', step: 1, misses: 0, mistake: null });
    expect(play(fix, null, { t: 'again' }, { t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'n' }).misses).toBe(2);
  });

  it('退一步：回到上一步重新滑；已经是第一步就没有可退的', () => {
    const no: Action[] = [{ t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'n' }];
    const first = play(startSession(cradle, null, DAY), null, { t: 'begin' }, ...no);
    expect(play(first, null, { t: 'back' })).toBe(first);
    const third = play(startSession(cradle, null, DAY, 2), null, { t: 'begin' }, ...no, { t: 'again' }, ...no);
    expect(third).toMatchObject({ step: 2, misses: 2 });
    expect(play(third, null, { t: 'back' })).toMatchObject({ step: 1, screen: 'ready', misses: 0, mistake: null });
    // 前面是热身趟，不算一步
    const warmed = play(startSession(cradle, parallel, DAY), parallel, { t: 'begin' }, { t: 'ride' }, { t: 'stop' }, ...no);
    expect(warmed).toMatchObject({ step: 1, screen: 'fix' });
    expect(play(warmed, parallel, { t: 'back' })).toBe(warmed);
  });

  it('点错了往回走：没滑过的回到准备，答过的回到自查，马上能改', () => {
    const skipped = play(startSession(cradle, parallel, DAY), parallel, { t: 'begin' }, { t: 'next' }, { t: 'next' });
    expect(skipped).toMatchObject({ step: 2, screen: 'ready' });
    expect(play(skipped, parallel, { t: 'back' })).toMatchObject({ step: 1, screen: 'ready' });
    const top = play(skipped, parallel, { t: 'back' }, { t: 'back' });
    expect(top).toMatchObject({ step: 0, screen: 'ready' });
    expect(play(top, parallel, { t: 'back' })).toBe(top);

    const wrong = play(startSession(cradle, null, DAY), null, { t: 'begin' }, { t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'y' }, { t: 'back' });
    expect(wrong).toMatchObject({ step: 0, screen: 'check' });
    expect(play(wrong, null, { t: 'answer', a: 'n' })).toMatchObject({ step: 0, screen: 'fix', answers: ['n', null, null, null] });
  });

  it('说不准：先教怎么判断，再回答一次', () => {
    const s = play(startSession(cradle, null, DAY), null, { t: 'begin' }, { t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'u' });
    expect(s).toMatchObject({ screen: 'unsure', step: 0 });
    expect(play(s, null, { t: 'answer', a: 'u' })).toMatchObject({ screen: 'ready', step: 1, answers: ['u', null, null, null] });
    // 再滑一趟：只盯自查的那一条，答完就不盯了
    const again = play(s, null, { t: 'again' });
    expect(again).toMatchObject({ screen: 'ready', step: 0, watch: true });
    expect(play(again, null, { t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'y' })).toMatchObject({ step: 1, watch: false });
  });

  it('第 1 步连着做不到：只退到缺的那一步，做到了就回到原来那一步；一退再退也找得到路', () => {
    const no: Action[] = [{ t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'n' }];
    const yes: Action[] = [{ t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'y' }];
    const stork = drillById('stork')!;
    const stuck = play(startSession(stork, null, DAY), null, { t: 'begin' }, ...no, { t: 'again' }, ...no);
    const to = easierThan(stork)!;
    const one = detour(stuck, 0, to.drill, DAY, to.run);
    expect(one).toMatchObject({ drill: 'one-foot', step: 2, only: 2, screen: 'ready', after: [{ drill: 'stork', run: 0 }] });
    // 关掉页面再打开，还在这一步，也还记得回哪
    expect(restore(JSON.stringify(one), to.drill, DAY)).toEqual(one);
    expect(comeBack(play(one, null, ...yes), DAY)).toMatchObject({ drill: 'stork', step: 0, screen: 'ready' });
    expect(play(one, null, ...yes)).toMatchObject({ screen: 'end', passed: false, answers: [null, null, 'y'] });

    // 这一步也做不到：退回它的上一步，做到了还要再练这一步
    const lower = play(one, null, ...no, { t: 'again' }, ...no, { t: 'back' });
    expect(lower).toMatchObject({ step: 1, screen: 'ready' });
    expect(play(lower, null, ...yes)).toMatchObject({ step: 2, screen: 'ready' });

    // 半路又去练第三个：先回第二个的那一步，再回第一个
    const two = detour(one, 2, drillById('traverse')!, DAY);
    expect(two).toMatchObject({ drill: 'traverse', screen: 'start', after: [{ drill: 'one-foot', run: 2, only: 2 }, { drill: 'stork', run: 0 }] });
    const back = comeBack(two, DAY)!;
    expect(back).toMatchObject({ drill: 'one-foot', step: 2, only: 2, screen: 'ready', after: [{ drill: 'stork', run: 0 }] });
    expect(comeBack(back, DAY)).toMatchObject({ drill: 'stork', step: 0 });
    // 绕回原来那个，就不再欠它
    expect(detour(one, 2, stork, DAY).after).toMatchObject([{ drill: 'one-foot', run: 2, only: 2 }]);
  });

  it('退过来练完了：关掉页面再打开，回去的路还在；直接打开原来的练习，就接着原来那一步', () => {
    const stork = drillById('stork')!;
    const oneFoot = drillById('one-foot')!;
    const yes: Action[] = [{ t: 'ride' }, { t: 'stop' }, { t: 'answer', a: 'y' }];
    const done = play(detour(startSession(stork, null, DAY), 0, oneFoot, DAY, 2), null, ...yes);
    const raw = JSON.stringify(done);
    expect(restore(raw, oneFoot, DAY)).toEqual(done);
    expect(restore(raw, stork, DAY)).toMatchObject({ drill: 'stork', step: 0, screen: 'ready' });
    expect(restore(raw, parallel, DAY)).toBeNull();
    half.set(done);
    expect(unfinished(DAY)).toMatchObject({ drill: 'stork', step: 0 });
    expect(unfinished('2027-01-10')).toBeNull();
    half.set(null);
    // 没有欠着的，练完就完了
    expect(restore(JSON.stringify({ ...done, after: undefined }), oneFoot, DAY)).toBeNull();
  });

  it('退到别的练习，没练完就按“返回”：回到刚才说改法的那一屏；退过去的那一个也还在', () => {
    const stork = drillById('stork')!;
    const oneFoot = drillById('one-foot')!;
    const stuck: Session = { ...startSession(stork, null, DAY), screen: 'fix', mistake: 1, misses: 2 };
    const out = JSON.stringify(detour(stuck, 0, oneFoot, DAY, 2));
    expect(restore(out, stork, DAY)).toEqual(stuck);
    expect(restore(out, oneFoot, DAY)).toMatchObject({ drill: 'one-foot', step: 2, only: 2, screen: 'ready' });
    expect(restore(out, stork, '2027-01-10')).toBeNull();
    // 退了两层，也一层一层地回：中间那一层还记得自己是退过来练哪一步的
    const inner = play({ ...restore(out, oneFoot, DAY)!, screen: 'fix', mistake: 'run', misses: 2 }, null);
    const deep = JSON.stringify(detour(inner, 2, drillById('glide')!, DAY, 2));
    expect(restore(deep, oneFoot, DAY)).toMatchObject({ screen: 'fix', step: 2, only: 2, after: [{ drill: 'stork', mistake: 1 }] });
    // 旧版本存下来的没记原因，写坏的不收
    const old = { ...JSON.parse(out), after: [{ drill: 'stork', run: 0, mistake: 99 }] };
    expect(restore(JSON.stringify(old), stork, DAY)).toMatchObject({ screen: 'fix', step: 0, mistake: 'run', misses: 2 });
  });

  it('上一步反而更难的，退得更远；前面几步练的是另一回事，就没得退', () => {
    expect([stepBack('cradle', 4), stepBack('cradle', 3), stepBack('glide', 4), stepBack('glide', 2)]).toEqual([2, 2, 0, 1]);
    const s: Session = { ...startSession(cradle, null, DAY, 3), screen: 'fix', mistake: 'run', misses: 2 };
    expect(play(s, null, { t: 'back' })).toMatchObject({ step: 2, screen: 'ready' });
    expect(play(s, null, { t: 'back', to: 1 })).toMatchObject({ step: 1, screen: 'ready' });
    for (const [id, steps] of Object.entries(STEP_BACK))
      for (const [from, to] of Object.entries(steps)) {
        expect(drillById(id)!.runs[Number(from) - 1], id).toBeTruthy();
        expect(to).toBeLessThan(Number(from));
        expect(to).toBeGreaterThanOrEqual(0);
      }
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
    for (const d of ALL) {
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
    expect(restore(JSON.stringify({ ...s, screen: 'fix', mistake: 'run' }), cradle, DAY)).toMatchObject({ mistake: 'run' });
    expect(restore(JSON.stringify({ ...s, screen: 'fix', mistake: 9 }), cradle, DAY)).toBeNull();
    // 写坏的：热身的动作不认识，停在一步都没有的地方，欠着的写错了
    for (const bad of [{ warm: 'x' }, { step: -1 }, { step: 0.5 }, { step: 4, screen: 'check' }, { only: 9 }, { screen: 'start', after: [{ drill: 'x', run: 0 }] }])
      expect(restore(JSON.stringify({ ...s, ...bad }), cradle, DAY), JSON.stringify(bad)).toBeNull();
    for (const after of ['stork', [null], [{ drill: 'stork', run: 99 }]]) expect(restore(JSON.stringify({ ...s, after }), cradle, DAY)).toEqual(s);
  });

  it('滑到一半，浏览器忽然存不下了：以刚才的为准，不拿早先存下的', () => {
    const old = { getItem: () => JSON.stringify(startSession(cradle, null, DAY, 1)), setItem: () => { throw new Error('满了'); }, removeItem: () => {} };
    const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { value: old, configurable: true });
    try {
      half.set({ ...startSession(cradle, null, DAY, 3), screen: 'ready' });
      expect(unfinished(DAY)?.step).toBe(3);
    } finally {
      half.set(null);
      if (had) Object.defineProperty(globalThis, 'localStorage', had);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});

describe('进度', () => {
  it('上次最后练的那个没过关，下次就接着练它；过了关就不提', () => {
    expect(lastOpen(EMPTY)).toBeNull();
    let p = logSession(EMPTY, drillById('tap')!, ['y'], false, DAY);
    p = logSession(p, cradle, ['y', null, null, null], false, DAY);
    expect(lastOpen(p)?.id).toBe('cradle');
    // 又回去练前一个：以最近的为准
    p = logSession(p, drillById('tap')!, ['y'], false, DAY);
    expect(lastOpen(p)?.id).toBe('tap');
    expect(lastOpen(logSession(p, cradle, [], true, DAY))).toBeNull();
    // 1.2.0 存下的，按第一次练的先后排：看日期，不看排在哪
    const old: Progress = { ...EMPTY, drills: { stork: { last: '2027-01-08', times: 2, runs: ['y', null, null, null] }, tap: { last: '2027-01-02', times: 1, runs: [null, null, null] } } };
    expect(lastOpen(old)?.id).toBe('stork');
    // 更新的版本加的动作，这里不认识，跳过去
    expect(lastOpen({ ...p, drills: { ...p.drills, 'new-move': p.drills.tap } })?.id).toBe('tap');
  });

  const log = (p: Progress, id: string, passed: boolean, day = DAY) => logSession(p, drillById(id)!, [], passed, day);

  it('按顺序推荐，过关了才换下一个，这一级都过了就往上走', () => {
    expect(nextDrill(EMPTY, 'parallel').id).toBe('parallel');
    let p = log(EMPTY, 'parallel', false);
    expect(nextDrill(p, 'parallel').id).toBe('parallel');
    p = log(p, 'parallel', true);
    expect(nextDrill(p, 'parallel').id).toBe('cradle');
    for (const id of ['cradle', 'thousand-steps', 'hockey-stop']) p = log(p, id, true);
    expect(countPassed(p, 'parallel')).toEqual([4, 4]);
    expect(nextDrill(p, 'parallel').id).toBe('one-foot');
    expect(nextDrill(p, 'parallel').stage).toBe('stork');
  });

  it('更多动作练了、过了关，都不改主线的进度', () => {
    const p = log(log(EMPTY, 'tap', true), 'lift-ways', false);
    expect(statusOf(p, 'tap')).toBe('passed');
    expect(statusOf(p, 'lift-ways')).toBe('doing');
    expect(countPassed(p, 'stork')).toEqual([0, 4]);
    expect(nextDrill(p, 'stork').id).toBe('one-foot');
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

  it('在页面上直接记一步做到了：别的步子不动，也不会变成过关', () => {
    let p = logSession(EMPTY, cradle, ['n', 'n', null, null], false, DAY);
    p = markRun(p, cradle, 1, true, DAY);
    expect(p.drills.cradle).toEqual({ last: DAY, times: 1, runs: ['n', 'y', null, null] });
    // 能取消；一步都不剩，就当没练过
    p = markRun(p, cradle, 1, false, DAY);
    expect(p.drills.cradle.runs).toEqual(['n', null, null, null]);
    expect(markRun(markRun(EMPTY, cradle, 0, true, DAY), cradle, 0, false, DAY).drills).toEqual({});
  });

  it('一级的过关标准：一条一条勾，全勾上才算；再点一下就取消', () => {
    const n = stageById('stork')!.exam.items.length;
    let p = EMPTY;
    for (let i = 0; i < n; i++) {
      expect(passedStage(p, 'stork')).toBe(false);
      p = tickExam(p, 'stork', i);
    }
    expect(passedStage(p, 'stork')).toBe(true);
    expect(passedStage(p, 'parallel')).toBe(false);
    p = tickExam(p, 'stork', 0);
    expect(p.exams!.stork).toEqual([false, ...Array(n - 1).fill(true)]);
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
  });

  it('首页跟着练到的级别走：往上跟，回头复习不往回退，过关就到下一级', () => {
    let p = log(EMPTY, 'glide', false);
    expect(p.stage).toBe('wedge');
    p = log(p, 'cradle', false);
    expect(p.stage).toBe('parallel');
    p = log(p, 'glide', false);
    expect(p.stage).toBe('parallel');
    p = tickExam(p, 'stork', 0);
    expect(p.stage).toBe('stork');
    for (let i = 1; i < stageById('stork')!.exam.items.length; i++) p = tickExam(p, 'stork', i);
    expect(p.stage).toBe('transition');
    // 最后一级过关，还停在最后一级
    for (let i = 0; i < stageById('dynamic')!.exam.items.length; i++) p = tickExam(p, 'dynamic', i);
    expect(p.stage).toBe('dynamic');
  });

  it('坏数据不会让页面打不开', () => {
    for (const raw of [null, '', 'null', '[]', '{}', '{"v":2}', '{"v":1,"drills":{"没有":{}}}', '{"v":1,"drills":{"cradle":5}}', '{"v":1,"stage":"x"}']) expect(parseProgress(raw).drills).toEqual({});
    const ok = parseProgress('{"v":1,"stage":"carve","voice":true,"drills":{"cradle":{"last":"2027-01-01","times":-3,"runs":["y","z"]}}}');
    expect(ok).toEqual({ v: 1, stage: 'carve', voice: true, drills: { cradle: { last: '2027-01-01', times: 1, runs: ['y', null, null, null] } } });
  });

  it('更新的版本加的动作和级别，不认识也原样留着', () => {
    const saved = { v: 1, drills: { moguls: { last: '2027-01-09', times: 2, runs: ['y', 'n'], passed: '2027-01-09' } }, exams: { 'off-piste': [true, false] } };
    const p = parseProgress(JSON.stringify(saved));
    expect(p).toEqual(saved);
    // 在旧页面里接着练，再存回去，也还在
    expect(log(p, 'cradle', false).drills.moguls).toEqual(saved.drills.moguls);
  });

  it('过关标准的坏数据丢掉，长短对不上的补齐', () => {
    const read = (exams: unknown) => parseProgress(JSON.stringify({ v: 1, drills: {}, exams })).exams;
    for (const bad of [undefined, null, 5, [], {}, { __proto__: null, 不像编号: [true] }, { stork: 'yes' }, { stork: [] }, { stork: [false, 1, 'true'] }]) expect(read(bad)).toBeUndefined();
    expect(read({ stork: [true] })).toEqual({ stork: [true, false, false, false] });
    expect(read({ stork: Array(99).fill(true) })!.stork).toHaveLength(4);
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
    for (const p of ['d/', 'd/nope/', 's/', 's/nope/', 's/cradle/', 'go/', 'fix/nope/', 'x/', 'd/cradle/more/']) expect(parse(B + p, B).name, p).toBe('missing');
    expect(parse('/ski-coach', B).name).toBe('home');
    expect(parse('/ski-coach/d/cradle/index.html', B)).toEqual({ name: 'drill', id: 'cradle' });
    expect(parse('/ski-coach/s/stork/', B)).toEqual({ name: 'stage', id: 'stork' });
  });
});
