import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { Stage, Tick } from '../engine/stage';

interface Props {
  /** 给读屏软件的画面说明 */
  label: string;
  poster: string;
  playing: boolean;
  zoom?: number;
  /** 画面准备好了：在这里设定动作 */
  onStage: (s: Stage) => void;
  onTick?: (t: Tick) => void;
  onOrbit?: () => void;
  children?: ComponentChildren;
}

/** 3D 画面。先放一张同机位的静态图，three.js 到了再无缝换上；打不开 WebGL 就一直用静态图 */
export function Viewer({ label, poster, playing, zoom, onStage, onTick, onOrbit, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const state = useSignal<'loading' | 'ready' | 'failed'>('loading');
  const visible = useSignal(false);
  // 画面是后来才装好的，要用那时最新的回调
  const cb = useRef({ onStage, onTick, onOrbit });
  cb.current = { onStage, onTick, onOrbit };

  useEffect(() => {
    let gone = false;
    const io = new IntersectionObserver(([e]) => (visible.value = e.isIntersecting), { rootMargin: '80px' });
    io.observe(box.current!);
    import('../engine/stage')
      .then(async ({ Stage }) => {
        if (gone) return;
        const s = await Stage.open(canvas.current!, { zoom, onTick: (t) => cb.current.onTick?.(t), onOrbit: () => cb.current.onOrbit?.() });
        if (gone) return s.dispose();
        stage.current = s;
        cb.current.onStage(s);
        if (!(await s.warm())) return;
        s.settle(); // 第一帧要和静态图对上，不从默认机位转过来
        state.value = 'ready';
      })
      .catch(() => {
        if (!gone) state.value = 'failed';
      });
    return () => {
      gone = true;
      io.disconnect();
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  const run = playing && visible.value && state.value === 'ready';
  useEffect(() => {
    if (run) stage.current?.play();
    else stage.current?.pause();
  }, [run]);

  return (
    <div class={`viewer is-${state.value}`} ref={box}>
      <img src={poster} alt="" width="1200" height="750" decoding="async" />
      <canvas ref={canvas} role="img" aria-label={label} />
      {children}
      {state.value === 'failed' && <p class="viewer-note">这台设备打不开 3D 画面。先看图和文字，要领和练习都在下面。</p>}
    </div>
  );
}
