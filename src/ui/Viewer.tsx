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

/** 等 3D 等了这么久，就说一声 */
const PATIENCE = 4000;

/** 3D 画面。先放一张同机位的静态图，three.js 到了再无缝换上；打不开 WebGL 就一直用静态图 */
export function Viewer({ label, poster, playing, zoom, onStage, onTick, onOrbit, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  /** cut：没下载下来；failed：这台设备不行 */
  const state = useSignal<'loading' | 'ready' | 'cut' | 'failed'>('loading');
  const late = useSignal(false);
  const visible = useSignal(false);
  // 画面是后来才装好的，要用那时最新的回调
  const cb = useRef({ onStage, onTick, onOrbit });
  cb.current = { onStage, onTick, onOrbit };

  useEffect(() => {
    let gone = false;
    const to = (s: typeof state.value) => {
      if (!gone) state.value = s;
    };
    const el = canvas.current!;
    const io = new IntersectionObserver(([e]) => (visible.value = e.isIntersecting), { rootMargin: '80px' });
    io.observe(box.current!);
    const timer = setTimeout(() => (late.value = true), PATIENCE);
    // 切去别的应用时，系统可能把显存收走。先露出静态图；还回来了，停着的画面也要补画一帧
    const lost = () => to('loading');
    const back = () => {
      stage.current?.render();
      to('ready');
    };
    import('../engine/stage')
      .then(
        async ({ Stage }) => {
          if (gone) return;
          const s = await Stage.open(el, { zoom, onTick: (t) => cb.current.onTick?.(t), onOrbit: () => cb.current.onOrbit?.() });
          if (gone) return s.dispose();
          stage.current = s;
          cb.current.onStage(s);
          if (!(await s.warm())) return;
          s.settle(); // 第一帧要和静态图对上，不从默认机位转过来
          el.addEventListener('webglcontextlost', lost);
          el.addEventListener('webglcontextrestored', back);
          to('ready');
        },
        (e) => to(e instanceof SyntaxError ? 'failed' : 'cut'),
      )
      .catch(() => to('failed'))
      .then(() => {
        clearTimeout(timer);
        if (!gone) late.value = false;
      });
    return () => {
      gone = true;
      clearTimeout(timer);
      io.disconnect();
      el.removeEventListener('webglcontextlost', lost);
      el.removeEventListener('webglcontextrestored', back);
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
      {state.value === 'loading' && late.value && <p class="viewer-note">3D 小人还在下载，先看图和文字。</p>}
      {state.value === 'cut' && (
        <p class="viewer-note" role="status">
          3D 小人没下载下来，多半是网断了一下。
          {/* 浏览器会记住这次失败，不重新打开就不会再下载 */}
          <button type="button" onClick={() => location.reload()}>
            再试一次
          </button>
        </p>
      )}
      {state.value === 'failed' && <p class="viewer-note">这台设备打不开 3D 画面。先看图和文字，要领和练习都在下面。</p>}
    </div>
  );
}
