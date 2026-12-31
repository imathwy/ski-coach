import { useSignal } from '@preact/signals';
import { useLayoutEffect } from 'preact/hooks';
import { AIMS, ALL, STAGES } from '../content';
import type { Aim } from '../content';
import { t } from '../lang';
import { link } from '../router';
import { DrillRow, Peek } from '../ui/DrillRow';
import { RunSign } from '../ui/marks';

/** 全部动作：按级别从易到难排，按想练的东西挑 */
export function MovesPage() {
  const aim = useSignal<Aim | null>(null);
  const peek = useSignal(ALL[0].id);
  const list = ALL.filter((d) => !aim.value || d.aim === aim.value);

  // 选了哪一样写进地址，看完一个动作退回来还在
  useLayoutEffect(() => {
    const read = () => (aim.value = AIMS.find((a) => `#${a.id}` === location.hash)?.id ?? null);
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const pick = (a: Aim | null) => {
    aim.value = a;
    history.replaceState(null, '', a ? `#${a}` : location.pathname);
  };

  return (
    <div class="moves">
      <header class="page-head">
        <h1>{t('想练什么？', 'What do you want to work on?')}</h1>
        <p>{t('按级别从易到难排。带“主线”的，是这一级一步一步要练的；其余的挑着练。', 'Sorted by level, easiest first. Drills marked “Main path” are the ones each level takes you through step by step. Pick from the rest as you like.')}</p>
        <div class="aims" role="group" aria-label={t('想练什么', 'What to work on')}>
          <button type="button" aria-pressed={!aim.value} onClick={() => pick(null)}>
            {t('全部', 'All')}
          </button>
          {AIMS.map((a) => (
            <button type="button" key={a.id} aria-pressed={aim.value === a.id} onClick={() => pick(a.id)}>
              {a.name}
            </button>
          ))}
        </div>
        <p class="aims-count" role="status">
          {t(`${list.length} 个动作`, `${list.length} drills`)}
        </p>
      </header>
      <div class="route-list">
        <div>
          {STAGES.map((s) => {
            const mine = list.filter((d) => d.stage === s.id);
            return (
              mine.length > 0 && (
                <section class="bunch" key={s.id} aria-labelledby={`${s.id}-h`}>
                  <h2 id={`${s.id}-h`}>
                    <a href={link.stage(s.id)}>
                      <RunSign run={s.run} no={s.no} size={36} />
                      {s.name}
                    </a>
                  </h2>
                  <ul>
                    {mine.map((d) => (
                      <DrillRow key={d.id} d={d} main onPeek={() => (peek.value = d.id)} />
                    ))}
                  </ul>
                </section>
              )
            );
          })}
        </div>
        <Peek id={list.some((d) => d.id === peek.value) ? peek.value : list[0].id} />
      </div>
    </div>
  );
}
