import { useSignal } from '@preact/signals';
import { drillById, stageOf } from '../content';
import type { Fault } from '../content';
import { FAULTS } from '../content/faults';
import { t } from '../lang';
import { link } from '../router';
import { progress, statusOf } from '../store/progress';
import { Back, Forward } from '../ui/icons';
import { StatusTag, TraceMark } from '../ui/marks';
import { Look, Player } from '../ui/Player';
import { Zh } from '../ui/Zh';

export function FaultsPage() {
  return (
    <div class="fix">
      <header class="page-head">
        <h1>{t('哪里滑着不对劲？', 'What feels wrong?')}</h1>
        <p>{t('挑一句最像你的，看小人把错的样子演一遍，再去练对应的动作。', 'Pick the line that sounds most like you. Watch the 3D skier make the mistake, then work on the drills that fix it.')}</p>
      </header>
      <ul class="fix-list">
        {FAULTS.map((f) => (
          <li key={f.id}>
            <a href={link.fault(f.id)}>
              <span>
                <strong>
                  <Zh>{f.symptom}</Zh>
                </strong>
                <span>{f.cause}</span>
              </span>
              <Forward size={22} />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FaultPage({ f }: { f: Fault }) {
  const drill = drillById(f.show.drill)!;
  const m = drill.mistakes[f.show.mistake];
  const wrong = useSignal(true);
  const playing = useSignal(false);
  const look: Look = {
    view: m.view,
    part: m.part,
    wrong: wrong.value ? f.show.mistake : null,
    pin: wrong.value ? m.name : t('这样才对', 'Like this'),
    tone: wrong.value ? 'wrong' : 'right',
  };
  return (
    <article class="fault">
      <header class="page-head">
        <a class="crumb" href={link.faults()}>
          <Back size={18} />
          {t('全部毛病', 'All problems')}
        </a>
        <h1>
          <Zh>{f.symptom}</Zh>
        </h1>
      </header>
      <div class="fault-stage">
        <Player drill={drill} look={look} playing={playing} onWrong={(on) => (wrong.value = on)} />
      </div>
      <div class="fault-text">
        <h2>{t('为什么', 'Why it happens')}</h2>
        <p>{f.cause}</p>
        <h2>{t('怎么改', 'How to fix it')}</h2>
        <p>{f.fix}</p>
        <h2>{t('按这个顺序练', 'Do these drills in order')}</h2>
        <ol class="fault-drills">
          {f.drills.map((id) => {
            const d = drillById(id)!;
            return (
              <li key={id}>
                <a href={link.drill(id)}>
                  <TraceMark drill={d} size={64} />
                  <span>
                    <strong>{d.title}</strong>
                    <span>
                      {t(`第 ${stageOf(d).no} 级，${stageOf(d).name}。${d.goal}`, `Level ${stageOf(d).no}, ${stageOf(d).name}. ${d.goal}`)}
                    </span>
                  </span>
                  <StatusTag s={statusOf(progress.value, id)} />
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </article>
  );
}
