import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { ALL, aimName, drillById, drillMotion, drillsOf, easierThan, nextOf, prevOf, stageOf, videosOf } from '../content';
import type { Drill } from '../content';
import { faultsFor } from '../content/faults';
import { stepBack } from '../content/easier';
import { sourceById } from '../content/sources';
import { EN, t } from '../lang';
import { BASE, backAt, link } from '../router';
import { Dial, KNOBS, NO_DIAL, judge, knobsFor, stillAt, toTuning } from '../session/coach';
import { unfinished } from '../session/session';
import { stock } from '../session/voice';
import { WHO, markRun, openRun, progress, saveProgress, statusOf, today } from '../store/progress';
import { Back, Check, Forward, Warn } from '../ui/icons';
import { RunLabel, StatusTag, TraceMark } from '../ui/marks';
import { Look, Player, runLook } from '../ui/Player';
import { Fix, Runs, stepId } from '../ui/Runs';
import { Slider } from '../ui/Slider';
import { Tabs } from '../ui/Tabs';
import { useStored } from '../ui/useStored';

type Tab = 'how' | 'cues' | 'wrong' | 'tune';
const TABS: [Tab, string][] = [
  ['how', t('怎么做', 'How to')],
  ['cues', t('要领', 'Cues')],
  ['wrong', t('做不到？', 'Stuck?')],
  ['tune', t('自己摆', 'Pose it')],
];

/** 单选的行：点一行，小人就演这一行 */
function Rows({ items, at, name, onPick }: { items: { title: string; text: string; why?: string; fix?: string }[]; at: number; name: string; onPick: (i: number) => void }) {
  return (
    <ul class="rows" aria-label={name}>
      {items.map((it, i) => (
        <li key={it.title} class={at === i ? 'on' : ''}>
          <button type="button" aria-pressed={at === i} onClick={() => onPick(i)}>
            <strong>{it.title}</strong>
            <span>{it.text}</span>
          </button>
          {it.fix && at === i && (
            <dl class="remedy">
              <dt>{t('问题在哪', 'What’s wrong')}</dt>
              <dd>{it.why}</dd>
              <dt>{t('马上改', 'Fix it now')}</dt>
              <dd>
                <Fix text={it.fix} />
              </dd>
            </dl>
          )}
        </li>
      ))}
    </ul>
  );
}

function Learn({ d }: { d: Drill }) {
  const s = stageOf(d);
  const log = progress.value.drills[d.id];
  const from = openRun(progress.value, d);
  const easier = easierThan(d);
  const back = d.back ? drillById(d.back) : undefined;
  /** 英文版先放英文的 */
  const videos = EN ? [...videosOf(d)].sort((a, b) => Number(!!a.lang) - Number(!!b.lang)) : videosOf(d);
  const tab = useSignal<Tab>('how');
  /** 正在看第几步；null = 看完整动作 */
  const run = useSignal<number | null>(null);
  const runWrong = useSignal(false);
  const cue = useSignal(0);
  const err = useSignal(0);
  const showWrong = useSignal(true);
  const dial = useSignal<Dial>(NO_DIAL);
  const knob = useSignal<keyof Dial | null>(null);
  const playing = useSignal(false);
  /** 今天滑到一半：点“上雪练”会接着滑，停在哪一步由那边说 */
  const going = useSignal(false);
  useStored(() => (going.value = unfinished(today())?.drill === d.id), d);
  const knobs = useMemo(() => knobsFor(drillMotion(d), d.downhill), [d]);
  const still = useMemo(() => stillAt(drillMotion(d), d.motion.kind === 'turns' ? 0.26 : 0.55), [d]);
  const tuning = useMemo(() => toTuning(dial.value), [dial.value]);

  const verdict = judge(dial.value, knobs, knob.value);
  const c = d.cues[cue.value];
  const m = d.mistakes[err.value];
  const k = KNOBS.find((x) => x.id === knob.value);
  const always = d.overlays ?? [];
  const look: Look =
    tab.value === 'cues'
      ? { view: c.view, part: c.part, overlays: [...always, ...(c.overlays ?? [])], pin: c.say }
      : tab.value === 'wrong'
        ? { view: m.view, part: m.part, overlays: always, wrong: showWrong.value ? err.value : null, pin: showWrong.value ? m.name : t('这样才对', 'Like this'), tone: showWrong.value ? 'wrong' : 'right' }
        : tab.value === 'tune'
          ? { view: k?.view ?? 'quarter', part: null, overlays: ['com'], tuning, caption: verdict.say }
          : run.value !== null
            ? runLook(d, run.value, runWrong.value)
            : { view: d.view, overlays: always };

  const go = (t: Tab) => {
    if (t === tab.value) return;
    if (t === 'tune') playing.value = false;
    else if (tab.value === 'tune' && !matchMedia('(prefers-reduced-motion: reduce)').matches) playing.value = true;
    if (t === 'wrong') showWrong.value = true;
    run.value = null;
    dial.value = NO_DIAL;
    knob.value = null;
    tab.value = t;
  };
  const show = (i: number | null) => {
    run.value = i;
    runWrong.value = false;
  };
  /** 等这一步展开了，再滚过去。一屏放不下的，也从标题看起 */
  const reveal = (i: number, block?: ScrollLogicalPosition) =>
    requestAnimationFrame(() => {
      const el = document.getElementById(stepId(d, i));
      if (el) el.scrollIntoView({ block: block ?? (el.offsetHeight + parseFloat(getComputedStyle(el).scrollMarginTop) > innerHeight ? 'start' : 'nearest') });
    });

  /** 点了哪个标签、哪一步，就记在地址里：刷新、从别的页面退回来都还在这儿。只换地址，不多出一次返回 */
  const note = (hash: string) => history.replaceState(null, '', location.pathname + (hash && `#${hash}`));
  const turnTo = (t: Tab) => {
    go(t);
    note(t === 'how' ? '' : t);
  };
  const pick = (i: number | null) => {
    show(i);
    note(i === null ? '' : stepId(d, i));
  };
  // 预先生成的页面都是“怎么做”，接上以后再换。写着第几步的（退回来只练那一步），就翻到那一步
  useEffect(() => {
    const read = (scroll = true) => {
      const at = location.hash.slice(1);
      const i = d.runs.findIndex((_, n) => stepId(d, n) === at);
      go(TABS.find(([t]) => t === at)?.[0] ?? 'how');
      if (i < 0) return;
      show(i);
      if (scroll) reveal(i, 'start');
    };
    const y = backAt;
    read(y === null);
    if (y !== null) requestAnimationFrame(() => window.scrollTo(0, y));
    const moved = () => read();
    window.addEventListener('hashchange', moved);
    return () => window.removeEventListener('hashchange', moved);
  }, []);

  // 开了语音的，在这里看动作时就把声音下好，到了山上不一定有信号。等几秒再下，先让给 3D 画面
  const { voice, who = WHO } = progress.value;
  useEffect(() => {
    if (!voice) return;
    const t = setTimeout(() => void stock(who, [d.id]), 4000);
    return () => clearTimeout(t);
  }, [d, voice, who]);

  const onward = (i: number) => {
    if (i + 1 < d.runs.length) {
      pick(i + 1);
      reveal(i + 1);
    } else document.getElementById('pass-h')?.scrollIntoView();
  };

  return (
    <div class={`learn ${tab.value === 'tune' ? 'learn-tune' : ''}`}>
      <header class="drill-head">
        <a class="crumb" href={d.extra ? link.more(s.id, d) : link.stage(s.id)}>
          <Back size={18} />
          {s.name}
          {d.extra ? t('，更多动作', ', more drills') : t(`，第 ${drillsOf(s.id).indexOf(d) + 1} 个练习`, `, drill ${drillsOf(s.id).indexOf(d) + 1}`)}
        </a>
        <div class="drill-title">
          <h1>{d.title}</h1>
          <a class="btn-snow" href={link.go(d.id)}>
            {t('上雪练', 'Ski it')}
          </a>
        </div>
        <p>
          {d.goal} <StatusTag s={statusOf(progress.value, d.id)} />
        </p>
      </header>

      <div class="learn-stage">
        <Player
          drill={d}
          look={look}
          playing={playing}
          freeze={tab.value === 'tune' ? still : null}
          slim={tab.value === 'tune'}
          onWrong={tab.value === 'wrong' ? (on) => (showWrong.value = on) : undefined}
        >
          {tab.value === 'how' && run.value !== null && !runWrong.value && (
            <p class="now" aria-hidden="true">
              <b>{run.value + 1}</b>
              <span>{d.runs[run.value].focus}</span>
            </p>
          )}
        </Player>
      </div>

      <div class="learn-panel">
        <Tabs label={t('看动作', 'Watch the drill')} tabs={TABS} at={tab.value} onPick={turnTo} />
        <div class="panel" role="tabpanel" id="panel" aria-labelledby={`tab-${tab.value}`}>
          {tab.value === 'how' && (
            <>
              <ol class="steps">
                {d.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
              {videos.length > 0 && (
                <p class="watch">
                  <span>{t('YouTube 真人示范', 'Real skiers on YouTube')}</span>
                  {videos.map((v) => (
                    <a key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener">
                      {v.by}
                      {t(`（${v.lang ?? '英文'}）`, v.lang && ` (${v.lang})`)}
                    </a>
                  ))}
                </p>
              )}
              <h2 class="runs-h">{t(`分 ${d.runs.length} 步练会它`, `Learn it in ${d.runs.length} steps`)}</h2>
              <p class="where">
                <RunLabel run={d.terrain.run} note={d.terrain.note} />
              </p>
              {d.caution && (
                <p class="caution">
                  <Warn size={22} />
                  <span>
                    <Fix text={d.caution} />
                  </span>
                </p>
              )}
              <Runs
                d={d}
                at={run.value}
                wrong={runWrong.value}
                log={log}
                onPick={(i) => pick(run.value === i ? null : i)}
                onWrong={(on) => (runWrong.value = on)}
                onward={run.value !== null && run.value + 1 < d.runs.length ? t('看下一步', 'Next step') : t('对一遍过关标准', 'Go to the checklist')}
                onNext={onward}
                onMark={(i, on) => saveProgress(markRun(progress.peek(), d, i, on, today()))}
                back={(i) => {
                  if (!i)
                    return (
                      easier && (
                        <a class="step-back" href={link.easier(easier)}>
                          {t(`还是不行，退回${easier.name}`, `Still stuck? Go back to ${easier.name}`)}
                        </a>
                      )
                    );
                  const no = stepBack(d.id, i + 1);
                  if (!no) return null;
                  return (
                    <button
                      type="button"
                      class="step-back"
                      onClick={() => {
                        pick(no - 1);
                        reveal(no - 1);
                      }}
                    >
                      {t(`还是不行，退回第 ${no} 步`, `Still stuck? Go back to step ${no}`)}
                    </button>
                  );
                }}
              />
              <a class="btn-snow btn-snow-big" href={link.go(d.id)}>
                {going.value ? t('接着刚才的地方滑', 'Keep going') : from > 0 ? t(`上雪，接着练第 ${from + 1} 步`, `Ski it from step ${from + 1}`) : log && from < 0 ? t('上雪，再练一遍', 'Ski it again') : t('上雪，从第 1 步开始', 'Ski it from step 1')}
              </a>
            </>
          )}
          {tab.value === 'cues' && <Rows name={t('要领', 'Cues')} at={cue.value} onPick={(i) => (cue.value = i)} items={d.cues.map((x) => ({ title: x.say, text: x.feel }))} />}
          {tab.value === 'wrong' && (
            <>
              <Rows
                name={t('常见错误', 'Common mistakes')}
                at={err.value}
                onPick={(i) => {
                  err.value = i;
                  showWrong.value = true; // 上一个可能停在“对的”
                }}
                items={d.mistakes.map((x) => ({ title: x.name, text: x.looks, why: x.why, fix: x.fix }))}
              />
              {back && (
                <p class="easier">
                  {t('改了还是不行，先退回去练', 'Tried the fix and still stuck? Go back and work on ')}
                  <a href={link.drill(back.id)}>{back.title}</a>
                  {t('。', ' first.')}
                </p>
              )}
            </>
          )}
          {tab.value === 'tune' && (
            <div class="tune">
              <p class={`verdict ${verdict.ok ? '' : 'bad'}`} aria-live="polite">
                <strong>{verdict.say}</strong>{' '}
                <span>{verdict.why}</span>
              </p>
              {knobs.map((x) => (
                <label key={x.id} class={verdict.knob === x.id ? 'knob bad' : 'knob'}>
                  <span class="knob-name">{x.name}</span>
                  <span class="knob-low">{x.low}</span>
                  <Slider
                    min={-100}
                    max={100}
                    step={10}
                            value={dial.value[x.id] * 100}
                    onTo={(v) => {
                      knob.value = x.id;
                      dial.value = { ...dial.value, [x.id]: v / 100 };
                    }}
                  />
                  <span class="knob-high">{x.high}</span>
                </label>
              ))}
              <button
                type="button"
                class="btn-line"
                onClick={() => {
                  dial.value = NO_DIAL;
                  knob.value = null;
                }}
              >
                {t('回到示范', 'Back to the demo')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DrillPage({ d }: { d: Drill }) {
  const next = nextOf(d);
  const prev = prevOf(d);
  const related = faultsFor(d.id);
  const passed = statusOf(progress.value, d.id) === 'passed';

  return (
    <article class="drill">
      <Learn d={d} />

      <div class="drill-body">
        <section class="pass" aria-labelledby="pass-h">
          <h2 id="pass-h">{t('做到这些，就过关', 'Do these and you pass')}</h2>
          <ul>
            {d.pass.map((x) => (
              <li key={x}>
                {passed ? <Check size={22} /> : <i class="todo" aria-hidden="true" />}
                {x}
              </li>
            ))}
          </ul>
        </section>

        <section class="track" aria-labelledby="track-h">
          <TraceMark drill={d} size={150} />
          <div>
            <h2 id="track-h">{t('回头看雪痕', 'Look back at your tracks')}</h2>
            <p>{d.trace}</p>
          </div>
        </section>

        <section class="why" aria-labelledby="why-h">
          <h2 id="why-h">{t('为什么练它', 'Why this drill')}</h2>
          <p>{d.why}</p>
          {related.length > 0 && (
            <>
              <p>{t('有下面这些毛病，也适合练它：', 'It also helps with these problems:')}</p>
              <ul class="links">
                {related.map((f) => (
                  <li key={f.id}>
                    <a href={link.fault(f.id)}>{f.symptom}</a>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p>
            <a href={link.moves(d.aim)}>
              {t(`练“${aimName(d)}”的一共有 ${ALL.filter((x) => x.aim === d.aim).length} 个动作`, `All ${ALL.filter((x) => x.aim === d.aim).length} drills for “${aimName(d)}”`)}
            </a>
          </p>
          <p class="cite">
            {d.sources[0] === 'common'
              ? t('出处：教练常用练习，公开资料里没有单独条目。', 'Source: a common coaching drill. The public handbooks have no entry for it. ')
              : t(`出处：${d.sources.map((x) => sourceById(x).short).join('、')}。`, `${d.sources.length > 1 ? 'Sources' : 'Source'}: ${d.sources.map((x) => sourceById(x).short).join(', ')}. `)}
            <a href={`${BASE}about/#sources`}>{t('看资料', 'See the sources')}</a>
          </p>
        </section>
      </div>

      <nav class="around" aria-label={t('前后练习', 'Previous and next drill')}>
        {prev ? (
          <a href={link.drill(prev.id)} class="around-prev">
            <Back />
            <span>
              {t('上一个', 'Previous ')}
              <strong>{prev.title}</strong>
            </span>
          </a>
        ) : (
          <span />
        )}
        {next && (
          <a href={link.drill(next.id)} class="around-next">
            <span>
              {t('下一个', 'Next ')}
              <strong>{next.title}</strong>
            </span>
            <Forward />
          </a>
        )}
      </nav>
    </article>
  );
}
