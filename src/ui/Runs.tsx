import type { ComponentChildren } from 'preact';
import { doneWhen, drillIn } from '../content';
import type { Drill } from '../content';
import { link } from '../router';
import type { DrillLog } from '../store/progress';
import { useHeld } from './held';
import { Check } from './icons';

/** 这一步做到了没有。整个练习过了关，里面每一步都算 */
export const didRun = (log: DrillLog | undefined, i: number) => !!log?.passed || log?.runs[i] === 'y';

/** 每一步在页面上的锚点，也能写进链接 */
export const stepId = (d: Drill, i: number) => `${d.id}-${i + 1}`;

/** 改法。叫人去练另一个动作的，后面接上那个动作的链接 */
export function Fix({ text }: { text: string }) {
  const other = drillIn(text);
  return (
    <>
      {text}
      {other && (
        <a class="step-back" href={link.drill(other.id)}>
          去看“{other.title}”
        </a>
      )}
    </>
  );
}

interface Props {
  d: Drill;
  /** 展开第几步；null = 都收着 */
  at: number | null;
  /** 小人正在演错的样子 */
  wrong: boolean;
  log?: DrillLog;
  onPick: (i: number) => void;
  onWrong: (on: boolean) => void;
  /** 往下走的按钮上写什么 */
  onward: string;
  onNext: (i: number) => void;
  /** 自己勾“在雪上做到了”，也能取消 */
  onMark: (i: number, on: boolean) => void;
  /** 还是不行，退回哪里 */
  back?: (i: number) => ComponentChildren;
}

/** 一步一步练。点开一步，小人就演这一步；怎样算做到、没做到问题在哪，写在一起 */
export function Runs({ d, at, wrong, log, onPick, onWrong, onward, onNext, onMark, back }: Props) {
  const hold = useHeld(at);
  return (
    <ol class="runs">
      {d.runs.map((r, i) => {
        const on = at === i;
        const done = didRun(log, i);
        return (
          <li key={r.focus} id={stepId(d, i)} class={`${on ? 'on' : ''} ${done ? 'is-done' : ''}`}>
            <button
              type="button"
              class="run-name"
              aria-expanded={on}
              onClick={(e) => {
                hold(e.currentTarget);
                onPick(i);
              }}
            >
              <span class="run-no">{i + 1}</span>
              <strong>{r.focus}</strong>
              {done ? (
                <span class="run-mark">
                  <Check size={18} />
                  做到了
                </span>
              ) : (
                log?.runs[i] === 'n' && <span class="run-mark">上次没做到</span>
              )}
            </button>
            <div class="run" hidden={!on}>
              <p>{r.how}</p>
              <dl>
                <dt>滑多少</dt>
                <dd>{r.dose}</dd>
                <dt>做到</dt>
                <dd>{doneWhen(r.check)}</dd>
                <dt class="no">没做到</dt>
                <dd>{r.stuck.why}</dd>
                <dt>改法</dt>
                <dd>
                  <Fix text={r.stuck.fix} />
                  {back?.(i)}
                </dd>
              </dl>
              {!log?.passed && (
                <label class="did">
                  <input type="checkbox" checked={done} onChange={(e) => onMark(i, e.currentTarget.checked)} />
                  <span>这一步在雪上做到了</span>
                </label>
              )}
              <p class="run-act">
                <button type="button" class="btn btn-s" onClick={() => onNext(i)}>
                  {onward}
                </button>
                {r.stuck.see !== undefined && (
                  <button type="button" class="btn-line" onClick={() => onWrong(!wrong)}>
                    {wrong ? '看对的样子' : '看错的样子'}
                  </button>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
