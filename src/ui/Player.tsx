import { Signal, useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { beatAt, beatsOf, drillMotion, kindOf, mistakeMotion, runMotion } from '../content';
import type { Drill } from '../content';
import { clamp } from '../engine/math';
import type { Motion } from '../engine/motion';
import type { Pose, Side } from '../engine/pose';
import type { Overlay } from '../engine/scene';
import type { Part } from '../engine/skier';
import type { Stage, Tick, ViewName } from '../engine/stage';
import { NO_TUNING, Tuning } from '../engine/tuning';
import { t } from '../lang';
import { ROOT } from '../router';
import { Pause, Play } from './icons';
import { Slider } from './Slider';
import { traceTimeline } from './trace';
import { Viewer } from './Viewer';

/** 小人此刻该怎么演 */
export interface Look {
  view: ViewName;
  part?: Part | null;
  overlays?: Overlay[];
  /** 演第几步；不填 = 完整动作 */
  run?: number | null;
  /** 演示第几个错误；null = 正确动作 */
  wrong?: number | null;
  tuning?: Tuning;
  /** 钉在身体部位上的字 */
  pin?: string;
  tone?: 'right' | 'wrong';
  /** 画面下方的大字；不填则跟着动作念口令 */
  caption?: string;
}

/** 看某一步；wrong 为真时，演它最容易犯的那个错 */
export function runLook(d: Drill, i: number, wrong = false): Look {
  const { demo, stuck } = d.runs[i];
  if (wrong && stuck.see !== undefined) {
    const m = d.mistakes[stuck.see];
    return { view: m.view, part: m.part, overlays: d.overlays, wrong: stuck.see, pin: m.name, tone: 'wrong' };
  }
  return { run: i, view: demo?.view ?? d.view, overlays: demo?.overlays ?? d.overlays };
}

const VIEWS: [ViewName, string][] = [
  ['front', t('正面', 'Front')],
  ['quarter', t('斜侧', 'Angle')],
  ['side', t('侧面', 'Side')],
  ['back', t('背后', 'Back')],
  ['top', t('俯视', 'Top')],
];
const LEGEND: Record<Exclude<Overlay, 'load'>, string> = {
  facing: t('深色箭头：胸口\n橙色箭头：板头', 'Dark arrow: chest\nOrange arrow: ski tips'),
  com: t('橙线：重心落点', 'Orange line: balance'),
  edge: t('扇形：立刃角度', 'Fan: edge angle'),
  fall: t('虚线：滚落线', 'Dashed line: fall line'),
};
const SPEEDS = [1, 0.5, 0.25];
const W = 320;
const H = 56;

/** 连续弯从弯中开始放；单段动作从头放 */
export const startPhase = (d: Drill, run?: number | null) => (run == null ? d.start : undefined) ?? (kindOf(d, run) === 'turns' ? 0.22 : 0.04);

/** 相位 → 弯的哪一段 */
function partOfTurn(m: Motion, p: number): string {
  if (!m.bend) return `${Math.round(p * 100)}%`;
  const { i, q } = m.bend(p);
  const seg = q < 0.09 || q > 0.92 ? t('换弯', 'transition') : q < 0.38 ? t('入弯', 'start') : q < 0.62 ? t('弯中', 'middle') : t('出弯', 'finish');
  return `${m.bends! > 2 ? t(`第 ${i + 1} 个弯，`, `Turn ${i + 1}, `) : ''}${i % 2 ? t('右弯，', 'right turn, ') : t('左弯，', 'left turn, ')}${seg}`;
}

/** 力在哪只脚：[第一行叫什么, 第二行叫什么, 第一行是哪只脚] */
function feet(m: Motion, p: Pose, phase: number, byHill?: boolean): [string, string, Side] {
  if (m.bend && !byHill) return [t('外脚', 'Outside'), t('内脚', 'Inside'), m.bend(phase).i % 2 ? 'L' : 'R'];
  // 板子横过来时分山上、山下，顺着坡时分左右。只换名字，每只脚一直占着自己那一行，换脚时才看得出力过去了
  const across = Math.sin(p.yaw);
  const [up, down] = [t('山上脚', 'Uphill'), t('山下脚', 'Downhill')];
  return Math.abs(across) < Math.SQRT1_2 ? [t('左脚', 'Left'), t('右脚', 'Right'), 'L'] : across > 0 ? [up, down, 'L'] : [down, up, 'L'];
}

interface Props {
  drill: Drill;
  look: Look;
  playing: Signal<boolean>;
  /** 停在某个相位（用于摆姿势），改变时跳过去 */
  freeze?: number | null;
  /** 手机上只留播放、进度和慢放，把地方让给下面的文字 */
  slim?: boolean;
  /** 错的、对的可以来回换着看 */
  onWrong?: (on: boolean) => void;
  children?: ComponentChildren;
}

export function Player({ drill, look, playing, freeze = null, slim = false, onWrong, children }: Props) {
  const stage = useRef<Stage | null>(null);
  const shown = useRef<Motion | null>(null);
  const dot = useRef<HTMLSpanElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  /** 小人还没来，人就拖了进度：记着拖到哪，来了从那里开始 */
  const asked = useRef<number | null>(null);
  const range = () => rail.current?.querySelector('input');
  const pin = useRef<HTMLDivElement>(null);
  const leader = useRef<SVGSVGElement>(null);
  const gauge = useRef<HTMLDivElement>(null);

  // 路线也错了的，整段换过去演；其余的错误叠在正确动作上，在同一个位置比
  const bad = look.wrong == null ? null : mistakeMotion(drill, look.wrong);
  const reroute = bad && drill.mistakes[look.wrong!].reroute;
  const motion = reroute ? bad : look.run == null ? drillMotion(drill) : runMotion(drill, look.run);
  const start = startPhase(drill, look.run);
  const line = useMemo(() => traceTimeline(motion, { w: W, h: H }), [motion]);
  const beats = useMemo(() => beatsOf(drill, look.run), [drill, look.run]);
  const view = useSignal<ViewName | null>(look.view);
  const speed = useSignal(0);
  const beat = useSignal(beatAt(beats, start));
  const marks = look.overlays ?? [];
  /** 小人来了没有。没来时只有一张静态图，摆的总是对的姿势，不能标“错的” */
  const here = useSignal(false);
  const signs = look.pin && (here.value || !look.tone);

  // 系统要求减弱动态效果时不自动播放
  useEffect(() => {
    if (freeze === null) playing.value = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const apply = (s: Stage) => {
    if (shown.current !== motion) {
      // 对比的时候，从同一刻接着演
      const now = look.tone && shown.current ? s.phase : start;
      shown.current = motion;
      s.setMotion(motion, { run: drill.terrain.run, phase: freeze ?? now, reach: drill.reach });
    }
    // 下面留给字幕；俯视看朝向时再多留一点，箭头才不会出画面。小屏上“错的、对的”也在下面，比字幕高，再让开一点，板头才露得出来
    const box = pin.current?.parentElement;
    const under = onWrong && box && box.offsetTop > box.offsetHeight;
    s.setShift(0, look.view === 'top' && marks.includes('facing') ? 0.16 : under ? 0.1 : 0.07);
    s.setOverlays(marks);
    s.setTuning(look.tuning ?? NO_TUNING);
    s.setWrong(reroute ? null : bad);
    // 错误多半是整个人的姿势，镜头少推一点；两膝靠拢这种要凑近才看得出
    s.setFocus(look.part ?? null, look.tone && look.part !== 'knees' ? 0.3 : 1);
  };

  useEffect(() => {
    asked.current = null;
  }, [motion]);
  useEffect(() => {
    if (stage.current) apply(stage.current);
    // 小人没来或者停着，没有人报演到哪了，换了步子大字自己跟上
    beat.value = beatAt(beats, stage.current?.phase ?? asked.current ?? start);
  }, [motion, beats, look.part, look.wrong, look.tone, look.tuning, look.view, marks.join(), here.value]);
  // 和文字在同一帧里更新，按钮不会慢半拍
  useLayoutEffect(() => {
    view.value = look.view;
    stage.current?.setView(look.view);
  }, [look.view, look.part, look.wrong, motion]);
  useEffect(() => {
    if (freeze !== null) stage.current?.seek(freeze);
  }, [freeze]);

  /** 读屏念的进度：弯的哪一段，加上这时的大字 */
  const spoken = (p: number) => `${partOfTurn(motion, p)}${t('：', ': ')}${beatAt(beats, p)}`;

  const place = (phase: number) => {
    if (!dot.current) return;
    dot.current.style.left = `${phase * 100}%`;
    dot.current.style.top = `${(line.at(phase) / H) * 100}%`;
  };
  const onTick = ({ phase, pose, anchor }: Tick) => {
    place(phase);
    const at = range();
    if (at) {
      at.value = String(Math.round(phase * 1000));
      // 停着的时候大字没换，页面不会重画，念的位置要自己改
      if (!playing.peek()) at.setAttribute('aria-valuetext', spoken(phase));
    }
    const b = beatAt(beats, phase);
    if (b !== beat.peek()) beat.value = b;
    if (gauge.current) {
      const [first, second, side] = feet(motion, pose, phase, drill.byHill);
      const { loadR, liftL, liftR } = pose.ch;
      const rows = [
        [first, side],
        [second, side === 'L' ? 'R' : 'L'],
      ] as const;
      rows.forEach(([name, foot], i) => {
        const row = gauge.current!.children[i] as HTMLElement;
        const lift = foot === 'L' ? liftL : liftR;
        if (row.firstElementChild!.textContent !== name) row.firstElementChild!.textContent = name;
        row.style.setProperty('--load', (foot === 'R' ? loadR : 1 - loadR).toFixed(3));
        row.classList.toggle('off', lift > 0.03);
      });
    }
    // 标签不动，线头跟着身体走。线从标签离身体最近的地方出发，标签放在哪个角都不会从字上穿过去
    const [a, svg] = [pin.current, leader.current];
    if (!svg) return;
    svg.style.display = a && anchor.on ? '' : 'none';
    if (a && anchor.on) {
      const [ln, end] = svg.children;
      const box = a.parentElement!;
      const [x, y] = [box.offsetLeft + a.offsetLeft, box.offsetTop + a.offsetTop];
      ln.setAttribute('x1', clamp(anchor.x, x, x + a.offsetWidth).toFixed(1));
      ln.setAttribute('y1', clamp(anchor.y, y, y + a.offsetHeight).toFixed(1));
      ln.setAttribute('x2', anchor.x.toFixed(1));
      ln.setAttribute('y2', anchor.y.toFixed(1));
      end.setAttribute('cx', anchor.x.toFixed(1));
      end.setAttribute('cy', anchor.y.toFixed(1));
    }
  };

  const caption = look.caption ?? (look.pin ? '' : beat.value);
  const pace = speed.value === 0 ? t('慢放', 'Slow-mo') : `${SPEEDS[speed.value]}×`;
  const legend = marks.flatMap((o) => (o === 'load' ? [] : [LEGEND[o]])).join('\n');
  const what = look.wrong != null && here.value ? t(`，常见错误“${drill.mistakes[look.wrong].name}”`, `, common mistake “${drill.mistakes[look.wrong].name}”`) : look.run != null ? t(`，${drill.runs[look.run].focus}`, `, ${drill.runs[look.run].focus}`) : '';

  return (
    <div class={`player ${slim ? 'is-slim' : ''}`}>
      <Viewer
        label={t(`3D 小人演示：${drill.title}${what}`, `3D skier demo: ${drill.title}${what}`)}
        poster={`${ROOT}posters/${drill.id}.webp`}
        playing={playing.value}
        still={look.tone && t('图上是对的样子。', 'The picture shows it done right. ')}
        onReady={(on) => (here.value = on)}
        onStage={(s) => {
          stage.current = s;
          shown.current = null;
          s.setSpeed(SPEEDS[speed.value]);
          apply(s);
          s.setView(look.view);
          if (asked.current !== null) s.seek(asked.current);
          asked.current = null;
        }}
        onTick={onTick}
        onOrbit={() => {
          if (view.peek()) view.value = null;
        }}
      >
        <svg class="leader" ref={leader} aria-hidden="true" style={{ display: 'none' }}>
          <line />
          <circle r="6" />
        </svg>
        {children}
        {signs && (
          <div class={`signs ${onWrong ? 'signs-both' : ''}`}>
            {onWrong && (
              <div class="compare" role="group" aria-label={t('对比', 'Compare')}>
                <button type="button" aria-pressed={look.tone === 'wrong'} onClick={() => onWrong(true)}>
                  {t('错的', 'Wrong')}
                </button>
                <button type="button" aria-pressed={look.tone !== 'wrong'} onClick={() => onWrong(false)}>
                  {t('对的', 'Right')}
                </button>
              </div>
            )}
            <div class={`pin ${look.tone === 'wrong' ? 'pin-wrong' : ''}`} ref={pin} aria-hidden="true">
              {look.pin}
            </div>
          </div>
        )}
        {caption && <p class="caption">{caption}</p>}
        {(legend || marks.includes('load')) && (
          <div class={`legend ${signs && marks.includes('load') ? 'low' : ''}`}>
            {marks.includes('load') && (
              <div class="gauge" aria-hidden="true" style={{ '--up': t("'离地'", "'Lifted'") }}>
                <span class="gauge-name">{t('力踩在哪', 'Force on each foot')}</span>
                <div ref={gauge}>
                  <p>
                    <span>{t('外脚', 'Outside')}</span>
                    <i />
                  </p>
                  <p>
                    <span>{t('内脚', 'Inside')}</span>
                    <i />
                  </p>
                </div>
              </div>
            )}
            {legend && <p>{legend}</p>}
          </div>
        )}
      </Viewer>

      <div class="controls">
        <button type="button" class="play" onClick={() => (playing.value = !playing.value)} aria-label={playing.value ? t('停住', 'Pause') : t('播放', 'Play')}>
          {playing.value ? <Pause /> : <Play />}
        </button>
        <div class="rail" ref={rail}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            {line.paths.map((d) => (
              <path d={d} />
            ))}
          </svg>
          <span class="dot" ref={dot} style={{ left: `${start * 100}%`, top: `${(line.at(start) / H) * 100}%` }} />
          <Slider
            min={0}
            max={1000}
            step={5}
            defaultValue={start * 1000}
            aria-label={t('动作进度', 'Timeline')}
            aria-valuetext={spoken(Number(range()?.value ?? start * 1000) / 1000)}
            onTo={(to) => {
              playing.value = false;
              if (stage.current) {
                stage.current.pause(); // 立刻停，不等下一次渲染
                stage.current.seek(to / 1000);
              } else {
                asked.current = to / 1000;
                place(asked.current);
                beat.value = beatAt(beats, asked.current);
              }
              range()!.setAttribute('aria-valuetext', spoken(to / 1000));
            }}
          />
        </div>
        <div class="views" role="group" aria-label={t('视角', 'View')}>
          {VIEWS.map(([id, name]) => (
            <button
              type="button"
              key={id}
              aria-pressed={view.value === id}
              onClick={() => {
                view.value = id;
                stage.current?.setView(id);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          type="button"
          class="speed"
          aria-label={t(`${pace}，点一下换播放速度`, `${pace}, tap to change the speed`)}
          onClick={() => {
            speed.value = (speed.value + 1) % SPEEDS.length;
            stage.current?.setSpeed(SPEEDS[speed.value]);
          }}
        >
          {pace}
        </button>
      </div>
    </div>
  );
}
