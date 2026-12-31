import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { Stage, Tick } from '../engine/stage';
import { t } from '../lang';

interface Props {
  /** 给读屏软件的画面说明 */
  label: string;
  poster: string;
  playing: boolean;
  zoom?: number;
  /** 小人没来、只有静态图的时候，先说一句图上是什么样子 */
  still?: string;
  /** 画面准备好了：在这里设定动作 */
  onStage: (s: Stage) => void;
  onTick?: (t: Tick) => void;
  onOrbit?: () => void;
  /** 小人来了，或者又没了 */
  onReady?: (on: boolean) => void;
  children?: ComponentChildren;
}

/** 等 3D 等了这么久，就说一声 */
const PATIENCE = 4000;

/** 现在有没有网：向服务器问一声这一页。HEAD 请求不走离线缓存，有回音才是真的有网 */
async function online(): Promise<boolean> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PATIENCE * 2);
  try {
    return (await fetch(location.pathname, { method: 'HEAD', cache: 'no-store', signal: stop.signal })).status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** 3D 画面。先放一张同机位的静态图，three.js 到了再无缝换上；打不开 WebGL 就一直用静态图 */
export function Viewer({ label, poster, playing, zoom, still, onStage, onTick, onOrbit, onReady, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  /** cut：没下载下来；failed：这台设备不行 */
  const state = useSignal<'loading' | 'ready' | 'cut' | 'failed'>('loading');
  const late = useSignal(false);
  /** 点了“再试一次”：正在试，或者试过了还没网 */
  const retry = useSignal<'' | 'busy' | 'offline'>('');
  const visible = useSignal(false);
  // 画面是后来才装好的，要用那时最新的回调
  const cb = useRef({ onStage, onTick, onOrbit, onReady });
  cb.current = { onStage, onTick, onOrbit, onReady };

  useEffect(() => {
    let gone = false;
    const to = (s: typeof state.value) => {
      if (gone) return;
      state.value = s;
      cb.current.onReady?.(s === 'ready');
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

  /** 浏览器会记住这次失败，不重新打开就不会再下载。可是没网时重新打开，连正在看的文字都没了，所以先试一下 */
  const again = async () => {
    if (retry.value === 'busy') return;
    retry.value = 'busy';
    const ok = await online();
    if (!box.current) return; // 等的时候已经去了别的页
    if (ok) location.reload();
    else retry.value = 'offline';
  };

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
      {state.value === 'loading' && (still || late.value) && (
        <p class="viewer-note">
          {still}
          {late.value && t('3D 小人还在下载，先看图。', 'The 3D skier is still loading.')}
        </p>
      )}
      {state.value === 'cut' && (
        <p class="viewer-note" role="status">
          {still}
          {retry.value === 'offline' ? t('还没网，先看图和文字。', 'Still offline. Use the picture and text for now.') : t('3D 小人没下载下来，多半是网断了一下。', 'The 3D skier didn’t load. The connection probably dropped.')}
          <button type="button" onClick={() => void again()}>
            {retry.value === 'busy' ? t('正在试', 'Trying') : t('再试一次', 'Try again')}
          </button>
        </p>
      )}
      {state.value === 'failed' && (
        <p class="viewer-note">
          {still}
          {t('这台设备打不开 3D 画面。先看图和文字，要领和练习都在下面。', 'This device can’t show 3D. Go by the picture and text. The cues and drills are all below.')}
        </p>
      )}
    </div>
  );
}
