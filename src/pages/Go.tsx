import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { DRILLS, drillById, nextOf, prevOf } from '../content';
import type { Drill } from '../content';
import { link } from '../router';
import { buzz, hasVoice, hush, keepAwake, speak } from '../session/device';
import { Action, Session, reduce, restore, startSession, stepsOf } from '../session/session';
import { canSave, logSession, openRun, progress, saveProgress, statusOf, today } from '../store/progress';
import { Check, Close, Mute, Sound, Warn } from '../ui/icons';
import { RunLabel, TraceMark } from '../ui/marks';
import { Zh, perLine } from '../ui/Zh';

const KEY = 'yitang.session';
const REMIND = 20_000;

const store = {
  get: () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  set: (s: Session | null) => {
    try {
      if (s) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch {
      /* 存不了就只在当前页面里有效 */
    }
  },
};

/** 热身：最近过关的、排在它前面的那个练习 */
function warmFor(d: Drill): Drill | null {
  const before = DRILLS.slice(0, DRILLS.indexOf(d)).filter((x) => statusOf(progress.peek(), x.id) === 'passed');
  return before[before.length - 1] ?? null;
}

/** 按住一秒才算数，防止在口袋里误触。键盘和读屏软件直接按就行 */
function HoldButton({ children, onDone }: { children: ComponentChildren; onDone: () => void }) {
  const timer = useRef(0);
  const holding = useSignal(false);
  const stop = () => {
    clearTimeout(timer.current);
    holding.value = false;
  };
  useEffect(() => stop, []);
  return (
    <button
      type="button"
      class={`hold ${holding.value ? 'is-holding' : ''}`}
      onPointerDown={(e) => {
        if (e.button) return;
        holding.value = true;
        timer.current = window.setTimeout(() => {
          stop();
          buzz(60);
          onDone();
        }, 900);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // detail 为 0：来自键盘或读屏软件，不是手指误触
        if (e.detail === 0) onDone();
      }}
    >
      <span>{children}</span>
    </button>
  );
}

export function GoPage({ d }: { d: Drill }) {
  const s = useSignal<Session>(startSession(d, null, ''));
  const resumed = useSignal(false);
  const voiceOk = useSignal(false);
  const title = useRef<HTMLHeadingElement>(null);
  const warm = s.value.warm ? (drillById(s.value.warm) ?? null) : null;
  const steps = useMemo(() => stepsOf(d, warm), [d, warm]);
  const step = steps[s.value.step];
  const voice = !!progress.value.voice && voiceOk.value;
  const { screen } = s.value;

  // 进来时：同一天练到一半的，接着上次；否则重新开始
  useEffect(() => {
    const day = today();
    const old = restore(store.get(), d, day);
    s.value = old ?? startSession(d, warmFor(d), day);
    resumed.value = !!old;
    void hasVoice().then((v) => (voiceOk.value = v));
  }, [d]);

  const act = (a: Action) => {
    const next = reduce(s.value, a, steps);
    if (next === s.value) return;
    resumed.value = false;
    s.value = next;
    if (next.answers.some(Boolean) || next.screen === 'end') saveProgress(logSession(progress.peek(), d, next.answers, next.passed, next.day));
    store.set(next.screen === 'end' ? null : next);
  };
  const begin = (from: number) => {
    s.value = startSession(d, from ? null : warmFor(d), today(), from);
    act({ t: 'begin' });
  };

  const say = step.kind === 'run' ? d.runs[step.index].focus : step.kind === 'warm' ? step.drill.cues[0].say : d.cues[0].say;

  useEffect(() => {
    if (screen !== 'ride') return;
    const release = keepAwake();
    if (!voice) return release;
    speak(say);
    const t = setInterval(() => speak(say), REMIND);
    return () => {
      clearInterval(t);
      hush();
      release();
    };
  }, [screen, voice, say]);

  // 换一屏，就从标题重新读起；底色也跟着换
  useEffect(() => {
    document.documentElement.dataset.tone = screen === 'ride' ? 'pocket' : 'snowgo';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', screen === 'ride' ? '#06201A' : '#FFD21F');
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [screen, s.value.step]);
  useEffect(
    () => () => {
      delete document.documentElement.dataset.tone;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#F4F8FB');
    },
    [],
  );

  const runNo = step.kind === 'run' ? step.index + 1 : 0;
  /** big：滑的时候要记住的那一句，按字数放到最大 */
  const H = ({ children, big }: { children: string; big?: boolean }) => (
    <h1 ref={title} tabIndex={-1} class={big ? 'big' : ''} style={big ? { '--per': perLine(children) } : undefined}>
      <Zh>{children}</Zh>
    </h1>
  );
  const at = (
    <p class="go-at">
      {step.kind === 'warm' ? '热身' : step.kind === 'free' ? '最后一趟' : `第 ${runNo} 组`}
      {runNo > 0 && <span class="go-of">，共 {d.runs.length} 组</span>}
      {screen === 'ride' && '，正在滑'}
    </p>
  );

  let body: ComponentChildren;
  let foot: ComponentChildren;

  if (screen === 'start') {
    const from = openRun(progress.value, d);
    body = (
      <>
        <H>{d.title}</H>
        <p class="lead">{d.runs.length} 组，每组只想一件事。滑完停下来，再拿出手机。</p>
        <ol class="go-list">
          {d.runs.map((r) => (
            <li key={r.focus}>{r.focus}</li>
          ))}
        </ol>
        <p class="go-where">
          <RunLabel run={d.terrain.run} note={d.terrain.note} />
        </p>
        <p class="go-warn">
          <Warn size={24} />
          <span>{d.caution ?? '停在雪道边上，上面的人看得到你，再拿出手机。'}</span>
        </p>
        {voiceOk.value && (
          <label class="switch">
            <input type="checkbox" checked={!!progress.value.voice} onChange={(e) => saveProgress({ ...progress.peek(), voice: e.currentTarget.checked })} />
            <span>
              <b>滑的时候念要点</b>
              每 20 秒念一遍。用外放或只戴一边耳机，留一只耳朵听周围。
            </span>
          </label>
        )}
      </>
    );
    foot = (
      <>
        {from > 0 && (
          <button type="button" class="go-main" onClick={() => begin(from)}>
            从第 {from + 1} 组接着练
          </button>
        )}
        <button type="button" class={from > 0 ? 'go-side' : 'go-main'} onClick={() => begin(0)}>
          {from > 0 ? '从头来' : '开始'}
        </button>
      </>
    );
  } else if (screen === 'ready') {
    const r = step.kind === 'run' ? d.runs[step.index] : null;
    const fix = s.value.mistake !== null ? d.mistakes[s.value.mistake].fix : null;
    body = (
      <>
        <H big>{say}</H>
        {resumed.value && <p class="go-note">接着刚才的地方。</p>}
        <p class="lead">
          {r ? r.how : step.kind === 'warm' ? `先滑“${step.drill.title}”找找感觉，顺便看看今天的雪是硬是软。` : '不做练习了，正常滑一趟，只想着这一句。'}
        </p>
        <p class="go-dose">{r ? r.dose : '1 趟'}</p>
        {fix && (
          <p class="go-note">
            <b>记住改法</b>
            {fix}
          </p>
        )}
      </>
    );
    foot = (
      <>
        <button type="button" class="go-main" onClick={() => act({ t: 'ride' })}>
          收好手机，开始滑
        </button>
        <button type="button" class="go-side" onClick={() => act({ t: 'next' })}>
          跳过
        </button>
      </>
    );
  } else if (screen === 'ride') {
    body = (
      <>
        <H big>{say}</H>
        {at}
      </>
    );
    foot = <HoldButton onDone={() => act({ t: 'stop' })}>滑完了，按住一秒</HoldButton>;
  } else if (screen === 'check' || screen === 'unsure') {
    const r = d.runs[runNo - 1];
    body =
      screen === 'check' ? (
        <H>{r.check}</H>
      ) : (
        <>
          <H>回头看看你的雪痕</H>
          <div class="go-trace">
            <TraceMark drill={d} size={132} />
            <p>{d.trace}</p>
          </div>
          <p class="lead">也可以请同伴站在山下，录一段正面的视频。</p>
          <p class="go-note">{r.check}</p>
        </>
      );
    foot = (
      <>
        <button type="button" class="go-main" onClick={() => act({ t: 'answer', a: 'y' })}>
          做到了
        </button>
        <button type="button" class="go-main go-no" onClick={() => act({ t: 'answer', a: 'n' })}>
          没做到
        </button>
        <button type="button" class="go-side" onClick={() => act({ t: 'answer', a: 'u' })}>
          {screen === 'check' ? '说不准' : '还是说不准，先往下练'}
        </button>
      </>
    );
  } else if (screen === 'which') {
    body = (
      <>
        <H>更像哪一种？</H>
        <ul class="go-pick">
          {d.mistakes.map((m, i) => (
            <li key={m.name}>
              <button type="button" onClick={() => act({ t: 'blame', i })}>
                <strong>{m.name}</strong>
                {m.looks}
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => act({ t: 'blame', i: null })}>
              <strong>都不像</strong>
              说不上来，就是没做到。
            </button>
          </li>
        </ul>
      </>
    );
  } else if (screen === 'fix') {
    const m = s.value.mistake !== null ? d.mistakes[s.value.mistake] : null;
    const back = prevOf(d);
    body = (
      <>
        <H>{m ? m.fix : '换一段更缓的坡，速度放慢，再滑一次。'}</H>
        {m ? (
          <p class="lead">刚才是“{m.name}”。再滑一次，只改这一处。</p>
        ) : (
          <p class="lead">
            还是找不到原因，就<a href={link.drill(d.id)}>回去看一眼慢放</a>。
          </p>
        )}
        {s.value.misses >= 2 && (
          <p class="go-note">
            <b>连着两次没做到，退一步反而更快</b>
            换一段更缓的坡{back && <>，或者先练<a href={link.go(back.id)}>{back.title}</a></>}。
          </p>
        )}
      </>
    );
    foot = (
      <>
        <button type="button" class="go-main" onClick={() => act({ t: 'again' })}>
          再滑这一组
        </button>
        <button type="button" class="go-side" onClick={() => act({ t: 'next' })}>
          先往下练
        </button>
      </>
    );
  } else if (screen === 'pass') {
    const all = s.value.ticks.every(Boolean);
    body = (
      <>
        <H>这几条，今天都做到了吗？</H>
        <ul class="go-ticks">
          {d.pass.map((x, i) => (
            <li key={x}>
              <label>
                <input type="checkbox" checked={s.value.ticks[i]} onChange={() => act({ t: 'tick', i })} />
                <span>{x}</span>
              </label>
            </li>
          ))}
        </ul>
      </>
    );
    foot = (
      <button type="button" class="go-main" onClick={() => act({ t: 'finish' })}>
        {all ? '过关' : '还差一点，下次接着练'}
      </button>
    );
  } else {
    const next = nextOf(d);
    const from = openRun(progress.value, d);
    body = s.value.passed ? (
      <>
        <Check class="go-done" size={96} />
        <H>过关了</H>
        <p class="lead">{next ? `下一个练“${next.title}”：${next.goal}` : '整条路线走完了。回头挑一个最弱的，再练一遍。'}</p>
      </>
    ) : (
      <>
        <H>今天先到这里</H>
        <p class="lead">{from >= 0 ? `下次从第 ${from + 1} 组接着练：${d.runs[from].focus}。` : '每组都做到了，只差过关标准里的几条。下次先滑一趟，再对一遍。'}</p>
      </>
    );
    foot = (
      <>
        {s.value.passed && next ? (
          <a class="go-main" href={link.drill(next.id)}>
            看下一个动作
          </a>
        ) : (
          <a class="go-main" href={link.drill(d.id)}>
            再看看动作
          </a>
        )}
        <a class="go-side" href={link.home()}>
          回路线
        </a>
        {!canSave.value && <p class="go-note">浏览器不让这个网站保存数据，这次的进度关掉页面就没了。</p>}
      </>
    );
  }

  return (
    <div class={`go go-${screen}`}>
      {screen !== 'ride' && (
        <header class="go-top">
          <a href={link.drill(d.id)} class="go-close" aria-label="结束，回到动作页">
            <Close size={28} />
          </a>
          {screen !== 'start' && screen !== 'end' && (
            <div class="go-bar" aria-hidden="true">
              {steps.map((_, i) => (
                <i class={i < s.value.step || screen === 'pass' ? 'past' : i === s.value.step ? 'on' : ''} />
              ))}
            </div>
          )}
          {!['start', 'pass', 'end'].includes(screen) && at}
          {screen !== 'start' && voiceOk.value && (
            <button
              type="button"
              class="go-voice"
              aria-pressed={!!progress.value.voice}
              aria-label="滑的时候念要点"
              onClick={() => saveProgress({ ...progress.peek(), voice: !progress.peek().voice })}
            >
              {progress.value.voice ? <Sound size={28} /> : <Mute size={28} />}
            </button>
          )}
        </header>
      )}
      <div class="go-body">{body}</div>
      {foot && <div class="go-foot">{foot}</div>}
    </div>
  );
}
