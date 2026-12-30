import { useSignal } from '@preact/signals';
import { drillById, stageOf } from '../content';
import type { Fault } from '../content';
import { FAULTS } from '../content/faults';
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
        <h1>哪里滑着不对劲？</h1>
        <p>挑一句最像你的，看小人把错的样子演一遍，再去练对应的动作。</p>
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
    pin: wrong.value ? m.name : '这样才对',
    tone: wrong.value ? 'wrong' : 'right',
  };
  return (
    <article class="fault">
      <header class="page-head">
        <a class="crumb" href={link.faults()}>
          <Back size={18} />
          全部毛病
        </a>
        <h1>
          <Zh>{f.symptom}</Zh>
        </h1>
      </header>
      <div class="fault-stage">
        <Player drill={drill} look={look} playing={playing}>
          <div class="compare" role="group" aria-label="对比">
            <button type="button" aria-pressed={wrong.value} onClick={() => (wrong.value = true)}>
              错的
            </button>
            <button type="button" aria-pressed={!wrong.value} onClick={() => (wrong.value = false)}>
              对的
            </button>
          </div>
        </Player>
      </div>
      <div class="fault-text">
        <h2>为什么</h2>
        <p>{f.cause}</p>
        <h2>怎么改</h2>
        <p>{f.fix}</p>
        <h2>按这个顺序练</h2>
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
                      第 {stageOf(d).no} 级，{stageOf(d).name}。{d.goal}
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
