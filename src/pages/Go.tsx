import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { ALL, drillById, drillIn, drillsOf, easierThan, nextOf, stageOf } from '../content';
import type { Drill } from '../content';
import { link } from '../router';
import { buzz, hush, keepAwake, openPlayer, play, speak } from '../session/device';
import { Action, Session, comeBack, detour, half, reduce, restore, startSession, stepsOf } from '../session/session';
import { Who, canSave, countPassed, logSession, openRun, progress, saveProgress, statusOf, today } from '../store/progress';
import { Check, Close, Mute, Sound, Warn } from '../ui/icons';
import { RunLabel, TraceMark } from '../ui/marks';
import { Zh, perLine } from '../ui/Zh';

/** 教练说的话单独成块，开了语音才下载 */
const voices = () => import('../session/voice');

/** 热身：主线上排在它前面、已经过关的最后一个练习 */
function warmFor(d: Drill): Drill | null {
  const before = ALL.slice(0, ALL.indexOf(d)).filter((x) => !x.extra && statusOf(progress.peek(), x.id) === 'passed');
  return before[before.length - 1] ?? null;
}

/** 按住一秒才算数，防止在口袋里误触。键盘和读屏软件直接按就行 */
function HoldButton({ children, onDone }: { children: ComponentChildren; onDone: () => void }) {
  const timer = useRef(0);
  /** 只认第一根按上来的手指，别的手指碰到不算，也不打断 */
  const finger = useRef<number | null>(null);
  const holding = useSignal(false);
  const stop = () => {
    clearTimeout(timer.current);
    finger.current = null;
    holding.value = false;
  };
  const lift = (e: PointerEvent) => {
    if (e.pointerId === finger.current) stop();
  };
  useEffect(() => stop, []);
  return (
    <button
      type="button"
      class={`hold ${holding.value ? 'is-holding' : ''}`}
      onPointerDown={(e) => {
        if (e.button || finger.current !== null) return;
        finger.current = e.pointerId;
        holding.value = true;
        timer.current = window.setTimeout(() => {
          stop();
          buzz(60);
          onDone();
        }, 900);
      }}
      onPointerMove={(e) => {
        // 触屏上手指滑出去，不会有 pointerleave，得自己量
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) lift(e);
      }}
      onPointerUp={lift}
      onPointerLeave={lift}
      onPointerCancel={lift}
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

/** 刚换一屏，多久以后才收点击（毫秒） */
const SETTLE = 350;
/**
 * 刚换一屏时不收点击：连点两下，第二下会落在下一屏的按钮上；按住一秒以后，手指还没抬起来也一样。
 * 光把按钮关一会儿不够：手机忙，或者手指抬得慢，点击会晚到。所以还要看手指是什么时候按下去的
 */
function useSettling(screen: string) {
  const settled = useSignal('');
  const from = useRef(0);
  useLayoutEffect(() => {
    from.current = performance.now() + SETTLE;
    const t = setTimeout(() => (settled.value = screen), SETTLE);
    return () => clearTimeout(t);
  }, [screen]);
  useEffect(() => {
    let down: number | null = null;
    const press = (e: PointerEvent) => {
      // 送到得有多晚。有的手机睡过一觉，两个钟对不上：差得离谱就不算
      const late = performance.now() - e.timeStamp;
      down = performance.now() - (late > 0 && late < 1500 ? late : 0);
    };
    const cancel = () => (down = null);
    const click = (e: MouseEvent) => {
      const at = down;
      down = null;
      // 键盘和读屏软件点的，没有手指按下，不管它
      if (e.detail === 0 || at === null || at >= from.current) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointercancel', cancel, true);
    window.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointercancel', cancel, true);
      window.removeEventListener('click', click, true);
    };
  }, []);
  return settled.value !== screen;
}

export function GoPage({ d }: { d: Drill }) {
  const s = useSignal<Session>(startSession(d, null, ''));
  const resumed = useSignal(false);
  /** 试听：正在下载，还是没放出来 */
  const trying = useSignal<'' | 'wait' | 'fail'>('');
  const title = useRef<HTMLHeadingElement>(null);
  const warm = s.value.warm ? (drillById(s.value.warm) ?? null) : null;
  const steps = useMemo(() => stepsOf(d, warm), [d, warm]);
  const step = steps[s.value.step];
  const { voice = false, who = 'f' } = progress.value;
  const { screen } = s.value;
  const settling = useSettling(`${screen} ${s.value.step}`);

  // 进来时：同一天练到一半的，接着上次；否则重新开始
  useEffect(() => {
    const day = today();
    const old = restore(half.get(), d, day);
    s.value = old ?? startSession(d, warmFor(d), day);
    resumed.value = !!old && old.screen !== 'start';
  }, [d]);

  const act = (a: Action) => {
    const moved = reduce(s.value, a, steps);
    if (moved === s.value) return;
    // 页面可能开着过夜：记到今天，不是出发那天
    const next = { ...moved, day: today() };
    resumed.value = false;
    s.value = next;
    // 只记刚答的这一步。别的步可能在别处又记过，不能拿这里的旧答案盖掉
    const answered = a.t === 'answer' && moved.screen !== 'unsure';
    if (answered || next.screen === 'end') saveProgress(logSession(progress.peek(), d, next.answers.map((x, i) => (answered && step.kind === 'run' && i === step.index ? x : null)), next.passed, next.day));
    half.set(next.screen === 'end' ? null : next);
  };
  const begin = (from: number) => {
    const { after } = s.value;
    // 从别的练习退过来的，身子已经热了
    s.value = { ...startSession(d, from || after ? null : warmFor(d), today(), from), after };
    act({ t: 'begin' });
  };
  /** 先去练另一个，或者只练它的一步，练完好回到这里 */
  const leave = (other: Drill, only?: number) => () => half.set(detour(s.value, step.kind === 'run' ? step.index : 0, other, today(), only));
  const home = s.value.after && drillById(s.value.after[0].drill);
  const only = s.value.only !== undefined && home;
  /** 只是退过来练一步的，出去还回原来那个练习 */
  const base = only || d;

  /** 刚才说不准，这一趟只盯住自查的那一条 */
  const watch = s.value.watch && step.kind === 'run' ? d.runs[step.index].check : null;
  const full = step.kind === 'run' ? d.runs[step.index].dose : '1 趟';
  /** 平地上做的，不论趟 */
  const rides = full.includes('趟');
  const dose = watch && rides ? '1 趟' : full;
  const say = step.kind === 'run' ? d.runs[step.index].focus : step.kind === 'warm' ? step.drill.cues[0].say : d.cues[0].say;

  /** 念哪个练习的、第几步的，先念哪一句：没做到再滑的先说怎么改，说不准的先提醒感觉 */
  const said = step.kind === 'warm' ? step.drill.id : d.id;
  const part = step.kind === 'run' ? step.index : null;
  const first = watch ? 1 : s.value.mistake === 'run' ? 2 : 0;
  // 屏幕一直亮着才念得出来。不用念的时候随它熄，锁了屏回来还在这里
  useEffect(() => {
    if (screen !== 'ride' || !voice) return;
    const release = keepAwake();
    let on = true;
    let stop = hush;
    voices().then(
      (v) => on && (stop = v.coach(who, said, v.turns(part, first))),
      () => on && speak(say),
    );
    return () => {
      on = false;
      stop();
      release();
    };
  }, [screen, voice, who, said, part, first]);

  // 要念的先下载好，山上不一定有信号：先是这次要滑的，再是这一级别的练习
  useEffect(() => {
    if (!voice) return;
    const ids = new Set([d, warm ?? d, ...drillsOf(d.stage)].map((x) => x.id));
    void voices().then((v) => v.stock(who, [...ids]), () => {});
    // 手机只准在手指点下去的时候开始出声
    window.addEventListener('click', openPlayer, true);
    return () => window.removeEventListener('click', openPlayer, true);
  }, [d, warm, voice, who]);

  const here = useRef(true);
  useEffect(
    () => () => {
      here.current = false;
      hush();
    },
    [],
  );
  /** 开声音、换声音，当场念一句听听 */
  const listen = async (who: Who) => {
    openPlayer();
    saveProgress({ ...progress.peek(), voice: true, who });
    trying.value = 'wait';
    /** 下载的这会儿，人可能已经走了、出发了，或者改了主意 */
    const mine = () => here.current && s.peek().screen !== 'ride' && progress.peek().voice && progress.peek().who === who;
    try {
      const [line] = await (await voices()).load(who, d.id);
      if (mine()) await play(line);
      if (mine()) trying.value = '';
    } catch (e) {
      // 念到一半换了另一个声音，不算没放出来
      if (mine()) trying.value = (e as Error).name === 'AbortError' ? '' : 'fail';
    }
  };
  const quiet = () => {
    hush();
    trying.value = '';
    saveProgress({ ...progress.peek(), voice: false });
  };

  // 换一屏，就从标题重新读起；底色也跟着换。赶在画出来之前，不然会闪一下上一屏的底色和提示条
  useLayoutEffect(() => {
    document.documentElement.dataset.tone = screen === 'ride' ? 'pocket' : 'snowgo';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', screen === 'ride' ? '#06201A' : '#FFD21F');
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [screen, s.value.step]);
  useLayoutEffect(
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
      {only && `“${d.title}”`}
      {step.kind === 'warm' ? '热身' : step.kind === 'free' ? '最后一趟' : `第 ${runNo} 步`}
      {runNo > 0 && !only && <span class="go-of">，共 {d.runs.length} 步</span>}
      {screen === 'ride' && '，正在滑'}
    </p>
  );

  /** 没做到是因为什么、怎么改。没说出原因时是空 */
  const why = () => {
    const { mistake } = s.value;
    if (mistake === null || step.kind !== 'run') return null;
    return mistake === 'run' ? d.runs[step.index].stuck : d.mistakes[mistake];
  };

  let body: ComponentChildren;
  let foot: ComponentChildren;
  /** 底下一共三个按钮：开始滑、上一步、跳过 */
  const three = screen === 'ready' && s.value.step > 0 && !only;

  if (screen === 'start') {
    const from = openRun(progress.value, d);
    body = (
      <>
        <H>{d.title}</H>
        <p class="lead">{d.runs.length} 步，每步只想一件事。滑完停下来，再拿出手机。</p>
        <p class="go-where">
          <RunLabel run={d.terrain.run} note={d.terrain.note} />
        </p>
        <p class="go-warn">
          <Warn size={24} />
          <span>{d.caution ?? '停在雪道边上，上面的人看得到你，再拿出手机。'}</span>
        </p>
        <ol class="go-list">
          {d.runs.map((r) => (
            <li key={r.focus}>
              <span>
                {r.focus} <small>{r.dose}</small>
              </span>
            </li>
          ))}
        </ol>
        <label class="switch">
          <input type="checkbox" checked={voice} onChange={(e) => (e.currentTarget.checked ? void listen(who) : quiet())} />
          <span>
            <b>教练在耳边提醒</b>
            滑的时候每 20 秒说一句，屏幕会一直亮着。用外放或只戴一边耳机，留一只耳朵听周围。
          </span>
        </label>
        {voice && (
          <div class="go-who" role="group" aria-label="用谁的声音">
            {(['f', 'm'] as const).map((w) => (
              <button type="button" aria-pressed={w === who} onClick={() => void listen(w)}>
                <Sound size={24} />
                {w === 'f' ? '女声' : '男声'}
              </button>
            ))}
            <p role="status">{trying.value === 'wait' ? '正在下载声音。' : trying.value === 'fail' ? '没放出来，多半是没信号，过一会儿再点。存好以前，用手机自己的声音念。' : '点一下，听听看。声音是电脑合成的。'}</p>
          </div>
        )}
      </>
    );
    foot = (
      <>
        {from > 0 && (
          <button type="button" class="go-main" onClick={() => begin(from)}>
            从第 {from + 1} 步接着练
          </button>
        )}
        <button type="button" class={from > 0 ? 'go-side' : 'go-main'} onClick={() => begin(0)}>
          {from > 0 ? '从头来' : '开始'}
        </button>
      </>
    );
  } else if (screen === 'ready') {
    const r = step.kind === 'run' ? d.runs[step.index] : null;
    const fix = why()?.fix;
    body = (
      <>
        <H big>{say}</H>
        {only ? <p class="go-back">只练这一步，做到了就回去滑“{only.title}”。</p> : resumed.value && <p class="go-back">接着刚才的地方。</p>}
        {watch ? (
          <p class="lead">
            <b>这一次只盯一条</b>
            {watch}
          </p>
        ) : fix ? (
          // 重滑这一步：怎么做已经看过了，只留改法
          <p class="lead">
            <b>记住改法</b>
            {fix}
          </p>
        ) : (
          <p class="lead">
            {r ? r.how : step.kind === 'warm' ? `先滑“${step.drill.title}”找找感觉，顺便看看今天的雪是硬是软。` : '不做练习了，正常滑一趟，只想着这一句。'}
          </p>
        )}
        <p class="go-dose">{dose}</p>
      </>
    );
    foot = (
      <>
        <button type="button" class="go-main" onClick={() => act({ t: 'ride' })}>
          收好手机，开始滑
        </button>
        {three && (
          <button type="button" class="go-side go-prev" onClick={() => act({ t: 'back' })}>
            上一步
          </button>
        )}
        <button type="button" class="go-side" onClick={() => act({ t: 'next' })}>
          跳过
        </button>
      </>
    );
  } else if (screen === 'ride') {
    body = (
      <>
        <H big>{say}</H>
        <p class="go-dose">{dose}</p>
        {at}
      </>
    );
    foot = <HoldButton onDone={() => act({ t: 'stop' })}>{step.kind === 'run' ? '都滑完了' : '滑完了'}，按住一秒</HoldButton>;
  } else if (screen === 'check' || screen === 'unsure') {
    const { check, trace = d.trace } = d.runs[runNo - 1];
    /** 这一条，看雪上的痕迹就知道 */
    const traced = /痕|线|印|刷/.test(check);
    body =
      screen === 'check' ? (
        <H>{check}</H>
      ) : (
        <>
          <H>{traced ? '回头看看你的雪痕' : rides ? '再滑一趟，只盯这一条' : '再做一次，只盯这一条'}</H>
          <p class="lead">{check}</p>
          {traced && (
            <div class="go-trace">
              <TraceMark drill={d} run={runNo - 1} size={132} />
              <p>{trace}</p>
            </div>
          )}
          <p class="go-note">自己看不出来，就请同伴{rides ? '站在山下，录一段正面的视频' : '在旁边看着，录一段视频'}。</p>
          <button type="button" class="go-text" onClick={() => act({ t: 'answer', a: 'u' })}>
            还是说不准，先往下练
          </button>
        </>
      );
    // 不少题是“有没有……”的反问，光写“做到了”，累的时候容易答反
    foot = (
      <>
        <button type="button" class="go-main" onClick={() => act({ t: 'answer', a: 'y' })}>
          对，做到了
        </button>
        <button type="button" class="go-main go-no" onClick={() => act({ t: 'answer', a: 'n' })}>
          没做到
        </button>
        {screen === 'check' ? (
          <button type="button" class="go-side" onClick={() => act({ t: 'answer', a: 'u' })}>
            说不准
          </button>
        ) : (
          <button type="button" class="go-side" onClick={() => act({ t: 'again' })}>
            再滑这一步
          </button>
        )}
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
    const w = why();
    /** 连着两次没做到，先劝退一步：同一个练习的上一步，或者更简单的那个练习。整条路线的第一步没得退 */
    const easier = easierThan(d);
    const tired = s.value.misses >= 2 && (runNo > 1 || !!easier);
    /** 改法就是先去练另一个动作 */
    const other = w && drillIn(w.fix);
    body = (
      <>
        <H>{w ? w.fix : '换一段更缓的坡，速度放慢，再滑一次。'}</H>
        <p class="lead">{w ? `多半是这样：${w.why}` : '说不出原因也没关系。先慢下来，让动作有时间做完。'}</p>
        {tired && (
          <p class="go-note">
            <b>连着两次没做到，退一步反而更快</b>
            退回去做顺了，再回来滑这一步。
          </p>
        )}
        <p class="go-links">
          {w && (
            <button type="button" class="go-text" onClick={() => act({ t: 'other' })}>
              不像我的情况
            </button>
          )}
          {(tired || other) && (
            <button type="button" class="go-text" onClick={() => act({ t: 'next' })}>
              先往下练
            </button>
          )}
        </p>
      </>
    );
    const again = (
      <button type="button" class={tired || other ? 'go-side' : 'go-main'} onClick={() => act({ t: 'again' })}>
        再滑这一步
      </button>
    );
    foot = other ? (
      <>
        <a class="go-main" href={link.go(other.id)} onClick={leave(other)}>
          去滑“{other.title}”
        </a>
        {again}
      </>
    ) : !tired ? (
      <>
        {again}
        <button type="button" class="go-side" onClick={() => act({ t: 'next' })}>
          先往下练
        </button>
      </>
    ) : runNo > 1 ? (
      <>
        <button type="button" class="go-main" onClick={() => act({ t: 'back' })}>
          退回第 {runNo - 1} 步
        </button>
        {again}
      </>
    ) : (
      <>
        {easier && (
          <a class="go-main" href={link.go(easier.drill.id)} onClick={leave(easier.drill, easier.run)}>
            先练“{easier.name}”
          </a>
        )}
        {again}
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
    const level = stageOf(d);
    const [got, all] = countPassed(progress.value, d.stage);
    /** 主线上这一级的练习全过了：该去对一遍这一级的过关标准 */
    const whole = !d.extra && s.value.passed && got === all;
    body = only ? (
      <>
        <H>{s.value.answers[s.value.only!] === 'y' ? '做到了，回去吧' : '先回去试试'}</H>
        <p class="lead">
          带着“{d.runs[s.value.only!].focus}”的感觉，回去滑“{only.title}”。
        </p>
      </>
    ) : s.value.passed ? (
      <>
        <Check class="go-done" size={96} />
        <H>过关了</H>
        <p class="lead">
          {home
            ? `现在回去滑“${home.title}”，应该顺一些。`
            : whole
              ? `${level.name}这一级的 ${all} 个练习都过了。对一遍这一级的过关标准，再往上走。`
              : next
                ? `下一个练“${next.title}”：${next.goal}`
                : '回头挑一个最弱的，再练一遍。'}
        </p>
      </>
    ) : (
      <>
        <H>今天先到这里</H>
        <p class="lead">{from >= 0 ? `下次从第 ${from + 1} 步接着练：${d.runs[from].focus}。` : '每一步都做到了，只差过关标准里的几条。下次先滑一趟，再对一遍。'}</p>
      </>
    );
    foot = (
      <>
        {home ? (
          <a class="go-main" href={link.go(home.id)} onClick={() => half.set(comeBack(s.value, today()))}>
            回去滑“{home.title}”
          </a>
        ) : whole ? (
          <a class="go-main" href={`${link.stage(d.stage)}#exam`}>
            对过关标准
          </a>
        ) : s.value.passed && next ? (
          <a class="go-main" href={link.drill(next.id)}>
            看下一个动作
          </a>
        ) : (
          <a class="go-main" href={link.drill(d.id)}>
            再看看动作
          </a>
        )}
        <a class="go-side" href={base.extra ? link.more(base.stage, base) : link.stage(base.stage)}>
          回到这一级
        </a>
        {!canSave.value && <p class="go-note">浏览器不让这个网站保存数据，这次的进度关掉页面就没了。</p>}
      </>
    );
  }

  return (
    <div class={`go go-${screen} ${three ? 'go-three' : ''} ${settling ? 'is-settling' : ''}`}>
      {screen !== 'ride' && (
        <header class="go-top">
          <a href={link.drill(base.id)} class="go-close" aria-label="结束，回到动作页">
            <Close size={28} />
          </a>
          {screen !== 'start' && screen !== 'end' && !only && (
            <div class="go-bar" aria-hidden="true">
              {steps.map((_, i) => (
                <i class={i < s.value.step || screen === 'pass' ? 'past' : i === s.value.step ? 'on' : ''} />
              ))}
            </div>
          )}
          {!['start', 'pass', 'end'].includes(screen) && at}
          {screen !== 'start' && (
            <button type="button" class="go-voice" aria-pressed={voice} aria-label="教练在耳边提醒" onClick={() => (voice ? quiet() : void listen(who))}>
              {voice ? <Sound size={28} /> : <Mute size={28} />}
            </button>
          )}
        </header>
      )}
      <div class="go-body">{body}</div>
      {foot && <div class="go-foot">{foot}</div>}
    </div>
  );
}
