import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { ALL, DRILLS, STAGES, drillById, drillsOf, extrasOf, rungsOf, stageById } from '../content';
import type { Drill, Stage as Level, StageId } from '../content';
import { FAULTS } from '../content/faults';
import { TURN, turns } from '../engine/motion';
import type { Stage } from '../engine/stage';
import { BASE, link } from '../router';
import { inIosBrowser } from '../session/device';
import { unfinished } from '../session/session';
import { countPassed, lastOpen, nextDrill, openRun, passedStage, progress, saveProgress, statusOf, today } from '../store/progress';
import { DrillRow, Peek } from '../ui/DrillRow';
import { Close, Pause, Play } from '../ui/icons';
import { RunLabel, RunSign, StatusTag, TraceMark } from '../ui/marks';
import { traceGlyph } from '../ui/trace';
import { Slider } from '../ui/Slider';
import { Viewer } from '../ui/Viewer';
import { Zh } from '../ui/Zh';

const DEFAULT: StageId = 'parallel';

/** 每一级连成一条雪痕：从两道粗刷痕，收到两条细线 */
function LevelTrace({ seg, h, detail, hair, now, cls }: { seg: number; h: number; detail: number; hair: number; now: number; cls: string }) {
  return (
    <svg class={cls} viewBox={`0 0 ${seg * STAGES.length} ${h}`} aria-hidden="true">
      {STAGES.map((s, i) => (
        <g class={i === now ? 'on' : i < now ? 'past' : ''} transform={`translate(${i * seg} 0)`}>
          {traceGlyph(turns(s.demo), { w: seg, h, dir: 'right', detail, hair }).paths.map((d) => (
            <path d={d} />
          ))}
        </g>
      ))}
    </svg>
  );
}

/** 停在第几步；-1 是每一步都做到了 */
const stopped = (d: Drill, run: number) => (run >= 0 ? `停在第 ${run + 1} 步：${d.runs[run].focus}` : '每一步都做到了，只差对一遍过关标准');

/** 没练完的那个：今天滑到一半的，不然就是上次最后练、还没过关的 */
interface Rest {
  drill: Drill;
  /** 停在哪 */
  at: string;
  today: boolean;
}
function findRest(): Rest | null {
  const s = unfinished(today());
  if (s) {
    const drill = drillById(s.drill)!;
    const run = s.step - (s.warm ? 1 : 0);
    // 走到最后，不等于每一步都做到了：也可能是跳过来的
    return { drill, at: run < drill.runs.length ? stopped(drill, Math.max(0, run)) : s.screen === 'pass' ? '只差对一遍过关标准' : '停在最后一趟：不做练习，正常滑', today: true };
  }
  const drill = lastOpen(progress.peek());
  return drill && { drill, at: stopped(drill, openRun(progress.peek(), drill)), today: false };
}

function Hero() {
  const p = progress.value;
  const chosen = p.stage ?? DEFAULT;
  const rest = useSignal<Rest | null>(null);
  const picked = useSignal(false);
  /** 没练完的先接着练。今天滑到一半的，整页都跟到它那一级；自己换了级别，或者是前几天留下的，就听选的那一级 */
  const r = rest.value;
  const on = r && (r.drill.stage === chosen || (r.today && !picked.value)) ? r : null;
  const id = on ? on.drill.stage : chosen;
  const level = stageById(id)!;
  const at = STAGES.indexOf(level);
  const next = on?.drill ?? nextDrill(p, id);
  const [passed, all] = countPassed(p, id);
  const status = statusOf(p, next.id);
  /** 练习都过了，过关标准还没对完：下一件事是对标准，不是下一级的练习 */
  const exam = !on && passed === all && !passedStage(p, id);
  const examUrl = `${link.stage(id)}#exam`;
  const above = next.stage === id ? null : stageById(next.stage)!;
  const shown = useRef(id);
  shown.current = id;
  const playing = useSignal(false);
  const stage = useRef<Stage | null>(null);

  const pick = (i: number) => {
    if (STAGES[i].id === id) return;
    picked.value = true;
    saveProgress({ ...progress.peek(), stage: STAGES[i].id });
  };
  const show = (s: Stage, l: Level) => s.setLive({ ...TURN, ...l.demo }, { run: l.run, slope: l.demo.slope ?? TURN.slope });

  useEffect(() => {
    rest.value = findRest();
    playing.value = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wide = matchMedia('(min-width: 60rem)');
    const place = () => stage.current?.setShift(wide.matches ? 0.19 : 0, 0.02);
    wide.addEventListener('change', place);
    return () => wide.removeEventListener('change', place);
  }, []);
  useEffect(() => {
    if (stage.current) show(stage.current, stageById(id)!);
  }, [id]);

  return (
    <section class="hero" aria-labelledby="ask">
      <div class="hero-ask">
        <h1 id="ask">你在练哪种弯？</h1>
        <p>选一级，看小人一步一步演，再上雪照着练。</p>
      </div>

      <div class="hero-view">
        <Viewer
          label={`3D 小人正在滑${level.name}`}
          poster={`${BASE}posters/stage-${id}.webp`}
          playing={playing.value}
          onStage={(s) => {
            stage.current = s;
            s.setShift(matchMedia('(min-width: 60rem)').matches ? 0.19 : 0, 0.02);
            show(s, stageById(shown.current)!);
          }}
        />
        <button type="button" class="hero-play" onClick={() => (playing.value = !playing.value)} aria-label={playing.value ? '停住小人' : '播放小人'}>
          {playing.value ? <Pause size={20} /> : <Play size={20} />}
        </button>
      </div>

      <div class="levels" style={{ '--n': STAGES.length }}>
        <LevelTrace cls="levels-s" seg={60} h={56} detail={9.5} hair={0.9} now={at} />
        <LevelTrace cls="levels-l" seg={200} h={132} detail={18} hair={1.5} now={at} />
        <Slider min={1} max={STAGES.length} step={1} value={at + 1} aria-label="选择级别" aria-valuetext={`${level.name}，${level.tier}`} onTo={(v) => pick(v - 1)} />
        <div class="levels-names" aria-hidden="true">
          {STAGES.map((s, i) => (
            <button type="button" tabIndex={-1} class={i === at ? 'on' : ''} onClick={() => pick(i)}>
              {s.short}
            </button>
          ))}
        </div>
      </div>

      <div class="hero-info" aria-live="polite">
        <h2>{level.name}</h2>
        <p class="hero-meta">
          <RunLabel run={level.run} /> {level.tier}，{level.official}
        </p>
        <dl>
          <dt>适合</dt>
          <dd>{level.fit}</dd>
          <dt class="goal">练成</dt>
          <dd class="goal">{level.goal}</dd>
        </dl>
        <div class="next">
          {exam ? (
            <>
              <p class="next-how">这一级的 {all} 个练习都过了</p>
              <a class="next-drill" href={examUrl}>
                <RunSign run={level.run} no={level.no} size={44} />
                <span>
                  <strong>对一遍过关标准</strong>
                  <span>
                    {level.exam.items.length} 条都做得到，{STAGES[at + 1] ? '就去下一级' : `${STAGES.length} 级就都过了`}
                  </span>
                </span>
              </a>
              <div class="next-act">
                <a class="btn" href={examUrl}>
                  对过关标准
                </a>
                <a class="btn-line" href={link.stage(id)}>
                  这一级怎么练
                </a>
              </div>
            </>
          ) : (
            <>
              <p class="next-how">
                {on
                  ? on.today
                    ? '今天没滑完，接着滑'
                    : '上次练到一半，接着练'
                  : status === 'passed'
                    ? '全部过关了，挑一个久没练的复习'
                    : above
                      ? `这一级过关了，往上练“${above.name}”`
                      : status === 'doing'
                        ? '接着练'
                        : passed
                          ? '下一个练习'
                          : '先练这个'}
                {!on && !above && status !== 'passed' && passed > 0 && `，这一级已过 ${passed}/${all}`}
              </p>
              <a class="next-drill" href={link.drill(next.id)}>
                <TraceMark drill={next} size={64} />
                <span>
                  <strong>{next.title}</strong>
                  <span>{on ? on.at : status === 'doing' ? stopped(next, openRun(p, next)) : next.goal}</span>
                </span>
              </a>
              <div class="next-act">
                <a class="btn" href={link.stage(next.stage)}>
                  {above ? above.short : '这一级'}怎么练
                </a>
                <a class="btn-snow" href={link.go(next.id)}>
                  {on?.today ? '接着滑' : '上雪练'}
                </a>
              </div>
            </>
          )}
          <InstallTip />
        </div>
      </div>
    </section>
  );
}

const TIP = 'yitang.tip';

/** iPhone 用户第一次来：放到主屏幕，进度才不会被 Safari 清掉 */
function InstallTip() {
  const on = useSignal(false);
  useEffect(() => {
    try {
      on.value = inIosBrowser() && !localStorage.getItem(TIP);
    } catch {
      /* 读不了本地存储，就不提示 */
    }
  }, []);
  if (!on.value) return null;
  return (
    <p class="tip">
      <span>
        添加到主屏幕，没信号也能开，进度也不会被 Safari 清掉。<a href={`${link.about()}#install`}>怎么加</a>
      </span>
      <button
        type="button"
        aria-label="不再提示"
        onClick={() => {
          on.value = false;
          localStorage.setItem(TIP, '1');
        }}
      >
        <Close size={20} />
      </button>
    </p>
  );
}

function Route() {
  const p = progress.value;
  /** 宽屏：鼠标或键盘停在哪一行，右边就显示哪个动作 */
  const peek = useSignal<string | null>(null);
  return (
    <section class="route" id="route" aria-labelledby="route-h">
      <div class="route-head">
        <h2 id="route-h">
          <Zh>从八字，一路滑到两条细线</Zh>
        </h2>
        <p>
          {STAGES.length} 级，主线 {DRILLS.length} 个练习，从上往下越来越难。左边画的是每个练习在雪上留下的痕迹，滑完回头对照一下。
        </p>
        <a class="more" href={link.moves()}>
          按想练的东西挑：全部 {ALL.length} 个动作
        </a>
      </div>
      <div class="route-list">
        <div>
          {STAGES.map((s) => (
            <section class="level" id={s.id} key={s.id} aria-labelledby={`${s.id}-h`}>
              <header>
                <RunSign run={s.run} no={s.no} size={44} />
                <div>
                  <div class="level-name">
                    <h3 id={`${s.id}-h`}>{s.name}</h3>
                    {passedStage(p, s.id) && <StatusTag s="passed" />}
                  </div>
                  <p>{s.goal}</p>
                  <p class="level-meta">
                    {s.official}，{s.terrain}
                  </p>
                  <a class="level-go" href={link.stage(s.id)}>
                    分 {rungsOf(s.id).length} 步练，看怎样算过关
                  </a>
                </div>
              </header>
              <ol>
                {drillsOf(s.id).map((d) => (
                  <DrillRow key={d.id} d={d} onPeek={() => (peek.value = d.id)} />
                ))}
              </ol>
              <a class="level-more" href={link.more(s.id)}>
                <strong>另有 {extrasOf(s.id).length} 个动作，挑着练</strong>
                <span>{extrasOf(s.id).map((d) => d.title).join('、')}</span>
              </a>
            </section>
          ))}
        </div>
        <Peek id={peek.value ?? nextDrill(p, p.stage ?? DEFAULT).id} />
      </div>
    </section>
  );
}

const COMMON = ['burning-thighs', 'tails-wash', 'steep-stuck', 'no-lines'];

export function Home() {
  return (
    <>
      <Hero />
      <Route />
      <section class="symptoms" aria-labelledby="sym-h">
        <h2 id="sym-h">哪里滑着不对劲？</h2>
        <ul>
          {COMMON.map((id) => FAULTS.find((f) => f.id === id)!).map((f) => (
            <li key={f.id}>
              <a href={link.fault(f.id)}>{f.symptom}</a>
            </li>
          ))}
        </ul>
        <a class="more" href={link.faults()}>
          全部 {FAULTS.length} 种毛病
        </a>
      </section>
    </>
  );
}
