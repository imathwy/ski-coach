import { drillMotion } from '../content';
import type { Drill } from '../content';
import type { Run } from '../engine/scene';
import type { Status } from '../store/progress';
import { Check } from './icons';
import { traceGlyph } from './trace';

const RUN_NAME: Record<Run, string> = { flat: '平地', green: '绿道', blue: '蓝道', black: '黑道' };

/** 雪道牌：绿圆、蓝方、黑菱，形状和颜色都能认 */
export function RunSign({ run, no, size = 28 }: { run: Run; no?: number; size?: number }) {
  return (
    <span class={`sign sign-${run === 'flat' ? 'green' : run}`} style={{ '--s': `${size}px` }}>
      <span>{no ?? ''}</span>
    </span>
  );
}

export function RunLabel({ run, note }: { run: Run; note?: string }) {
  return (
    <span class="runlabel">
      <RunSign run={run} size={16} />
      {note ?? RUN_NAME[run]}
    </span>
  );
}

const cache = new Map<string, string[]>();
/** 预渲染的网页里已经画好的图标直接拿来用。几十个一起重算，手机要卡半秒 */
export function reuseTraces(root: ParentNode) {
  for (const svg of root.querySelectorAll<SVGElement>('svg[data-drill]')) cache.set(svg.dataset.drill!, Array.from(svg.children, (p) => p.getAttribute('d')!));
}
/** 练习的图标：它在雪上真正留下的痕迹 */
export function TraceMark({ drill, size = 96, class: cls = '' }: { drill: Drill; size?: number; class?: string }) {
  let d = cache.get(drill.id);
  if (!d) cache.set(drill.id, (d = traceGlyph(drillMotion(drill), { w: 96, h: 96 }).paths));
  return (
    <svg class={`trace ${cls}`} data-drill={drill.id} width={size} height={size} viewBox="0 0 96 96" aria-hidden="true">
      {d.map((p) => (
        <path d={p} />
      ))}
    </svg>
  );
}

export function StatusTag({ s }: { s: Status }) {
  if (s === 'new') return null;
  return s === 'passed' ? (
    <span class="tag tag-passed">
      <Check size={16} />
      过关
    </span>
  ) : (
    <span class="tag tag-doing">在练</span>
  );
}

