import { Signal, useSignal } from '@preact/signals';
import { useMemo, useRef } from 'preact/hooks';
import { drillMotion, drillsOf, nextOf, prevOf, stageOf } from '../content';
import type { Drill } from '../content';
import { faultsFor } from '../content/faults';
import { sourceById } from '../content/sources';
import { BASE, link } from '../router';
import { Dial, KNOBS, NO_DIAL, judge, knobsFor, toTuning } from '../session/coach';
import { openRun, progress, statusOf } from '../store/progress';
import { Back, Check, Forward, Warn } from '../ui/icons';
import { RunLabel, StatusTag, TraceMark } from '../ui/marks';
import { Look, Player } from '../ui/Player';

type Tab = 'how' | 'cues' | 'wrong' | 'tune';
const TABS: [Tab, string][] = [
  ['how', '怎么做'],
  ['cues', '要领'],
  ['wrong', '常见错误'],
  ['tune', '自己摆'],
];

/** 一组单选的行：点一行，小人就演这一行 */
function Rows({ items, at, name }: { items: { title: string; text: string; more?: string }[]; at: Signal<number>; name: string }) {
  return (
    <ul class="rows" aria-label={name}>
      {items.map((it, i) => (
        <li key={it.title} class={at.value === i ? 'on' : ''}>
          <button type="button" aria-pressed={at.value === i} onClick={() => (at.value = i)}>
            <strong>{it.title}</strong>
            <span>{it.text}</span>
          </button>
          {it.more && at.value === i && (
            <p class="remedy">
              <b>改法</b>
              {it.more}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

function Learn({ d }: { d: Drill }) {
  const s = stageOf(d);
  const tab = useSignal<Tab>('how');
  const cue = useSignal(0);
  const err = useSignal(0);
  const showWrong = useSignal(true);
  const dial = useSignal<Dial>(NO_DIAL);
  const knob = useSignal<keyof Dial | null>(null);
  const playing = useSignal(false);
  const tabs = useRef<HTMLDivElement>(null);
  const knobs = useMemo(() => knobsFor(drillMotion(d)), [d]);
  const tuning = useMemo(() => toTuning(dial.value), [dial.value]);

  const verdict = judge(dial.value, knobs);
  const c = d.cues[cue.value];
  const m = d.mistakes[err.value];
  const k = KNOBS.find((x) => x.id === knob.value);
  const look: Look =
    tab.value === 'cues'
      ? { view: c.view, part: c.part, overlays: c.overlays, pin: c.say }
      : tab.value === 'wrong'
        ? { view: m.view, part: m.part, wrong: showWrong.value ? err.value : null, pin: showWrong.value ? m.name : '这样才对', tone: showWrong.value ? 'wrong' : 'right' }
        : tab.value === 'tune'
          ? { view: k?.view ?? 'quarter', part: null, overlays: ['com'], tuning, caption: verdict.say }
          : { view: d.view };

  const go = (t: Tab) => {
    if (t === tab.value) return;
    if (t === 'tune') playing.value = false;
    else if (tab.value === 'tune' && !matchMedia('(prefers-reduced-motion: reduce)').matches) playing.value = true;
    if (t === 'wrong') showWrong.value = true;
    dial.value = NO_DIAL;
    knob.value = null;
    tab.value = t;
  };
  const keys = (e: KeyboardEvent) => {
    const i = TABS.findIndex(([t]) => t === tab.value);
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -99;
    if (to === -99) return;
    e.preventDefault();
    const n = (to + TABS.length) % TABS.length;
    go(TABS[n][0]);
    (tabs.current?.children[n] as HTMLElement).focus();
  };

  return (
    <div class="learn">
      <header class="drill-head">
        <a class="crumb" href={`${link.home()}#${s.id}`}>
          <Back size={18} />
          {s.name}，第 {drillsOf(s.id).indexOf(d) + 1} 个练习
        </a>
        <div class="drill-title">
          <h1>{d.title}</h1>
          <a class="btn-snow" href={link.go(d.id)}>
            上雪练
          </a>
        </div>
        <p>
          {d.goal} <StatusTag s={statusOf(progress.value, d.id)} />
        </p>
      </header>

      <div class="learn-stage">
        <Player drill={d} look={look} playing={playing} freeze={tab.value === 'tune' ? (d.motion.kind === 'turns' ? 0.26 : 0.55) : null}>
          {tab.value === 'wrong' && (
            <div class="compare" role="group" aria-label="对比">
              <button type="button" aria-pressed={showWrong.value} onClick={() => (showWrong.value = true)}>
                错的
              </button>
              <button type="button" aria-pressed={!showWrong.value} onClick={() => (showWrong.value = false)}>
                对的
              </button>
            </div>
          )}
        </Player>
      </div>

      <div class="learn-panel">
        <div class="tabs" role="tablist" aria-label="看动作" ref={tabs} onKeyDown={keys}>
          {TABS.map(([t, name]) => (
            <button type="button" role="tab" key={t} id={`tab-${t}`} aria-controls="panel" aria-selected={tab.value === t} tabIndex={tab.value === t ? 0 : -1} onClick={() => go(t)}>
              {name}
            </button>
          ))}
        </div>
        <div class="panel" role="tabpanel" id="panel" aria-labelledby={`tab-${tab.value}`}>
          {tab.value === 'how' && (
            <ol class="steps">
              {d.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          )}
          {tab.value === 'cues' && <Rows name="要领" at={cue} items={d.cues.map((x) => ({ title: x.say, text: x.feel }))} />}
          {tab.value === 'wrong' && <Rows name="常见错误" at={err} items={d.mistakes.map((x) => ({ title: x.name, text: x.looks, more: x.fix }))} />}
          {tab.value === 'tune' && (
            <div class="tune">
              <p class={`verdict ${verdict.ok ? '' : 'bad'}`} aria-live="polite">
                <strong>{verdict.say}</strong>
                <span>{verdict.why}</span>
              </p>
              {knobs.map((x) => (
                <label key={x.id} class={verdict.knob === x.id ? 'knob bad' : 'knob'}>
                  <span class="knob-name">{x.name}</span>
                  <span class="knob-low">{x.low}</span>
                  <input
                    type="range"
                    min="-100"
                    max="100"
                    step="10"
                    value={dial.value[x.id] * 100}
                    onInput={(e) => {
                      knob.value = x.id;
                      dial.value = { ...dial.value, [x.id]: Number(e.currentTarget.value) / 100 };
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
                回到示范
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DrillPage({ d }: { d: Drill }) {
  const log = progress.value.drills[d.id];
  const from = openRun(progress.value, d);
  const next = nextOf(d);
  const prev = prevOf(d);
  const related = faultsFor(d.id);

  return (
    <article class="drill">
      <Learn d={d} />

      <div class="drill-body">
        <section class="practice" aria-labelledby="practice-h">
          <h2 id="practice-h">上雪怎么练</h2>
          <p class="where">
            <RunLabel run={d.terrain.run} note={d.terrain.note} />
          </p>
          {d.caution && (
            <p class="caution">
              <Warn size={22} />
              {d.caution}
            </p>
          )}
          <ol class="runs">
            {d.runs.map((r, i) => {
              const a = log?.runs[i];
              return (
                <li key={r.focus}>
                  <h3>
                    {r.focus}
                    {a === 'y' && (
                      <span class="tag tag-passed">
                        <Check size={16} />
                        上次做到了
                      </span>
                    )}
                    {a === 'n' && <span class="tag tag-doing">上次没做到</span>}
                  </h3>
                  <p>{r.how}</p>
                  <dl>
                    <dt>滑多少</dt>
                    <dd>{r.dose}</dd>
                    <dt>停下来问自己</dt>
                    <dd>{r.check}</dd>
                  </dl>
                </li>
              );
            })}
          </ol>
          <a class="btn-snow btn-snow-big" href={link.go(d.id)}>
            {from > 0 ? `上雪，接着练第 ${from + 1} 组` : log && from < 0 ? '上雪，再练一遍' : '上雪，从第一组开始'}
          </a>
        </section>

        <section class="pass" aria-labelledby="pass-h">
          <h2 id="pass-h">做到这些，就过关</h2>
          <ul>
            {d.pass.map((x) => (
              <li key={x}>
                <Check size={22} />
                {x}
              </li>
            ))}
          </ul>
        </section>

        <section class="track" aria-labelledby="track-h">
          <TraceMark drill={d} size={150} />
          <div>
            <h2 id="track-h">回头看雪痕</h2>
            <p>{d.trace}</p>
          </div>
        </section>

        <section class="why" aria-labelledby="why-h">
          <h2 id="why-h">为什么练它</h2>
          <p>{d.why}</p>
          {related.length > 0 && (
            <>
              <p>有下面这些毛病，也适合练它：</p>
              <ul class="links">
                {related.map((f) => (
                  <li key={f.id}>
                    <a href={link.fault(f.id)}>{f.symptom}</a>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p class="cite">
            {d.sources[0] === 'common' ? '出处：教练常用练习，公开资料里没有单独条目。' : `出处：${d.sources.map((x) => sourceById(x).short).join('、')}。`}
            <a href={`${BASE}about/#sources`}>看资料</a>
          </p>
        </section>
      </div>

      <nav class="around" aria-label="前后练习">
        {prev ? (
          <a href={link.drill(prev.id)} class="around-prev">
            <Back />
            <span>
              上一个<strong>{prev.title}</strong>
            </span>
          </a>
        ) : (
          <span />
        )}
        {next && (
          <a href={link.drill(next.id)} class="around-next">
            <span>
              下一个<strong>{next.title}</strong>
            </span>
            <Forward />
          </a>
        )}
      </nav>
    </article>
  );
}
