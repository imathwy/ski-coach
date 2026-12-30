import { useRef } from 'preact/hooks';

/** 手指横着挪过这么多像素，才算在拖 */
const SLOP = 6;

interface Props {
  'aria-label'?: string;
  'aria-valuetext'?: string;
  value?: number;
  defaultValue?: number;
  min: number;
  max: number;
  step: number;
  onTo: (value: number) => void;
}

/**
 * 拖条。浏览器自带的那种，手指一碰就跳到那里，往下翻页经过时也会把它改掉。
 * 所以手指和鼠标由这里接：横着拖、点一下才算数，竖着滑只滚页面。
 * 键盘和读屏软件照旧用里面自带的那一个
 */
export function Slider({ min, max, step, onTo, ...rest }: Props) {
  const box = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; on: boolean } | null>(null);

  const to = (x: number) => {
    const el = box.current!.firstElementChild as HTMLInputElement;
    const r = el.getBoundingClientRect();
    // 滑块多宽写在样式里，单位 rem
    const px = (from: Element, name: string) => parseFloat(getComputedStyle(from).getPropertyValue(name));
    const half = (px(el, '--thumb') * px(document.documentElement, 'font-size')) / 2;
    const k = Math.min(1, Math.max(0, (x - r.left - half) / (r.width - half * 2)));
    const v = min + Math.round((k * (max - min)) / step) * step;
    if (v === Number(el.value)) return;
    el.value = String(v);
    onTo(v);
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId === drag.current?.id) drag.current = null;
  };

  return (
    <span
      class="slider"
      ref={box}
      onPointerDown={(e) => {
        // 已经在拖，别的手指碰到不算。isPrimary 是重新按下的第一根：上一次没收到“抬起来”，不能从此拖不动
        if (e.button || (drag.current && !e.isPrimary)) return;
        const on = e.pointerType === 'mouse';
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on };
        if (on) {
          e.currentTarget.setPointerCapture(e.pointerId);
          to(e.clientX);
        }
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d?.id !== e.pointerId) return;
        const [dx, dy] = [Math.abs(e.clientX - d.x), Math.abs(e.clientY - d.y)];
        if (!d.on && dx > SLOP && dx > dy) d.on = true;
        if (d.on) to(e.clientX);
        else if (dy > SLOP) drag.current = null; // 在滚页面
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onClick={(e) => {
        // 点文字标签时，浏览器会替里面的拖条补一次点击，那次不算
        if (e.target !== e.currentTarget) return;
        to(e.clientX);
        // 点过以后，方向键能接着微调
        (e.currentTarget.firstElementChild as HTMLElement).focus({ preventScroll: true });
      }}
    >
      <input {...rest} type="range" min={min} max={max} step={step} onInput={(e) => onTo(Number(e.currentTarget.value))} />
    </span>
  );
}
