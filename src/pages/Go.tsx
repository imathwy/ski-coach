import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { ALL, STAGES, drillById, drillIn, drillsOf, easierThan, nextOf, stageOf } from '../content';
import type { Drill } from '../content';
import { stepBack } from '../content/easier';
import { EN, t } from '../lang';
import { link } from '../router';
import { Lit, buzz, canSpeak, canStayLit, hush, inApp, keepAwake, openPlayer, play } from '../session/device';
import { Coach, atHand, coach, load, stock, turns } from '../session/voice';
import { Action, Session, comeBack, detour, half, reduce, restore, startSession, stepsOf } from '../session/session';
import { WHO, Who, canSave, countPassed, logSession, openRun, progress, saveProgress, statusOf, today } from '../store/progress';
import { Check, Close, Mute, Sound, Warn } from '../ui/icons';
import { RunLabel, TraceMark } from '../ui/marks';
import { Zh, perLine } from '../ui/Zh';

/** 声音存好以前怎么办。手机自己会不会念，没试过的不许诺 */
const meanwhile = () => {
  const own = canSpeak();
  if (own) return t('存好以前，用手机自己的声音念。', 'Until it’s saved, your phone’s own voice reads the tips.');
  return own === false ? t('存好以前不会念。', 'Until it’s saved, you won’t hear any tips.') : '';
};

/** 提醒里点名叫人先看的动作，名字点得开 */
const Named = ({ text }: { text: string }) => {
  const other = drillIn(text);
  if (!other) return <>{text}</>;
  const name = `“${other.title}”`;
  const [before, after] = text.split(name);
  return (
    <>
      {before}
      <a href={link.drill(other.id)}>{name}</a>
      {after}
    </>
  );
};

/** 先练“平地滑行”第 3 步：一行放不下，就在引号后面折，“第 3 步”不拆开 */
const Whole = ({ children }: { children: string }) => {
  const at = EN ? 0 : children.indexOf('”') + 1;
  return at && at < children.length ? (
    <span>
      {children.slice(0, at)}
      <wbr />
      <span class="nowrap">{children.slice(at)}</span>
    </span>
  ) : (
    <span>{children}</span>
  );
};

/** 要先存好声音的练习：这一级的，再是上一级、下一级的。省流量的只存这一级 */
function nearby(d: Drill): Drill[] {
  const i = STAGES.findIndex((s) => s.id === d.stage);
  const thrifty = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  return (thrifty ? [i] : [i, i + 1, i - 1]).flatMap((n) => (STAGES[n] ? drillsOf(STAGES[n].id) : []));
}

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
    const timer = setTimeout(() => (settled.value = screen), SETTLE);
    return () => clearTimeout(timer);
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
  /** 屏幕能不能一直亮着 */
  const lit = useSignal<Lit>('on');
  /** 教练念不念得出来 */
  const now = useSignal<Coach>('on');
  /** 这次要滑的，声音在不在手边：在；正在下；没下来 */
  const kept = useSignal<'yes' | 'wait' | 'no'>('yes');
  /** 在别的 App 里打开的 */
  const app = useSignal(false);
  /** 点过几次“接着念” */
  const calls = useSignal(0);
  const title = useRef<HTMLHeadingElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const warm = s.value.warm ? (drillById(s.value.warm) ?? null) : null;
  const steps = useMemo(() => stepsOf(d, warm), [d, warm]);
  const step = steps[s.value.step];
  const { voice = false, who = WHO } = progress.value;
  const { screen } = s.value;
  const settling = useSettling(`${screen} ${s.value.step}`);

  // 进来时：同一天练到一半的，接着上次；否则重新开始
  useEffect(() => {
    const day = today();
    const old = restore(half.get(), d, day);
    s.value = old ?? startSession(d, warmFor(d), day);
    resumed.value = !!old && old.screen !== 'start';
    if (!canStayLit()) lit.value = 'off';
    app.value = inApp();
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
    // 退过来练的，练完那一屏也留着：手机把页面关了，回去的路还在
    half.set(next.screen === 'end' && !next.after ? null : next);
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
  const full = step.kind === 'run' ? d.runs[step.index].dose : t('1 趟', '1 run');
  /** 平地上做的，不论趟。英文里横着滑过去的一趟叫 crossing */
  const rides = t(/趟/, /\b(run|crossing)s?\b/).test(full);
  const dose = watch && rides ? t('1 趟', full.includes('crossing') ? '1 crossing' : '1 run') : full;
  const say = step.kind === 'run' ? d.runs[step.index].focus : step.kind === 'warm' ? step.drill.cues[0].say : d.cues[0].say;

  /** 念哪个练习的、第几步的，先念哪一句：没做到再滑的先说怎么改，说不准的先提醒感觉 */
  const said = step.kind === 'warm' ? step.drill.id : d.id;
  const part = step.kind === 'run' ? step.index : null;
  const first = watch ? 1 : s.value.mistake === 'run' ? 2 : 0;
  // 屏幕一直亮着才念得出来。不用念的时候随它熄，锁了屏回来还在这里
  useEffect(() => {
    if (screen !== 'ride' || !voice) return;
    const release = keepAwake((x) => (lit.value = x));
    const stop = coach(who, said, turns(part, first), (x) => (now.value = x));
    return () => {
      stop();
      release();
      // 这一趟的“点一下”不留到下一趟：下一趟出发时，手指又点过了
      now.value = 'on';
      if (lit.peek() === 'tap') lit.value = 'on';
    };
  }, [screen, voice, who, said, part, first, calls.value]);

  // 出发以前就看好：声音还没存下来的，在开始页说清楚
  useEffect(() => {
    if (voice && (screen === 'start' || screen === 'ready')) return atHand(who, said, (x) => (kept.value = x ? 'yes' : 'no'));
  }, [screen, voice, who, said]);

  // 要念的先下载好，山上不一定有信号：先是这次要滑的，再是做不到时退回去的那个，然后是附近的练习
  useEffect(() => {
    if (!voice) return;
    void stock(who, [...new Set([d, warm ?? d, easierThan(d)?.drill ?? d, ...nearby(d)].map((x) => x.id))]);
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
  /** 开声音、换声音，当场念一句听听。自己选的才记下来：没选过的，中文、英文各用各的 */
  const listen = async (pick?: Who) => {
    const chosen = pick ?? who;
    openPlayer();
    saveProgress({ ...progress.peek(), voice: true, ...(pick && { who: pick }) });
    kept.value = 'wait';
    /** 下载的这会儿，人可能已经走了、出发了，或者改了主意 */
    const mine = () => here.current && s.peek().screen !== 'ride' && progress.peek().voice && (progress.peek().who ?? WHO) === chosen;
    try {
      const [line] = await load(chosen, d.id);
      if (mine()) await play(line);
      if (mine()) kept.value = 'yes';
    } catch (e) {
      // 念到一半换了另一个声音，不算没放出来
      if (!mine()) return;
      kept.value = (e as Error).name === 'AbortError' ? 'yes' : 'no';
      // 没下来要说的话长，别让底下的“开始”盖着
      if (kept.value === 'no') requestAnimationFrame(() => picker.current?.scrollIntoView({ block: 'center' }));
    }
  };
  const quiet = () => {
    hush();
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
  /** big：滑的时候要记住的那一句，按字数放到最大。英文的改法常常很长，小屏上字要小一号 */
  const H = ({ children, big }: { children: string; big?: boolean }) => (
    <h1 ref={title} tabIndex={-1} class={big ? 'big' : EN && children.length > 60 ? 'long' : ''} style={big ? { '--per': perLine(children) } : undefined}>
      <Zh>{children}</Zh>
    </h1>
  );
  const at = (
    <p class="go-at">
      {only && t(`“${d.title}”`, `“${d.title},” `)}
      {step.kind === 'warm' ? t('热身', 'Warm-up') : step.kind === 'free' ? t('最后一趟', 'Last run') : t(`第 ${runNo} 步`, `${only ? 'step' : 'Step'} ${runNo}`)}
      {runNo > 0 && !only && <span class="go-of">{t(`，共 ${d.runs.length} 步`, ` of ${d.runs.length}`)}</span>}
      {screen === 'ride' && t('，正在滑', ', skiing')}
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
  /** 自查的这一条，看雪上的痕迹就知道 */
  const traced = step.kind === 'run' && t(/痕|线|印|刷/, /track|\blines?\b|skid|smear|\barcs?\b|look back/i).test(d.runs[step.index].check);
  /** 说不准，雪上又看不出来：得再滑一趟 */
  const redo = screen === 'unsure' && !traced;

  if (screen === 'start') {
    const from = openRun(progress.value, d);
    /** 每一步都做到了，只差过关标准：滑最后一趟就去对 */
    const last = from < 0 && statusOf(progress.value, d.id) === 'doing';
    body = (
      <>
        <H>{d.title}</H>
        <p class="lead">{t(`${d.runs.length} 步，最后连起来滑一趟。先停下来，再拿出手机。`, `${d.runs.length} steps, then one full run. Stop first, then take out your phone.`)}</p>
        {home && !only && <p class="go-back">{t(`练完这个，再回去滑“${home.title}”。`, `Do this one first, then go back to “${home.title}.”`)}</p>}
        <p class="go-where">
          <RunLabel run={d.terrain.run} note={d.terrain.note} />
        </p>
        <p class="go-warn">
          <Warn size={24} />
          <span>
            <Named text={d.caution ?? t('停在雪道边上，上面的人看得到你，再拿出手机。', 'Stop at the side of the trail, where people above can see you.')} />
          </span>
        </p>
        {app.value && (
          <p class="go-warn">
            <Warn size={24} />
            <span>{t('现在是在 App 里打开的，没信号多半打不开。点右上角的菜单，选“在浏览器打开”。', 'You opened this inside an app, so it may not open without a signal. Open the menu and choose “Open in browser.”')}</span>
          </p>
        )}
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
          <input
            type="checkbox"
            checked={voice}
            onChange={(e) => {
              if (!e.currentTarget.checked) return quiet();
              void listen();
              // 选声音的按钮刚冒出来，多半被底下的“开始”盖着
              requestAnimationFrame(() => picker.current?.scrollIntoView({ block: 'center' }));
            }}
          />
          <span>
            <b>{t('教练在耳边提醒', 'Coach in your ear')}</b>
            {t('滑的时候每 20 秒说一句。', 'A short tip every 20 seconds while you ski. ')}
            {lit.value === 'off'
              ? t('这台手机的屏幕会自己熄，先把自动锁屏调长。一锁屏就不念了。', 'This phone’s screen will turn off by itself, so set auto-lock to a longer time first. When the screen locks, the coach stops. ')
              : t('屏幕会一直亮着，别锁它，一锁屏就不念了。', 'The screen stays on. Don’t lock it, or the coach stops. ')}
            {t('会打断别的 App 放的音乐。用外放或只戴一边耳机，留一只耳朵听周围。', 'It interrupts music from other apps. Use the speaker or just one earbud, so you can still hear what’s around you.')}
          </span>
        </label>
        {voice && (
          <div class="go-who" ref={picker} role="group" aria-label={t('用谁的声音', 'Choose a voice')}>
            {(['f', 'm'] as const).map((w) => (
              <button type="button" aria-pressed={w === who} onClick={() => void listen(w)}>
                <Sound size={24} />
                {w === 'f' ? t('女声', 'Female voice') : t('男声', 'Male voice')}
              </button>
            ))}
            <p role="status">
              {kept.value === 'no'
                ? t('声音还没存下来，多半是没信号。过一会儿再点上面试试。', 'The voice isn’t saved yet. You may have no signal. Tap a voice to try again later. ') + meanwhile()
                : kept.value === 'wait'
                  ? t('正在下载声音。', 'Loading the voice.')
                  : t('点一下，听听看。声音是电脑合成的。', 'Tap to hear a sample. The voices are computer-generated.')}
            </p>
          </div>
        )}
      </>
    );
    foot = (
      <>
        {(from > 0 || last) && (
          <button type="button" class="go-main" onClick={() => begin(last ? d.runs.length : from)}>
            {last ? t('滑最后一趟，再对标准', 'Last run, then checklist') : t(`从第 ${from + 1} 步接着练`, `Continue from step ${from + 1}`)}
          </button>
        )}
        <button type="button" class={from > 0 || last ? 'go-side' : 'go-main'} onClick={() => begin(0)}>
          {from > 0 || last ? t('从头来', 'Start over') : t('开始', 'Start')}
        </button>
      </>
    );
  } else if (screen === 'ready') {
    const r = step.kind === 'run' ? d.runs[step.index] : null;
    const fix = why()?.fix;
    body = (
      <>
        <H big>{say}</H>
        {only ? (
          <p class="go-back">
            {runNo <= s.value.only!
              ? t(`从这一步练到第 ${s.value.only! + 1} 步，再回去滑“${only.title}”。`, `Work from here up to step ${s.value.only! + 1}, then go back to “${only.title}.”`)
              : t(`只练这一步，做到了就回去滑“${only.title}”。`, `Just this step. Once you’ve got it, go back to “${only.title}.”`)}
          </p>
        ) : (
          resumed.value && <p class="go-back">{t('接着刚才的地方。', 'Picking up where you left off.')}</p>
        )}
        {watch ? (
          <p class="lead">
            <b>{t('这一次只盯一条', 'Just watch one thing this time')}</b>
            {watch}
          </p>
        ) : fix ? (
          // 重滑这一步：怎么做已经看过了，只留改法
          <p class="lead">
            <b>{t('记住改法', 'Remember the fix')}</b>
            {fix}
          </p>
        ) : (
          <p class="lead">
            {r
              ? r.how
              : step.kind === 'warm'
                ? t(`先滑“${step.drill.title}”找找感觉，顺便看看今天的雪是硬是软。`, `Warm up with “${step.drill.title}” to get the feel, and notice if the snow is hard or soft today.`)
                : t('整个动作连起来，从头到尾滑一趟，只想着这一句。', 'Now put it all together. Do the whole drill, start to finish, with just this one thought.')}
          </p>
        )}
        <p class="go-dose">{dose}</p>
        {voice && kept.value === 'no' && canSpeak() === false && <p class="go-back">{t('声音没存下来，教练这次不会念。', 'No saved voice, so the coach won’t talk this time.')}</p>}
      </>
    );
    foot = (
      <>
        <button type="button" class="go-main" onClick={() => act({ t: 'ride' })}>
          {t('收好手机，开始滑', 'Phone away, go')}
        </button>
        {three && (
          <button type="button" class="go-side go-prev" onClick={() => act({ t: 'back' })}>
            {t('上一步', 'Back')}
          </button>
        )}
        <button type="button" class="go-side" onClick={() => act({ t: 'next' })}>
          {t('跳过', 'Skip')}
        </button>
      </>
    );
  } else if (screen === 'ride') {
    /** 页面重新打开过：手机要手指再点一下，才肯出声、才肯让屏幕一直亮着 */
    const tap = now.value === 'tap' || lit.value === 'tap';
    body = (
      <>
        <H big>{say}</H>
        <p class="go-dose">{dose}</p>
        {voice && tap ? (
          <button type="button" class="go-text" onClick={() => calls.value++}>
            {t('点一下这里，教练才能一直念', 'Tap here to keep the coach going')}
          </button>
        ) : (
          at
        )}
        {voice && !tap && (
          <p class="go-lit">
            {now.value === 'silent'
              ? t('声音没存下来，教练念不了', 'No saved voice, so the coach can’t talk')
              : lit.value === 'off'
                ? t('屏幕会自己熄，熄了就不念了', 'Your screen will turn off, and then the coach stops')
                : t('别锁屏，锁了就不念了', 'Don’t lock the screen, or the coach stops')}
          </p>
        )}
      </>
    );
    foot = <HoldButton onDone={() => act({ t: 'stop' })}>{step.kind === 'run' ? t('都滑完了，按住一秒', 'All done? Press and hold') : t('滑完了，按住一秒', 'Done? Press and hold')}</HoldButton>;
  } else if (screen === 'check' || screen === 'unsure') {
    const { check, trace = d.trace } = d.runs[runNo - 1];
    body =
      screen === 'check' ? (
        <H>{check}</H>
      ) : (
        <>
          <H>{traced ? t('回头看看你的雪痕', 'Look back at your tracks') : rides ? t('再滑一趟，只盯这一条', 'One more run. Watch just this:') : t('再做一次，只盯这一条', 'Do it again. Watch just this:')}</H>
          <p class="lead">{check}</p>
          {traced && (
            <div class="go-trace">
              <TraceMark drill={d} run={runNo - 1} size={132} />
              <p>{trace}</p>
            </div>
          )}
          <p class="go-note">
            {rides
              ? t('自己看不出来，就请同伴站在山下，录一段正面的视频。', 'Can’t tell? Have a friend stand below and film you from the front.')
              : t('自己看不出来，就请同伴在旁边看着，录一段视频。', 'Can’t tell? Have a friend stand next to you and film it.')}
          </p>
          <button type="button" class="go-text" onClick={() => act({ t: 'answer', a: 'u' })}>
            {t('还是说不准，先往下练', 'Still not sure, move on')}
          </button>
        </>
      );
    // 不少题是“有没有……”的反问，光写“做到了”，累的时候容易答反
    const answers = (
      <>
        <button type="button" class={redo ? 'go-side' : 'go-main'} onClick={() => act({ t: 'answer', a: 'y' })}>
          {t('对，做到了', 'Yes, I did it')}
        </button>
        <button type="button" class={redo ? 'go-side' : 'go-main go-no'} onClick={() => act({ t: 'answer', a: 'n' })}>
          {t('没做到', 'Not yet')}
        </button>
      </>
    );
    const again = (
      <button type="button" class={redo ? 'go-main' : 'go-side'} onClick={() => act({ t: 'again' })}>
        {t('再滑这一步', 'Do this step again')}
      </button>
    );
    foot = redo ? (
      <>
        {again}
        {answers}
      </>
    ) : (
      <>
        {answers}
        {screen === 'unsure' ? (
          again
        ) : (
          <button type="button" class="go-side" onClick={() => act({ t: 'answer', a: 'u' })}>
            {t('说不准', 'Not sure')}
          </button>
        )}
      </>
    );
  } else if (screen === 'which') {
    body = (
      <>
        <H>{t('更像哪一种？', 'Which sounds like you?')}</H>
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
              <strong>{t('都不像', 'None of these')}</strong>
              {t('说不上来，就是没做到。', 'Can’t say why. It just didn’t work.')}
            </button>
          </li>
        </ul>
      </>
    );
  } else if (screen === 'fix') {
    const w = why();
    /** 退到第几步（从 1 数）。多半是上一步；上一步反而更难的，退得更远；0 是没得退 */
    const prev = stepBack(d.id, runNo);
    /** 连着两次没做到，先劝退一步：同一个练习的上一步，或者更简单的那个练习。整条路线的第一步没得退 */
    const easier = easierThan(d);
    const tired = s.value.misses >= 2 && (runNo > 1 ? prev > 0 : !!easier);
    /** 改法就是先去练另一个动作 */
    const other = w && drillIn(w.fix);
    body = (
      <>
        <H>{w ? w.fix : rides ? t('换一段更缓的坡，速度放慢，再滑一次。', 'Find a gentler slope, slow down, and ski it again.') : t('动作放小、放慢，再来一遍。', 'Make it smaller and slower, then try again.')}</H>
        <p class="lead">{w ? t(`多半是这样：${w.why}`, `Most likely: ${w.why}`) : t('说不出原因也没关系。先慢下来，让动作有时间做完。', 'It’s fine if you can’t say why. Slow down first, so the move has time to finish.')}</p>
        {tired && (
          <p class="go-note">
            <b>{t('连着两次没做到，退一步反而更快。', 'Two misses? Stepping back is faster. ')}</b>
            {t('退回去做顺了，再回来滑这一步。', 'Get that smooth, then come back.')}
          </p>
        )}
        <p class="go-links">
          {w && (
            <button type="button" class="go-text" onClick={() => act({ t: 'other' })}>
              {t('不像我的情况', 'That’s not it')}
            </button>
          )}
          {(tired || other) && (
            <button type="button" class="go-text" onClick={() => act({ t: 'next' })}>
              {t('先往下练', 'Move on')}
            </button>
          )}
        </p>
      </>
    );
    const again = (
      <button type="button" class={tired || other ? 'go-side' : 'go-main'} onClick={() => act({ t: 'again' })}>
        {t('再滑这一步', 'Do this step again')}
      </button>
    );
    foot = other ? (
      <>
        <a class="go-main" href={link.go(other.id)} onClick={leave(other)}>
          {t(`去滑“${other.title}”`, `Go to “${other.title}”`)}
        </a>
        {again}
      </>
    ) : !tired ? (
      <>
        {again}
        <button type="button" class="go-side" onClick={() => act({ t: 'next' })}>
          {t('先往下练', 'Move on')}
        </button>
      </>
    ) : runNo > 1 ? (
      <>
        <button type="button" class="go-main" onClick={() => act({ t: 'back', to: prev - 1 })}>
          {t(`退回第 ${prev} 步`, `Back to step ${prev}`)}
        </button>
        {again}
      </>
    ) : (
      <>
        {easier && (
          <a class="go-main" href={link.go(easier.drill.id)} onClick={leave(easier.drill, easier.run)}>
            <Whole>{t(`先练${easier.name}`, `Go to ${easier.name}`)}</Whole>
          </a>
        )}
        {again}
      </>
    );
  } else if (screen === 'pass') {
    const all = s.value.ticks.every(Boolean);
    body = (
      <>
        <H>{t('这几条，今天都做到了吗？', 'Got all of these today?')}</H>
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
        {all ? t('过关', 'Mark as passed') : t('先到这里，下次接着练', 'Finish for today')}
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
        <H>{s.value.answers[s.value.only!] === 'y' ? t('做到了，回去吧', 'Got it. Now go back') : t('先回去试试', 'Go back and try it')}</H>
        <p class="lead">{t(`带着“${d.runs[s.value.only!].focus}”的感觉，回去滑“${only.title}”。`, `Keep the feel of “${d.runs[s.value.only!].focus}” and go back to “${only.title}.”`)}</p>
      </>
    ) : s.value.passed ? (
      <>
        <Check class="go-done" size={96} />
        <H>{t('过关了', 'You passed')}</H>
        <p class="lead">
          {home
            ? t(`现在回去滑“${home.title}”，应该顺一些。`, `Now go back to “${home.title}.” It should feel easier.`)
            : whole
              ? t(`${level.name}这一级的 ${all} 个练习都过了。对一遍这一级的过关标准，再往上走。`, `You’ve passed all ${all} drills in level ${level.no}, ${level.name}. Go through the level’s pass checklist, then move up.`)
              : next
                ? t(`下一个练“${next.title}”：${next.goal}`, `Next up: “${next.title}.” ${next.goal}`)
                : t('回头挑一个最弱的，再练一遍。', 'Go back to your weakest drill and do it again.')}
        </p>
      </>
    ) : (
      <>
        <H>{t('今天先到这里', 'That’s it for today')}</H>
        <p class="lead">
          {from >= 0
            ? t(`下次从第 ${from + 1} 步接着练：${d.runs[from].focus}。`, `Next time, start from step ${from + 1}: ${d.runs[from].focus}.`)
            : t('每一步都做到了，只差过关标准里的几条。下次先滑一趟，再对一遍。', 'You’ve got every step. Only a few items on the pass checklist are left. Next time, ski one run, then go through it again.')}
        </p>
      </>
    );
    foot = (
      <>
        {home ? (
          <a class="go-main" href={link.go(home.id)} onClick={() => half.set(comeBack(s.value, today()))}>
            {t(`回去滑“${home.title}”`, `Back to “${home.title}”`)}
          </a>
        ) : whole ? (
          <a class="go-main" href={`${link.stage(d.stage)}#exam`}>
            {t('对过关标准', 'Open the checklist')}
          </a>
        ) : s.value.passed && next ? (
          <a class="go-main" href={link.drill(next.id)}>
            {t('看下一个动作', 'See the next drill')}
          </a>
        ) : (
          <a class="go-main" href={link.drill(d.id)}>
            {t('再看看动作', 'See the drill again')}
          </a>
        )}
        <a class="go-side" href={base.extra ? link.more(base.stage, base) : link.stage(base.stage)}>
          {t('回到这一级', 'Back to the level')}
        </a>
        {!canSave.value && <p class="go-note">{t('浏览器不让这个网站保存数据，这次的进度关掉页面就没了。', 'This browser won’t let the site save data. Close the page and this session’s progress is gone.')}</p>}
      </>
    );
  }

  return (
    <div class={`go go-${screen} ${three ? 'go-three' : ''} ${redo ? 'go-redo' : ''} ${settling ? 'is-settling' : ''}`}>
      {screen !== 'ride' && (
        <header class="go-top">
          <a href={link.drill(base.id)} class="go-close" aria-label={t('关掉，回到动作页', 'Close and go to the drill page')}>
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
            <button type="button" class="go-voice" aria-pressed={voice} aria-label={t('教练在耳边提醒', 'Coach in your ear')} onClick={() => (voice ? quiet() : void listen())}>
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
