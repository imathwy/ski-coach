/** 用真实引擎画静态图：每个练习一张、每一级一张。画面和网页里的第一帧相同 */
import { DRILLS, STAGES, drillMotion } from '../../src/content';
import { TURN } from '../../src/engine/motion';
import { Stage } from '../../src/engine/stage';
import { startPhase } from '../../src/ui/Player';

const canvas = document.getElementById('c') as HTMLCanvasElement;
let stage: Stage | null = null;

function shot(set: (s: Stage) => void): string {
  stage ??= new Stage(canvas, { orbit: false });
  set(stage);
  stage.render();
  return canvas.toDataURL('image/webp', 0.74);
}
const drill = (id: string) => {
  const d = DRILLS.find((x) => x.id === id)!;
  return shot((s) => {
    s.setShift(0, 0.07);
    s.setMotion(drillMotion(d), { run: d.terrain.run, phase: startPhase(d), reach: d.reach });
    s.setView(d.view);
  });
};
const level = (id: string) => {
  const l = STAGES.find((x) => x.id === id)!;
  stage?.dispose();
  const fresh = canvas.cloneNode() as HTMLCanvasElement;
  document.querySelector('canvas')!.replaceWith(fresh);
  const s = new Stage(fresh, { orbit: false });
  s.setShift(0, 0.02);
  s.setLive({ ...TURN, ...l.demo }, { run: l.run, slope: l.demo.slope ?? TURN.slope });
  s.render();
  const url = fresh.toDataURL('image/webp', 0.74);
  s.dispose();
  return url;
};
Object.assign(window, { drill, level, ids: { drills: DRILLS.map((d) => d.id), levels: STAGES.map((s) => s.id) } });
