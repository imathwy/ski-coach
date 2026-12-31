import { useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { STAGES, aimName, drillById, drillsOf, easierThan, extrasOf, rungsOf } from '../content';
import type { Drill, Stage as Level } from '../content';
import { stepBack } from '../content/easier';
import { t } from '../lang';
import { backAt, link } from '../router';
import { markRun, passedStage, progress, saveProgress, statusOf, tickExam, today } from '../store/progress';
import { useHeld } from '../ui/held';
import { Back, Check, Forward } from '../ui/icons';
import { RunSign, StatusTag, TraceMark } from '../ui/marks';
import { Player, runLook } from '../ui/Player';
import { Runs, didRun, stepId, useEarlyTicks } from '../ui/Runs';
import { Tabs } from '../ui/Tabs';

type Tab = 'steps' | 'more';

/** 更多动作：点开一个，小人就演一个 */
function More({ list, at, onPick }: { list: Drill[]; at: Drill; onPick: (d: Drill) => void }) {
  const hold = useHeld(at);
  return (
    <ul class="extras">
      {list.map((d) => {
        const on = d === at;
        return (
          <li key={d.id} id={d.id} class={on ? 'on' : ''}>
            <button
              type="button"
              class="extra-name"
              aria-expanded={on}
              onClick={(e) => {
                hold(e.currentTarget);
                onPick(d);
              }}
            >
              <TraceMark drill={d} size={64} />
              <span>
                <strong>{d.title}</strong>
                <span>{d.goal}</span>
              </span>
              <StatusTag s={statusOf(progress.value, d.id)} />
            </button>
            <div class="extra" hidden={!on}>
              <p>{d.act}</p>
              <p>
                {t('练的是', 'Works on: ')}
                <a href={link.moves(d.aim)}>{aimName(d)}</a>
                {t('。', '')}
              </p>
              <p class="run-act">
                <a class="btn-snow" href={link.go(d.id)}>
                  {t('上雪练', 'Ski it')}
                </a>
                <a class="btn-line" href={link.drill(d.id)}>
                  {t(`分 ${d.runs.length} 步练会它`, `Learn it in ${d.runs.length} steps`)}
                </a>
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** 一级一页：一步一步练什么，怎样算过关，做不到是什么问题、退回哪一步 */
export function StagePage({ s }: { s: Level }) {
  const p = progress.value;
  const drills = drillsOf(s.id);
  /** 这一级的每一步，按顺序排成一条 */
  const rungs = useMemo(() => rungsOf(s.id), [s]);
  const extras = extrasOf(s.id);
  const tab = useSignal<Tab>('steps');
  /** 正在看哪一步 */
  const at = useSignal(0);
  /** 更多动作里，正在看哪一个 */
  const extra = useSignal(extras[0]);
  const wrong = useSignal(false);
  const playing = useSignal(false);
  /** 换好以后，把哪一块滚到眼前 */
  const jump = useRef('');
  const jumps = useSignal(0);
  void jumps.value;
  /** 要去的就是现在开着的那一步，什么都没变，也得重画一次才会滚过去 */
  const jumpTo = (id: string) => {
    jump.current = id;
    jumps.value++;
  };

  const now = rungs[at.value];
  const did = (i: number) => didRun(p.drills[rungs[i].drill.id], rungs[i].run);
  const count = rungs.filter((_, i) => did(i)).length;
  const find = (id: string, run: number) => rungs.findIndex((r) => r.drill.id === id && r.run === run);

  /** 记在地址里：看完一个动作退回来，还在原来那一个 */
  const note = (hash: string) => history.replaceState(null, '', location.pathname + hash);
  const showExtra = (d: Drill) => {
    tab.value = 'more';
    extra.value = d;
    note(`#${d.id}`);
  };
  const turnTo = (t: Tab) => {
    if (t === 'more') showExtra(extra.value);
    else show(at.value); // 看到第几步也记下，去别的页面再回来还是它
  };
  const show = (i: number, scroll = false) => {
    const id = stepId(rungs[i].drill, rungs[i].run);
    if (scroll) jumpTo(id);
    tab.value = 'steps';
    at.value = i;
    wrong.value = false;
    note(`#${id}`);
  };
  /** 从“做不到？先找问题”跳到上面去。先在地址里留一站，按返回还回到这里 */
  const leaveStuck = (go: () => void) => {
    note('#stuck');
    history.pushState(null, '', location.href);
    go();
  };
  // 链接里写了哪一步、哪个动作就看哪个，不然从还没做到的第一步接着看
  useEffect(() => {
    const read = (scroll = true) => {
      const id = location.hash.slice(1);
      const i = rungs.findIndex((r) => stepId(r.drill, r.run) === id);
      if (i >= 0) show(i, scroll);
      const d = id === 'more' ? extras[0] : extras.find((x) => x.id === id);
      if (d) {
        if (scroll) jumpTo(id === 'more' ? 'panel' : id);
        tab.value = 'more';
        extra.value = d;
      }
      return i >= 0 || !!d;
    };
    // 这时进度刚从本机读出来，要用最新的
    const y = backAt;
    if (!read(y === null)) at.value = Math.max(0, rungs.findIndex((r) => !didRun(progress.peek().drills[r.drill.id], r.run)));
    if (y !== null) requestAnimationFrame(() => window.scrollTo(0, y));
    const moved = () => {
      if (!read()) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    };
    window.addEventListener('hashchange', moved);
    return () => window.removeEventListener('hashchange', moved);
  }, []);
  useLayoutEffect(() => {
    const el = jump.current && document.getElementById(jump.current);
    if (!el) return;
    jump.current = '';
    // 更多动作一行就看得全，已经在眼前就别动；步子展开很长，放到最上面
    el.scrollIntoView({ block: tab.value === 'more' ? 'nearest' : 'start' });
    el.querySelector('button')?.focus({ preventScroll: true });
  });

  const tick = (i: number) => saveProgress(tickExam(progress.peek(), s.id, i));
  const ticks = useEarlyTicks<HTMLUListElement>((i) => progress.peek().exams?.[s.id]?.[i] || tick(i));

  const onward = (i: number) => {
    if (i + 1 < rungs.length) show(i + 1, true);
    else document.getElementById('exam')?.scrollIntoView();
  };
  /** 退一步：同一个练习里往前一步，已经是第一步就退回更简单的练习 */
  const back = (i: number) => {
    const { drill, run } = rungs[i];
    if (run > 0) {
      const no = stepBack(drill.id, run + 1);
      if (!no) return null;
      return (
        <button type="button" class="step-back" onClick={() => show(find(drill.id, no - 1), true)}>
          {t(`还是不行，退回第 ${no} 步`, `Still stuck? Go back to step ${no}`)}
        </button>
      );
    }
    const easier = easierThan(drill);
    if (!easier) return null;
    const to = find(easier.drill.id, easier.run ?? 0);
    const say = t(`还是不行，退回${easier.name}`, `Still stuck? Go back to ${easier.name}`);
    return to < 0 ? (
      <a class="step-back" href={link.easier(easier)}>
        {say}
      </a>
    ) : (
      <button type="button" class="step-back" onClick={() => show(to, true)}>
        {say}
      </button>
    );
  };

  const no = STAGES.indexOf(s);
  const [prev, next] = [STAGES[no - 1], STAGES[no + 1]];
  const passed = passedStage(p, s.id);

  return (
    <article class="drill">
      <div class="learn learn-slim">
        <header class="drill-head">
          <a class="crumb" href={`${link.home()}#${s.id}`}>
            <Back size={18} />
            {t('全部级别', 'All levels')}
          </a>
          <div class="stage-title">
            <RunSign run={s.run} no={s.no} size={52} />
            <h1>{s.name}</h1>
            {passed && <StatusTag s="passed" />}
          </div>
          <p>{s.goal}</p>
          <p class="stage-meta">
            <span>{t(`适合：${s.fit}`, `Start here if ${s.fit[0].toLowerCase()}${s.fit.slice(1)}`)}</span>
            {s.terrain}
            {t('。', '.')}
          </p>
        </header>

        <div class="learn-stage">
          {tab.value === 'more' ? (
            <Player drill={extra.value} look={{ view: extra.value.view, overlays: extra.value.overlays }} playing={playing} slim>
              <p class="now" aria-hidden="true">
                <span>{extra.value.title}</span>
              </p>
            </Player>
          ) : (
            <Player drill={now.drill} look={runLook(now.drill, now.run, wrong.value)} playing={playing} slim>
              {!wrong.value && (
                <p class="now" aria-hidden="true">
                  <b>{now.run + 1}</b>
                  <span>{now.drill.runs[now.run].focus}</span>
                </p>
              )}
            </Player>
          )}
        </div>

        <div class="learn-panel ladder">
          <Tabs
            label={t('这一级练什么', 'What to practice at this level')}
            tabs={[
              ['steps', t('一步一步练', 'Step by step')],
              ['more', t(`更多动作 ${extras.length}`, `${extras.length} more drills`)],
            ]}
            at={tab.value}
            onPick={turnTo}
          />
          <div class="panel" role="tabpanel" id="panel" aria-labelledby={`tab-${tab.value}`}>
            {tab.value === 'more' ? (
              <>
                <p>{t('不用全会。觉得哪里弱，就挑一两个，一天只练这一两个。', 'You don’t need them all. Pick one or two for your weak spots, and stick to those for the day.')}</p>
                <More list={extras} at={extra.value} onPick={showExtra} />
              </>
            ) : (
              <>
                <p>
                  {count > 0
                    ? t(`${rungs.length} 步，做到了 ${count} 步。`, `${rungs.length} steps, ${count} done. `)
                    : t(`${rungs.length} 步，点哪一步，小人就演哪一步。`, `${rungs.length} steps. Pick one and the 3D skier shows it. `)}
                  {t('做不到？', 'Stuck? ')}
                  <a href="#stuck">{t('先找问题', 'Find the problem first')}</a>
                </p>
                {drills.map((d) => {
                  const mine = now.drill === d;
                  const i0 = find(d.id, 0);
                  return (
                    <section class="rung" key={d.id} aria-labelledby={`rung-${d.id}`}>
                      <header>
                        <h2 id={`rung-${d.id}`}>
                          <a href={link.drill(d.id)}>
                            {d.title}
                            <Forward size={20} />
                          </a>
                        </h2>
                        <StatusTag s={statusOf(p, d.id)} />
                      </header>
                      <p>{d.act}</p>
                      <Runs
                        d={d}
                        at={mine ? now.run : null}
                        wrong={wrong.value}
                        log={p.drills[d.id]}
                        onPick={(i) => show(i0 + i)}
                        onWrong={(on) => (wrong.value = on)}
                        onward={
                          !rungs[at.value + 1]
                            ? t('对一遍过关标准', 'Go to the checklist')
                            : rungs[at.value + 1].drill === d
                              ? t('看下一步', 'Next step')
                              : t(`接着练“${rungs[at.value + 1].drill.title}”`, `Next: “${rungs[at.value + 1].drill.title}”`)
                        }
                        onNext={(i) => onward(i0 + i)}
                        onMark={(i, on) => saveProgress(markRun(progress.peek(), d, i, on, today()))}
                        back={(i) => back(i0 + i)}
                      />
                      {mine && (
                        <a class="btn-snow" href={link.go(d.id)}>
                          {t('上雪练', 'Ski it')}
                        </a>
                      )}
                    </section>
                  );
                })}
                <button
                  type="button"
                  class="step-back ladder-more"
                  onClick={() => {
                    jumpTo('panel');
                    showExtra(extra.value);
                  }}
                >
                  {t(`练腻了？这一级还有 ${extras.length} 个动作，挑着练`, `Want a change? This level has ${extras.length} more drills to pick from`)}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div class="drill-body stage-body">
        <section class="exam" aria-labelledby="exam">
          <h2 id="exam">{t('怎样算过关', 'What it takes to pass')}</h2>
          <p>{s.exam.how}</p>
          <ul class="ticks" ref={ticks}>
            {s.exam.items.map((x, i) => (
              <li key={x}>
                <label>
                  <input type="checkbox" autocomplete="off" checked={!!p.exams?.[s.id]?.[i]} onChange={() => tick(i)} />
                  <span>{x}</span>
                </label>
              </li>
            ))}
          </ul>
          <div role="status">
            {passed ? (
              <p class="exam-done">
                <strong>
                  <Check size={26} />
                  {t(`${s.name}过关了`, `${s.name} passed`)}
                </strong>
                {next ? t(`下一级是${next.name}：${next.goal}`, `Next level: ${next.name}. ${next.goal}`) : t('整条路线走完了。回头挑一级最弱的，再走一遍。', 'That’s every level. Go back to your weakest one and ski it again.')}
              </p>
            ) : (
              <p class="exam-wait">{t('做到一条勾一条，全勾上再去下一级。', 'Check off each one as you get it. Once they’re all checked, move up a level.')}</p>
            )}
          </div>
          {passed && next && (
            <a class="btn" href={link.stage(next.id)}>
              {t(`去第 ${next.no} 级`, `Go to level ${next.no}`)}
            </a>
          )}
        </section>

        <section class="stuck" aria-labelledby="stuck">
          <h2 id="stuck">{t('做不到？先找问题', 'Stuck? Find the problem first')}</h2>
          <ul>
            {s.stuck.map((k) => (
              <li key={k.see}>
                <h3>{k.see}</h3>
                <p>{k.why}</p>
                <button type="button" class="step-back" onClick={() => leaveStuck(() => show(find(k.go, k.run), true))}>
                  {find(k.go, k.run) < at.value
                    ? t(`退回“${drillById(k.go)!.title}”第 ${k.run + 1} 步`, `Go back to step ${k.run + 1} of “${drillById(k.go)!.title}”`)
                    : t(`去练“${drillById(k.go)!.title}”第 ${k.run + 1} 步`, `Go to step ${k.run + 1} of “${drillById(k.go)!.title}”`)}
                </button>
                {k.more && (
                  <button
                    type="button"
                    class="step-back"
                    onClick={() =>
                      leaveStuck(() => {
                        jumpTo(k.more!);
                        showExtra(drillById(k.more!)!);
                      })
                    }
                  >
                    {t(`换个练法：${drillById(k.more)!.title}`, `Try it another way: ${drillById(k.more)!.title}`)}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p class="stuck-more">
            {t('都不像？', 'None of these? ')}
            <a href={link.faults()}>{t('按毛病查', 'Browse all problems')}</a>
          </p>
        </section>
      </div>

      <nav class="around" aria-label={t('前后级别', 'Previous and next level')}>
        {prev ? (
          <a href={link.stage(prev.id)} class="around-prev">
            <Back />
            <span>
              {t('上一级', 'Previous level ')}
              <strong>{prev.name}</strong>
            </span>
          </a>
        ) : (
          <span />
        )}
        {next && (
          <a href={link.stage(next.id)} class="around-next">
            <span>
              {t('下一级', 'Next level ')}
              <strong>{next.name}</strong>
            </span>
            <Forward />
          </a>
        )}
      </nav>
    </article>
  );
}
