import { useLayoutEffect, useRef } from 'preact/hooks';

/**
 * 手风琴：点的那一行先留在手指底下。上面收起来多少，页面就跟着挪多少；展开的内容在屏幕外，再滑上来。
 * at 是正展开的那一行；返回的函数在点击时调用，按钮要是 li 的直接子元素。
 */
export function useHeld(at: unknown) {
  const held = useRef<{ el: HTMLElement; y: number } | null>(null);
  useLayoutEffect(() => {
    const h = held.current;
    held.current = null;
    if (!h) return;
    window.scrollBy(0, h.el.getBoundingClientRect().top - h.y);
    const li = h.el.parentElement!;
    const { top, bottom } = li.getBoundingClientRect();
    /** 标题最高能放到哪：上面是吸在顶上的画面 */
    const limit = parseFloat(getComputedStyle(li).scrollMarginTop) || 0;
    const by = Math.min(top - limit, Math.max(0, bottom + 12 - innerHeight));
    if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [at]);
  return (el: HTMLElement) => {
    held.current = { el, y: el.getBoundingClientRect().top };
    requestAnimationFrame(() => (held.current = null)); // 点了没变化，就当没点过
  };
}
