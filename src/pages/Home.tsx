import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { DRILLS, STAGES, drillsOf, rungsOf, stageById } from '../content';
import type { Stage as Level, StageId } from '../content';
import { FAULTS } from '../content/faults';
import { TURN, turns } from '../engine/motion';
import type { Stage } from '../engine/stage';
import { BASE, link } from '../router';
import { inIosBrowser } from '../session/device';
import { countPassed, nextDrill, openRun, passedStage, progress, saveProgress, statusOf } from '../store/progress';
import { Close, Forward, Pause, Play } from '../ui/icons';
import { RunLabel, RunSign, StatusTag, TraceMark } from '../ui/marks';
import { traceGlyph } from '../ui/trace';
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

function Hero() {
  const p = progress.value;
  const id = p.stage ?? DEFAULT;
  const level = stageById(id)!;
  const at = STAGES.indexOf(level);
  const next = nextDrill(p, id);
  const [passed, all] = countPassed(p, id);
  const status = statusOf(p, next.id);
  const left = status === 'doing' ? openRun(p, next) : -1;
  const playing = useSignal(false);
  const stage = useRef<Stage | null>(null);

  const pick = (i: number) => {
    if (STAGES[i].id !== id) saveProgress({ ...progress.peek(), stage: STAGES[i].id });
  };
  const show = (s: Stage, l: Level) => s.setLive({ ...TURN, ...l.demo }, { run: l.run, slope: l.demo.slope ?? TURN.slope });

  useEffect(() => {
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
            show(s, stageById(progress.peek().stage ?? DEFAULT)!);
          }}
        />
        <button type="button" class="hero-play" onClick={() => (playing.value = !playing.value)} aria-label={playing.value ? '停住小人' : '播放小人'}>
          {playing.value ? <Pause size={20} /> : <Play size={20} />}
        </button>
      </div>

      <div class="levels" style={{ '--n': STAGES.length }}>
        <LevelTrace cls="levels-s" seg={60} h={56} detail={9.5} hair={0.9} now={at} />
        <LevelTrace cls="levels-l" seg={200} h={132} detail={18} hair={1.5} now={at} />
        <input
          type="range"
          min="1"
          max={STAGES.length}
          step="1"
          value={at + 1}
          aria-label="选择级别"
          aria-valuetext={`${level.name}，${level.tier}`}
          onInput={(e) => pick(Number(e.currentTarget.value) - 1)}
        />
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
          <p class="next-how">
            {status === 'passed' ? '全部过关了，挑一个久没练的复习' : status === 'doing' ? '接着练' : passed ? '下一个练习' : '先练这个'}
            {status !== 'passed' && passed > 0 && `，这一级已过 ${passed}/${all}`}
          </p>
          <a class="next-drill" href={link.drill(next.id)}>
            <TraceMark drill={next} size={64} />
            <span>
              <strong>{next.title}</strong>
              <span>{left >= 0 && next.runs[left] ? `上次停在第 ${left + 1} 步：${next.runs[left].focus}` : next.goal}</span>
            </span>
          </a>
          <div class="next-act">
            <a class="btn" href={link.stage(id)}>
              这一级怎么练
            </a>
            <a class="btn-snow" href={link.go(next.id)}>
              上雪练
            </a>
          </div>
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
          {STAGES.length} 级，{DRILLS.length} 个练习，从上往下越来越难。左边画的是每个练习在雪上留下的痕迹，滑完回头对照一下。
        </p>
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
                {drillsOf(s.id).map((d) => {
                  const st = statusOf(p, d.id);
                  const show = () => (peek.value = d.id);
                  return (
                    <li key={d.id} class={`row is-${st}`} onMouseEnter={show} onFocusCapture={show}>
                      <a href={link.drill(d.id)}>
                        <TraceMark drill={d} />
                        <span class="row-text">
                          <strong>{d.title}</strong>
                          <span>{d.goal}</span>
                        </span>
                        <StatusTag s={st} />
                        <Forward class="row-go" size={20} />
                      </a>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
        <div class="peek" aria-hidden="true">
          <img src={`${BASE}posters/${peek.value ?? nextDrill(p, p.stage ?? DEFAULT).id}.webp`} alt="" width="1200" height="750" loading="lazy" decoding="async" />
        </div>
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
