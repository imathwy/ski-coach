import { useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { STAGES, drillById, drillsOf, rungsOf } from '../content';
import type { Stage as Level } from '../content';
import { link } from '../router';
import { markRun, passedStage, progress, saveProgress, statusOf, tickExam, today } from '../store/progress';
import { Back, Check, Forward } from '../ui/icons';
import { RunSign, StatusTag } from '../ui/marks';
import { Player, runLook } from '../ui/Player';
import { Runs, didRun, stepId } from '../ui/Runs';

/** 一级一页：一步一步练什么，怎样算过关，做不到是什么问题、退回哪一步 */
export function StagePage({ s }: { s: Level }) {
  const p = progress.value;
  const drills = drillsOf(s.id);
  /** 这一级的每一步，按顺序排成一条 */
  const rungs = useMemo(() => rungsOf(s.id), [s]);
  /** 正在看哪一步 */
  const at = useSignal(0);
  const wrong = useSignal(false);
  const playing = useSignal(false);
  /** 换好以后，把那一步滚到眼前 */
  const jump = useRef(false);

  const now = rungs[at.value];
  const did = (i: number) => didRun(p.drills[rungs[i].drill.id], rungs[i].run);
  const count = rungs.filter((_, i) => did(i)).length;
  const find = (id: string, run: number) => rungs.findIndex((r) => r.drill.id === id && r.run === run);

  const show = (i: number, scroll = false) => {
    jump.current = scroll;
    at.value = i;
    wrong.value = false;
  };
  // 链接里写了哪一步就看哪一步，不然从还没做到的第一步接着看
  useEffect(() => {
    const read = () => {
      const i = rungs.findIndex((r) => `#${stepId(r.drill, r.run)}` === location.hash);
      if (i >= 0) show(i, true);
      return i >= 0;
    };
    if (!read()) at.value = Math.max(0, rungs.findIndex((_, i) => !did(i)));
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  useLayoutEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    const li = document.getElementById(stepId(now.drill, now.run));
    li?.scrollIntoView();
    li?.querySelector('button')?.focus({ preventScroll: true });
  });

  const done = (i: number) => {
    if (!did(i)) saveProgress(markRun(progress.peek(), rungs[i].drill, rungs[i].run, today()));
    if (i + 1 < rungs.length) show(i + 1, true);
    else document.getElementById('exam')?.scrollIntoView();
  };
  /** 退一步：同一个练习里往前一步，已经是第一步就退回更简单的练习 */
  const back = (i: number) => {
    const { drill, run } = rungs[i];
    if (run > 0)
      return (
        <button type="button" class="step-back" onClick={() => show(i - 1, true)}>
          还是不行，退回第 {run} 步
        </button>
      );
    const d = drill.back ? drillById(drill.back) : undefined;
    if (!d) return null;
    const to = find(d.id, 0);
    const say = `还是不行，退回“${d.title}”`;
    return to < 0 ? (
      <a class="step-back" href={link.drill(d.id)}>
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
      <div class="learn">
        <header class="drill-head">
          <a class="crumb" href={`${link.home()}#${s.id}`}>
            <Back size={18} />
            全部级别
          </a>
          <div class="stage-title">
            <RunSign run={s.run} no={s.no} size={52} />
            <h1>{s.name}</h1>
            {passed && <StatusTag s="passed" />}
          </div>
          <p>{s.goal}</p>
          <p class="stage-meta">
            <span>适合：{s.fit}</span>
            {s.terrain}。
          </p>
        </header>

        <div class="learn-stage">
          <Player drill={now.drill} look={runLook(now.drill, now.run, wrong.value)} playing={playing} slim>
            {!wrong.value && (
              <p class="now" aria-hidden="true">
                <b>{now.run + 1}</b>
                {now.drill.runs[now.run].focus}
              </p>
            )}
          </Player>
        </div>

        <div class="learn-panel ladder">
          <h2>一步一步练</h2>
          <p>
            {rungs.length} 步，{count > 0 ? `做到了 ${count} 步。` : '点哪一步，小人就演哪一步。'}
          </p>
          {drills.map((d) => {
            const mine = now.drill === d;
            const i0 = find(d.id, 0);
            return (
              <section class="rung" key={d.id} aria-labelledby={`rung-${d.id}`}>
                <header>
                  <h3 id={`rung-${d.id}`}>
                    <a href={link.drill(d.id)}>
                      {d.title}
                      <Forward size={20} />
                    </a>
                  </h3>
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
                  onward={at.value + 1 < rungs.length ? '看下一步' : '对一遍过关标准'}
                  onDone={(i) => done(i0 + i)}
                  back={(i) => back(i0 + i)}
                />
                {mine && (
                  <a class="btn-snow" href={link.go(d.id)}>
                    上雪练
                  </a>
                )}
              </section>
            );
          })}
        </div>
      </div>

      <div class="drill-body stage-body">
        <section class="exam" aria-labelledby="exam">
          <h2 id="exam">怎样算过关</h2>
          <p>{s.exam.how}</p>
          <ul class="ticks">
            {s.exam.items.map((x, i) => (
              <li key={x}>
                <label>
                  <input type="checkbox" checked={!!p.exams?.[s.id]?.[i]} onChange={() => saveProgress(tickExam(progress.peek(), s.id, i))} />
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
                  {s.name}过关了
                </strong>
                {next ? `下一级是${next.name}：${next.goal}` : '整条路线走完了。回头挑一级最弱的，再走一遍。'}
              </p>
            ) : (
              <p class="exam-wait">做到一条勾一条，全勾上再去下一级。</p>
            )}
          </div>
          {passed && next && (
            <a class="btn" href={link.stage(next.id)}>
              去第 {next.no} 级
            </a>
          )}
        </section>

        <section class="stuck" aria-labelledby="stuck">
          <h2 id="stuck">做不到？先找问题</h2>
          <ul>
            {s.stuck.map((k) => (
              <li key={k.see}>
                <h3>{k.see}</h3>
                <p>{k.why}</p>
                <button type="button" class="step-back" onClick={() => show(find(k.go, k.run), true)}>
                  退回“{drillById(k.go)!.title}”第 {k.run + 1} 步
                </button>
              </li>
            ))}
          </ul>
          <p class="stuck-more">
            都不像？<a href={link.faults()}>按毛病查</a>
          </p>
        </section>
      </div>

      <nav class="around" aria-label="前后级别">
        {prev ? (
          <a href={link.stage(prev.id)} class="around-prev">
            <Back />
            <span>
              上一级<strong>{prev.name}</strong>
            </span>
          </a>
        ) : (
          <span />
        )}
        {next && (
          <a href={link.stage(next.id)} class="around-next">
            <span>
              下一级<strong>{next.name}</strong>
            </span>
            <Forward />
          </a>
        )}
      </nav>
    </article>
  );
}
