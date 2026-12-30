import type { Drill } from '../content';
import { t } from '../lang';
import { ROOT, link } from '../router';
import { progress, statusOf } from '../store/progress';
import { Forward } from './icons';
import { StatusTag, TraceMark } from './marks';

/** 一个动作一行：雪痕、名字、练成什么样。main 为真时标出哪些是主线 */
export function DrillRow({ d, main, onPeek }: { d: Drill; main?: boolean; onPeek: () => void }) {
  const st = statusOf(progress.value, d.id);
  return (
    <li class={`row is-${st}`} onMouseEnter={onPeek} onFocusCapture={onPeek}>
      <a href={link.drill(d.id)}>
        <TraceMark drill={d} />
        <span class="row-text">
          <strong>
            {d.title}
            {main && !d.extra && t(<small>主线</small>, <> <small>Main path</small></>)}
          </strong>
          <span>{d.goal}</span>
        </span>
        <StatusTag s={st} />
        <Forward class="row-go" size={20} />
      </a>
    </li>
  );
}

/** 宽屏右边的画面：鼠标或键盘停在哪一行，就显示哪个动作 */
export function Peek({ id }: { id: string }) {
  return (
    <div class="peek" aria-hidden="true">
      <img src={`${ROOT}posters/${id}.webp`} alt="" width="1200" height="750" loading="lazy" decoding="async" />
    </div>
  );
}
