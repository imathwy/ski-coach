/** 开发用：把一个动作按“相位 × 视角”拍成一张大图，逐帧检查姿态 */
import { turns, clip, line, TurnSpec, ClipSpec, Motion, Leg } from '../src/engine/motion';
import { Stage, ViewName } from '../src/engine/stage';

declare global {
  interface Window { sheet: (o: SheetOpts) => Promise<void>; mistakes: (ids: string[], w: number) => Promise<void>; runs: (ids: string[], w: number) => Promise<void>; ready: boolean }
}
interface SheetOpts {
  turn?: Partial<TurnSpec>; clip?: ClipSpec; wrong?: Partial<TurnSpec>; drill?: string; mistake?: number;
  /** content/moves.ts 里的一个动作 */
  move?: string;
  args?: number[];
  seq?: Leg[];
  phases: number[]; views: ViewName[]; w?: number; h?: number; overlays?: any[]; zoom?: number; title?: string;
  /** 镜头推近：[观察高度, 距离倍率] */
  near?: [number, number];
}
const grid = document.getElementById('g')!;
let canvas: HTMLCanvasElement;
let kept: { st: Stage; zoom?: number } | null = null;
/** 连着拍几张大图时，用同一个画面，省掉重新编译着色器的时间。远近不同才另开一块：关掉的画布不能再用 */
const open = (w: number, h: number, zoom?: number) => {
  if (kept && kept.zoom !== zoom) {
    kept.st.dispose();
    canvas.remove();
    kept = null;
  }
  if (!kept) {
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.append(canvas);
  }
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  kept ??= { st: new Stage(canvas, { orbit: false, zoom }), zoom };
  kept.st.setFocus(null);
  kept.st.setOverlays([]);
  kept.st.resize();
  return kept.st;
};
window.sheet = async (o) => {
  grid.replaceChildren();
  const w = o.w ?? 300, h = o.h ?? 300;
  let m: Motion;
  let bad: Motion | null = null;
  if (o.drill) {
    const { drillMotion, mistakeMotion, drillById } = await import('../src/content/index');
    const d = drillById(o.drill)!;
    m = drillMotion(d);
    if (o.mistake !== undefined) bad = mistakeMotion(d, o.mistake);
  } else if (o.move) {
    const list = (await import('../src/content/moves')) as unknown as Record<string, ClipSpec | Leg[] | ((...a: number[]) => ClipSpec)>;
    const y = list[o.move];
    const x = typeof y === 'function' ? y(...(o.args ?? [])) : y;
    m = Array.isArray(x) ? line(o.turn ?? {}, x) : clip({ ...x, ...o.clip });
  } else m = o.clip ? clip(o.clip) : o.seq ? line(o.turn ?? {}, o.seq) : turns(o.turn ?? {});
  if (o.wrong) bad = turns({ ...o.turn, ...o.wrong });
  const st = open(w, h, o.zoom);
  st.setMotion(m, { run: 'blue' });
  if (bad) st.setWrong(bad);
  st.setOverlays(o.overlays ?? []);
  const { near } = o;
  const s = st as unknown as { goal?: () => { y: number; r: number } };
  if (near) {
    const goal = s.goal!.bind(st);
    s.goal = () => {
      const g = goal();
      return { ...g, y: near[0], r: g.r * near[1] };
    };
  }
  grid.style.gridTemplateColumns = `repeat(${o.phases.length}, ${w}px)`;
  for (const v of o.views) for (const p of o.phases) {
    st.seek(p); st.setView(v); st.settle();
    const img = new Image(); img.src = canvas.toDataURL('image/png'); await img.decode();
    const f = document.createElement('figure'); f.append(img);
    const c = document.createElement('figcaption'); c.textContent = `${o.title ?? ''} ${v} ${p.toFixed(2)}`; f.append(c); grid.append(f);
  }
  if (near) delete s.goal;
};

/** 每个错误动作一行：左边三格是正确动作，右边三格是错误动作 */
window.mistakes = async (ids, w) => {
  const { drillMotion, mistakeMotion, drillById } = await import('../src/content/index');
  const st = open(w, w);
  grid.style.gridTemplateColumns = `repeat(6, ${w}px)`;
  for (const id of ids) {
    const d = drillById(id)!;
    const ps = d.motion.kind === 'turns' ? [0.13, 0.27, 0.41] : d.motion.kind === 'clip' && d.motion.spec.loop === 'once' ? [0.3, 0.6, 0.95] : [0.1, 0.4, 0.6];
    for (let i = 0; i < d.mistakes.length; i++) {
      const m = d.mistakes[i];
      for (const bad of [false, true]) {
        // 路线也错了的，整段换过去演，和网站上一样
        st.setMotion(bad && m.reroute ? mistakeMotion(d, i) : drillMotion(d), { run: 'blue' });
        if (bad && !m.reroute) st.setWrong(mistakeMotion(d, i));
        for (const p of ps) {
          st.seek(p); st.setView(m.view); st.setFocus(m.part ?? null); st.settle();
          const img = new Image(); img.src = canvas.toDataURL('image/jpeg', 0.85); await img.decode();
          const f = document.createElement('figure'); f.append(img);
          const c = document.createElement('figcaption'); c.textContent = (bad ? '✗ ' : '✓ ') + (p === ps[0] ? `${d.title}｜${m.name}` : p.toFixed(2)); f.append(c); grid.append(f);
        }
      }
    }
  }
};
/** 每一步单独的示范一行：六个时刻，配上那一刻的口令 */
window.runs = async (ids, w) => {
  const { runMotion, drillMotion, drillById, beatsOf, beatAt, kindOf } = await import('../src/content/index');
  const st = open(w, Math.round(w * 0.86));
  grid.style.gridTemplateColumns = `repeat(6, ${w}px)`;
  for (const id of ids) {
    const d = drillById(id)!;
    for (let i = -1; i < d.runs.length; i++) {
      const m = i < 0 ? drillMotion(d) : runMotion(d, i);
      if (i >= 0 && m === drillMotion(d)) continue;
      st.setMotion(m, { run: d.terrain.run, reach: d.reach });
      const beats = beatsOf(d, i < 0 ? null : i);
      const cycle = kindOf(d, i < 0 ? null : i) === 'turns';
      for (const p of cycle ? [0.03, 0.1, 0.18, 0.27, 0.36, 0.45] : [0.04, 0.24, 0.42, 0.6, 0.76, 0.94]) {
        st.seek(p); st.setView((i < 0 ? undefined : d.runs[i].demo?.view) ?? d.view); st.settle();
        const img = new Image(); img.src = canvas.toDataURL('image/jpeg', 0.85); await img.decode();
        const f = document.createElement('figure'); f.append(img);
        const c = document.createElement('figcaption'); c.textContent = `${i < 0 ? d.title : `${i + 1} ${d.runs[i].focus}`}｜${p.toFixed(2)} ${beatAt(beats, p)}`; f.append(c); grid.append(f);
      }
    }
  }
};
window.ready = true;
