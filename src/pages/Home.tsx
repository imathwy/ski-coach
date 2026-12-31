import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { ALL, DRILLS, STAGES, drillById, drillsOf, extrasOf, rungsOf, stageById } from '../content';
import type { Drill, Stage as Level, StageId } from '../content';
import { FAULTS } from '../content/faults';
import { TURN, turns } from '../engine/motion';
import type { Stage } from '../engine/stage';
import { t } from '../lang';
import { SLOGAN } from '../meta';
import { ROOT, link } from '../router';
import { inApp, inIosBrowser } from '../session/device';
import { unfinished } from '../session/session';
import { countPassed, lastOpen, nextDrill, openRun, passedStage, progress, saveProgress, statusOf, today } from '../store/progress';
import { DrillRow, Peek } from '../ui/DrillRow';
import { Close, Pause, Play } from '../ui/icons';
import { RunLabel, RunSign, StatusTag, TraceMark } from '../ui/marks';
import { traceGlyph } from '../ui/trace';
import { Slider } from '../ui/Slider';
import { useStored } from '../ui/useStored';
import { Viewer } from '../ui/Viewer';
import { Zh } from '../ui/Zh';

const DEFAULT: StageId = 'parallel';

/** 每一级连成一条雪痕：从两道粗刷痕，收到两条细线 */
function LevelTrace({ seg, h, detail, hair, now, cls }: { seg: number; h: number; detail: number; hair: number; now: number; cls: string }) {
  return (
    <svg class={cls} viewBox={`0 0 ${seg * STAGES.length} ${h}`} preserveAspectRatio="none" aria-hidden="true">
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

/** 英文的名字长，手机上换成短的写法 */
const Short = ({ brief, children }: { brief: string | number; children: string }) => (
  <>
    <span class="brief">{brief}</span>
    <span class="whole">{children}</span>
  </>
);

/** 停在第几步；-1 是每一步都做到了 */
const stopped = (d: Drill, run: number) =>
  run >= 0
    ? t(`停在第 ${run + 1} 步：${d.runs[run].focus}`, `Stopped at step ${run + 1}: ${d.runs[run].focus}`)
    : t('每一步都做到了，只差对一遍过关标准', 'Every step done, only the pass checklist to go');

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
    const end = () => (s.screen === 'pass' ? t('只差对一遍过关标准', 'Only the pass checklist to go') : t('停在最后一趟：整个动作连起来滑', 'Stopped at the last run: the whole drill, start to finish'));
    return { drill, at: run < drill.runs.length ? stopped(drill, Math.max(0, run)) : end(), today: true };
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
  /** 第一次来，还没选过级别：默认的这一级是给会滑的人的 */
  const fresh = !p.stage && at > 0 && !Object.keys(p.drills).length;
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

  // 没练完的那个
  useStored(() => (rest.value = findRest()));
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
        <h1 id="ask">{t('你在练哪种弯？', 'Pick your level')}</h1>
        <p class="slogan">
          {SLOGAN.match(t(/.+?[，。]/g, /.+?\./g))!.map((half) => (
            <span>{half}</span>
          ))}
        </p>
        <p>{t('选一级，看小人一步一步演，再上雪照着练。', 'Choose a level, watch each step, then ski it.')}</p>
      </div>

      <div class="hero-view">
        <Viewer
          label={t(`3D 小人正在滑${level.name}`, `3D skier, level ${level.no}: ${level.name}`)}
          poster={`${ROOT}posters/stage-${id}.webp`}
          playing={playing.value}
          onStage={(s) => {
            stage.current = s;
            s.setShift(matchMedia('(min-width: 60rem)').matches ? 0.19 : 0, 0.02);
            show(s, stageById(shown.current)!);
          }}
        />
        <button type="button" class="hero-play" onClick={() => (playing.value = !playing.value)} aria-label={playing.value ? t('停住小人', 'Pause the 3D skier') : t('播放小人', 'Play the 3D skier')}>
          {playing.value ? <Pause size={20} /> : <Play size={20} />}
        </button>
      </div>

      <div class="levels" style={{ '--n': STAGES.length }}>
        <LevelTrace cls="levels-s" seg={60} h={56} detail={9.5} hair={0.9} now={at} />
        <LevelTrace cls="levels-l" seg={200} h={132} detail={18} hair={1.5} now={at} />
        <Slider min={1} max={STAGES.length} step={1} value={at + 1} aria-label={t('选择级别', 'Choose a level')} aria-valuetext={t(`${level.name}，${level.tier}`, `${level.name}, ${level.tier}`)} onTo={(v) => pick(v - 1)} />
        <div class="levels-names" aria-hidden="true">
          {STAGES.map((s, i) => (
            <button type="button" tabIndex={-1} class={i === at ? 'on' : ''} onClick={() => pick(i)}>
              {t(s.short, <Short brief={s.no}>{s.short}</Short>)}
            </button>
          ))}
        </div>
      </div>

      <div class="hero-info" aria-live="polite">
        <h2>{t(level.name, <Short brief={level.name.length > 16 ? level.short : level.name}>{level.name}</Short>)}</h2>
        <p class="hero-meta">
          <RunLabel run={level.run} note={level.badge} />
          {t(
            <span>
              {level.tier}
              <span class="whole">，{level.official}</span>
            </span>,
            <span class="tier">{level.tier}</span>,
          )}
        </p>
        <dl>
          <dt>{t('适合', 'Start here if')}</dt>
          <dd>{level.fit}</dd>
          <dt class="goal">{t('练成', 'Goal')}</dt>
          <dd class="goal">{level.goal}</dd>
        </dl>
        <div class="next">
          {exam ? (
            <>
              <p class="next-how">{t(`这一级的 ${all} 个练习都过了`, `You’ve passed all ${all} drills in this level`)}</p>
              <a class="next-drill" href={examUrl}>
                <RunSign run={level.run} no={level.no} size={44} />
                <span>
                  <strong>{t('对一遍过关标准', 'Go through the checklist')}</strong>
                  <span>
                    {t(
                      `${level.exam.items.length} 条都做得到，${STAGES[at + 1] ? '就去下一级' : `${STAGES.length} 级就都过了`}`,
                      `Once you can do all ${level.exam.items.length}, ${STAGES[at + 1] ? 'move up a level' : `you’ve passed all ${STAGES.length} levels`}`,
                    )}
                  </span>
                </span>
              </a>
              <div class="next-act">
                <a class="btn" href={examUrl}>
                  {t('对过关标准', 'Open checklist')}
                </a>
                <a class="btn-line" href={link.stage(id)}>
                  {t('这一级怎么练', 'See this level')}
                </a>
              </div>
            </>
          ) : (
            <>
              <p class="next-how">
                {on
                  ? on.today
                    ? t('今天没滑完，接着滑', 'Pick up where you left off today')
                    : t('上次练到一半，接着练', 'Pick up where you left off last time')
                  : status === 'passed'
                    ? t('全部过关了，挑一个久没练的复习', 'All passed. Brush up on an old one')
                    : above
                      ? t(`这一级过关了，往上练“${above.name}”`, `Level passed. Up next: ${above.short}`)
                      : status === 'doing'
                        ? t('接着练', 'Keep working on this')
                        : passed
                          ? t('下一个练习', 'Next drill')
                          : t('先练这个', 'Start with this one')}
                {!on && !above && status !== 'passed' && passed > 0 && t(`，这一级已过 ${passed}/${all}`, `, ${passed} of ${all} passed`)}
                {fresh && (
                  <button type="button" onClick={() => pick(0)}>
                    {t('第一次上雪？从犁式开始', 'New to skiing? Level 1')}
                  </button>
                )}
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
                  {t(<>{above ? above.short : '这一级'}怎么练</>, above ? `See level ${above.no}` : 'See this level')}
                </a>
                <a class="btn-snow" href={link.go(next.id)}>
                  {on?.today ? t('接着滑', 'Keep going') : t('上雪练', 'Ski it')}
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

/** 第一次来：在别的 App 里点开的，换到手机浏览器；iPhone 上，放到主屏幕，进度才不会被 Safari 清掉 */
function InstallTip() {
  const on = useSignal<'' | 'app' | 'icon'>('');
  useEffect(() => {
    try {
      if (!localStorage.getItem(TIP)) on.value = inApp() ? 'app' : inIosBrowser() ? 'icon' : '';
    } catch {
      /* 读不了本地存储，就不提示 */
    }
  }, []);
  if (!on.value) return null;
  return (
    <p class="tip">
      {on.value === 'app' ? (
        <span>
          {t(
            '现在是在 App 里打开的，没信号多半打不开，进度也只留在这个 App 里。点右上角的菜单，选“在浏览器打开”。',
            'You opened this inside an app. It may not open without a signal, and your progress stays in this app. Open the menu and choose “Open in browser.”',
          )}
        </span>
      ) : (
        <span>
          {t('添加到主屏幕，没信号也能开，进度也不会被 Safari 清掉。', 'Add this site to your home screen. It opens with no signal, and Safari won’t wipe your progress. ')}
          <a href={`${link.about()}#install`}>{t('怎么加', 'How to add it')}</a>
        </span>
      )}
      <button
        type="button"
        aria-label={t('不再提示', 'Don’t show this again')}
        onClick={() => {
          on.value = '';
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
          <Zh>{t('从八字，一路滑到两条细线', 'From first wedge to two thin lines')}</Zh>
        </h2>
        <p>
          {t(
            `${STAGES.length} 级，主线 ${DRILLS.length} 个练习，从上往下越来越难。左边画的是每个练习在雪上留下的痕迹，滑完回头对照一下。`,
            `${STAGES.length} levels, ${DRILLS.length} drills on the main path, easiest at the top. The sketch on the left shows the tracks each drill leaves in the snow. After your run, look back and compare.`,
          )}
        </p>
        <a class="more" href={link.moves()}>
          {t(`按想练的东西挑：全部 ${ALL.length} 个动作`, `Browse all ${ALL.length} drills by skill`)}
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
                    {t(`${s.official}，`, '')}
                    {s.terrain}
                  </p>
                  <a class="level-go" href={link.stage(s.id)}>
                    {t(`分 ${rungsOf(s.id).length} 步练，看怎样算过关`, `${rungsOf(s.id).length} steps, and what it takes to pass`)}
                  </a>
                </div>
              </header>
              <ol>
                {drillsOf(s.id).map((d) => (
                  <DrillRow key={d.id} d={d} onPeek={() => (peek.value = d.id)} />
                ))}
              </ol>
              <a class="level-more" href={link.more(s.id)}>
                <strong>{t(`另有 ${extrasOf(s.id).length} 个动作，挑着练`, `${extrasOf(s.id).length} more drills to pick from`)}</strong>
                <span>{extrasOf(s.id).map((d) => d.title).join(t('、', ', '))}</span>
              </a>
            </section>
          ))}
        </div>
        <Peek id={peek.value ?? nextDrill(p, p.stage ?? DEFAULT).id} />
      </div>
    </section>
  );
}

const COMMON = ['cannot-stop', 'burning-thighs', 'tails-wash', 'steep-stuck', 'no-lines'];

export function Home() {
  return (
    <>
      <Hero />
      <Route />
      <section class="symptoms" aria-labelledby="sym-h">
        <h2 id="sym-h">{t('哪里滑着不对劲？', 'What feels wrong?')}</h2>
        <ul>
          {COMMON.map((id) => FAULTS.find((f) => f.id === id)!).map((f) => (
            <li key={f.id}>
              <a href={link.fault(f.id)}>{f.symptom}</a>
            </li>
          ))}
        </ul>
        <a class="more" href={link.faults()}>
          {t(`全部 ${FAULTS.length} 种毛病`, `All ${FAULTS.length} problems`)}
        </a>
      </section>
    </>
  );
}
