import { Signal, useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useLayoutEffect } from 'preact/hooks';
import { beatAt, drillMotion, mistakeMotion } from '../content';
import type { Drill } from '../content';
import type { Overlay } from '../engine/scene';
import type { Part } from '../engine/skier';
import type { Stage, Tick, ViewName } from '../engine/stage';
import { NO_TUNING, Tuning } from '../engine/tuning';
import { BASE } from '../router';
import { Pause, Play } from './icons';
import { traceTimeline } from './trace';
import { Viewer } from './Viewer';

/** 小人此刻该怎么演 */
export interface Look {
  view: ViewName;
  part?: Part | null;
  overlays?: Overlay[];
  /** 演示第几个错误；null = 正确动作 */
  wrong?: number | null;
  tuning?: Tuning;
  /** 钉在身体部位上的字 */
  pin?: string;
  tone?: 'right' | 'wrong';
  /** 画面下方的大字；不填则跟着动作念口令 */
  caption?: string;
}

const VIEWS: [ViewName, string][] = [
  ['front', '正面'],
  ['quarter', '斜侧'],
  ['side', '侧面'],
  ['back', '背后'],
  ['top', '俯视'],
];
const LEGEND: Record<Overlay, string> = {
  facing: '深色箭头：胸口\n橙色箭头：板头',
  com: '竖线：重心落点',
  edge: '扇形：立刃角度',
  fall: '虚线：滚落线',
  load: '橙色条：力踩在哪只脚',
};
const SPEEDS = [1, 0.5, 0.25];
const W = 320;
const H = 56;

/** 连续弯从弯中开始放；单段动作从头放 */
export const startPhase = (d: Drill) => (d.motion.kind === 'turns' ? 0.22 : 0.04);

/** 相位 → 弯的哪一段 */
function partOfTurn(d: Drill, p: number): string {
  if (d.motion.kind !== 'turns') return `${Math.round(p * 100)}%`;
  const q = (p * 2) % 1;
  const seg = q < 0.09 || q > 0.92 ? '换弯' : q < 0.38 ? '入弯' : q < 0.62 ? '弯中' : '出弯';
  return `${p < 0.5 ? '左弯' : '右弯'}，${seg}`;
}

interface Props {
  drill: Drill;
  look: Look;
  playing: Signal<boolean>;
  /** 停在某个相位（用于摆姿势），改变时跳过去 */
  freeze?: number | null;
  children?: ComponentChildren;
}

export function Player({ drill, look, playing, freeze = null, children }: Props) {
  const stage = useRef<Stage | null>(null);
  const dot = useRef<HTMLSpanElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const leader = useRef<SVGSVGElement>(null);
  const motion = useMemo(() => drillMotion(drill), [drill]);
  const line = useMemo(() => traceTimeline(motion, { w: W, h: H }), [motion]);
  const view = useSignal<ViewName | null>(look.view);
  const speed = useSignal(0);
  const beat = useSignal(beatAt(drill, startPhase(drill)));
  const start = startPhase(drill);

  // 系统要求减弱动态效果时不自动播放
  useEffect(() => {
    if (freeze === null) playing.value = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const apply = (s: Stage) => {
    // 下面留给字幕；俯视看朝向时再多留一点，箭头才不会出画面
    s.setShift(0, look.view === 'top' && look.overlays?.includes('facing') ? 0.16 : 0.07);
    s.setOverlays(look.overlays ?? []);
    s.setTuning(look.tuning ?? NO_TUNING);
    s.setWrong(look.wrong != null ? mistakeMotion(drill, look.wrong) : null);
    // 错误多半是整个人的姿势，镜头少推一点；两膝靠拢这种要凑近才看得出
    s.setFocus(look.part ?? null, look.tone && look.part !== 'knees' ? 0.3 : 1);
  };

  useEffect(() => {
    if (stage.current) apply(stage.current);
  }, [look.part, look.wrong, look.tone, look.tuning, look.view, (look.overlays ?? []).join()]);
  // 和文字在同一帧里更新，按钮不会慢半拍
  useLayoutEffect(() => {
    view.value = look.view;
    stage.current?.setView(look.view);
  }, [look.view, look.part, look.wrong]);
  useEffect(() => {
    if (freeze !== null) stage.current?.seek(freeze);
  }, [freeze]);

  const onTick = ({ phase, anchor }: Tick) => {
    if (dot.current) {
      dot.current.style.left = `${phase * 100}%`;
      dot.current.style.top = `${(line.at(phase) / H) * 100}%`;
    }
    if (range.current) range.current.value = String(Math.round(phase * 1000));
    const b = beatAt(drill, phase);
    if (b !== beat.peek()) beat.value = b;
    // 标签不动，线头跟着身体走
    const [a, svg] = [pin.current, leader.current];
    if (!svg) return;
    svg.style.display = a && anchor.on ? '' : 'none';
    if (a && anchor.on) {
      const [ln, end] = svg.children;
      ln.setAttribute('x1', String(a.offsetLeft + a.offsetWidth));
      ln.setAttribute('y1', String(a.offsetTop + a.offsetHeight));
      ln.setAttribute('x2', anchor.x.toFixed(1));
      ln.setAttribute('y2', anchor.y.toFixed(1));
      end.setAttribute('cx', anchor.x.toFixed(1));
      end.setAttribute('cy', anchor.y.toFixed(1));
    }
  };

  const caption = look.caption ?? (look.pin ? '' : beat.value);
  const pace = speed.value === 0 ? '慢放' : `${SPEEDS[speed.value]}×`;
  const legend = (look.overlays ?? []).map((o) => LEGEND[o]).join('\n');

  return (
    <div class="player">
      <Viewer
        label={`3D 小人演示：${drill.title}${look.wrong != null ? `，常见错误“${drill.mistakes[look.wrong].name}”` : ''}`}
        poster={`${BASE}posters/${drill.id}.webp`}
        playing={playing.value}
        onStage={(s) => {
          stage.current = s;
          s.setMotion(motion, { run: drill.terrain.run, phase: freeze ?? start, reach: drill.reach });
          s.setSpeed(SPEEDS[speed.value]);
          s.setView(look.view);
          apply(s);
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
        {look.pin && (
          <div class={`pin ${look.tone === 'wrong' ? 'pin-wrong' : ''}`} ref={pin} aria-hidden="true">
            {look.pin}
          </div>
        )}
        {caption && <p class="caption">{caption}</p>}
        {legend && <p class="legend">{legend}</p>}
      </Viewer>

      <div class="controls">
        <button type="button" class="play" onClick={() => (playing.value = !playing.value)} aria-label={playing.value ? '停住' : '播放'}>
          {playing.value ? <Pause /> : <Play />}
        </button>
        <div class="rail">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            {line.paths.map((d) => (
              <path d={d} />
            ))}
          </svg>
          <span class="dot" ref={dot} style={{ left: `${start * 100}%`, top: `${(line.at(start) / H) * 100}%` }} />
          <input
            ref={range}
            type="range"
            min="0"
            max="1000"
            step="5"
            defaultValue={String(start * 1000)}
            aria-label="动作进度"
            aria-valuetext={`${partOfTurn(drill, Number(range.current?.value ?? start * 1000) / 1000)}：${beat.value}`}
            onInput={(e) => {
              const to = Number(e.currentTarget.value) / 1000;
              playing.value = false;
              stage.current?.pause(); // 立刻停，不等下一次渲染
              stage.current?.seek(to);
            }}
          />
        </div>
        <div class="views" role="group" aria-label="视角">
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
          aria-label={`${pace}，点一下换播放速度`}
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
