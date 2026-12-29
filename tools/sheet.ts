/** 开发用：把一个动作按“相位 × 视角”拍成一张大图，逐帧检查姿态 */
import { turns, clip, TurnSpec, ClipSpec, Motion } from '../src/engine/motion';
import { Stage, ViewName } from '../src/engine/stage';

declare global {
  interface Window { sheet: (o: SheetOpts) => Promise<void>; mistakes: (ids: string[], w: number) => Promise<void>; ready: boolean }
}
interface SheetOpts {
  turn?: Partial<TurnSpec>; clip?: ClipSpec; wrong?: Partial<TurnSpec>; drill?: string; mistake?: number;
  phases: number[]; views: ViewName[]; w?: number; h?: number; overlays?: any[]; zoom?: number; title?: string;
}
const grid = document.getElementById('g')!;
const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;left:-9999px;top:0';
document.body.append(canvas);

window.sheet = async (o) => {
  const w = o.w ?? 300, h = o.h ?? 300;
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  let m: Motion;
  let bad: Motion | null = null;
  if (o.drill) {
    const { drillMotion, mistakeMotion, drillById } = await import('../src/content/index');
    const d = drillById(o.drill)!;
    m = drillMotion(d);
    if (o.mistake !== undefined) bad = mistakeMotion(d, o.mistake);
  } else m = o.clip ? clip(o.clip) : turns(o.turn ?? {});
  if (o.wrong) bad = turns({ ...o.turn, ...o.wrong });
  const st = new Stage(canvas, { orbit: false, zoom: o.zoom });
  st.resize();
  st.setMotion(m, { run: 'blue' });
  if (bad) st.setWrong(bad);
  st.setOverlays(o.overlays ?? []);
  grid.style.gridTemplateColumns = `repeat(${o.phases.length}, ${w}px)`;
  for (const v of o.views) for (const p of o.phases) {
    st.seek(p); st.setView(v); st.setView(v); st.render();
    const img = new Image(); img.src = canvas.toDataURL('image/png'); await img.decode();
    const f = document.createElement('figure'); f.append(img);
    const c = document.createElement('figcaption'); c.textContent = `${o.title ?? ''} ${v} ${p.toFixed(2)}`; f.append(c); grid.append(f);
  }
  st.dispose();
};

/** 每个错误动作一行：左边三格是正确动作，右边三格是错误动作 */
window.mistakes = async (ids, w) => {
  const { drillMotion, mistakeMotion, drillById } = await import('../src/content/index');
  canvas.style.width = canvas.style.height = w + 'px';
  const st = new Stage(canvas, { orbit: false });
  st.resize();
  grid.style.gridTemplateColumns = `repeat(6, ${w}px)`;
  for (const id of ids) {
    const d = drillById(id)!;
    const ps = d.motion.kind === 'turns' ? [0.13, 0.27, 0.41] : d.motion.spec.loop === 'once' ? [0.3, 0.6, 0.95] : [0.1, 0.4, 0.6];
    for (let i = 0; i < d.mistakes.length; i++) {
      const m = d.mistakes[i];
      for (const bad of [false, true]) {
        st.setMotion(drillMotion(d), { run: 'blue' });
        if (bad) st.setWrong(mistakeMotion(d, i));
        for (const p of ps) {
          st.seek(p); st.setView(m.view); st.setFocus(m.part ?? null); st.render();
          const img = new Image(); img.src = canvas.toDataURL('image/jpeg', 0.85); await img.decode();
          const f = document.createElement('figure'); f.append(img);
          const c = document.createElement('figcaption'); c.textContent = (bad ? '✗ ' : '✓ ') + (p === ps[0] ? `${d.title}｜${m.name}` : p.toFixed(2)); f.append(c); grid.append(f);
        }
      }
    }
  }
  st.dispose();
};
window.ready = true;
