import { PCFShadowMap, PerspectiveCamera, Vector3, WebGLRenderer } from 'three';
import { DEG, V3, clamp, fract, lerp, mod, smooth } from './math';
import { Motion, Timed, TurnSpec, mixInside, sampleMotion, timed, turnChannels } from './motion';
import { Channels, Pose, footOf, handOf, mixChannels, solvePose } from './pose';
import { Hill, Overlay, Overlays, Run } from './scene';
import { Part, SkierRig } from './skier';
import { TrackPoint, TrackTable, follow, trackPoint } from './track';
import { NO_TUNING, Tuning, tune } from './tuning';

export type ViewName = 'quarter' | 'front' | 'back' | 'side' | 'top' | 'ahead' | 'low';

interface View {
  /** 方位角（度）：0 = 从山下往上看 */
  az: number;
  el: number;
  r: number;
  /** 方位跟着板头转（看前后重心时用） */
  follow?: boolean;
  /** 观察点高度 */
  y?: number;
}

export const VIEWS: Record<ViewName, View> = {
  quarter: { az: 32, el: 13, r: 5.5, y: 0.8 },
  front: { az: 0, el: 9, r: 5.3, y: 0.8 },
  back: { az: 180, el: 24, r: 5.8, y: 0.8 },
  side: { az: 90, el: 6, r: 5.3, follow: true, y: 0.8 },
  top: { az: 4, el: 76, r: 6.4, y: 0.5 },
  // 站在人要滑过去的那一头，回头看。横穿的时候人往山上靠，正面、侧面都看不出来，这里看得最清楚
  ahead: { az: 0, el: 9, r: 5.3, follow: true, y: 0.8 },
  // 蹲在山下，贴着雪面看脚。板底平不平，平着看才分得出：平的只剩一条线，立起来的看得见板面
  low: { az: 0, el: 3, r: 3.2, y: 0.42 },
};

/** 镜头站在人的哪个方位（度）。动作写了人面朝哪，就从那边算起；不然，跟着走的视角按滑的方向转 */
export const azOf = (v: View, face: number | undefined, dir: number) => v.az + (face ?? (v.follow ? (dir / DEG) * 0.9 : 0));

/** 讲到某个部位时，镜头推近到那里：[观察高度, 距离倍率] */
const CLOSE_UP: Record<Part, [number, number]> = {
  head: [1.05, 0.8],
  chest: [0.98, 0.78],
  hands: [0.9, 0.82],
  hips: [0.72, 0.76],
  knees: [0.5, 0.66],
  shins: [0.42, 0.64],
  feet: [0.36, 0.72],
  outside: [0.4, 0.7],
  inside: [0.4, 0.7],
  lower: [0.4, 0.7],
  upper: [0.4, 0.7],
};

export interface Tick {
  /** 0..1 */
  phase: number;
  pose: Pose;
  /** 身体部位在画布上的位置（像素） */
  anchor: { x: number; y: number; on: boolean };
}

export interface StageOptions {
  onTick?: (t: Tick) => void;
  /** 手指横向拖动转视角 */
  orbit?: boolean;
  onOrbit?: () => void;
  zoom?: number;
}

/** 首页实时滑出来的痕迹，t 是压下去的时刻 */
type Trail = (TrackPoint & { t: number; j: number })[];

/** 把人从画面正中挪开：往右占宽度的比例、往上占高度的比例，空出来的地方放文字 */
export type Shift = [right: number, up: number];

/** 让页面喘口气：先去处理点按和滚动，再接着干 */
const breathe = () => new Promise((done) => setTimeout(done));

export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(30, 1, 0.1, 220);
  private readonly overlays = new Overlays();

  private motion: Motion | null = null;
  private wrong: Motion | null = null;
  private table: TrackTable | null = null;
  private wrongTable: TrackTable | null = null;
  private blend = 0;
  private blendTo = 0;
  private tuning: Tuning = { ...NO_TUNING };
  private tuningNow: Tuning = { ...NO_TUNING };

  /** 首页用：参数可以连续渐变的实时弯 */
  private live: { from: Timed; to: Timed; k: number; now: Timed; x: number; z: number; phase: number; time: number; L: Trail; R: Trail; half: number } | null = null;

  private u = 0.2;
  private hold = 0;
  private speed = 1;
  private playing = false;
  private raf = 0;
  private last = 0;
  private clock = 0;
  private disposed = false;
  /** 着色器还没编译好：只记状态，先不画 */
  private asleep = false;

  private view: View = { ...VIEWS.quarter };
  private cam = { az: VIEWS.quarter.az, el: VIEWS.quarter.el, r: VIEWS.quarter.r, y: 0.82 };
  private orbit = { az: 0, el: 0 };
  private focusPt = new Vector3();
  private focusInit = false;
  private part: Part | null = null;
  /** 推近的程度：0 看全身，1 看局部 */
  private near = 1;
  /** 需要更大画幅的动作（比如举着杖） */
  private reach = 1;
  private w = 1;
  private h = 1;
  private shift: Shift = [0, 0];
  private shiftNow: Shift = [0, 0];
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly v = new Vector3();
  private readonly n = new Vector3();
  /** 镜头位置，斜坡坐标系 */
  private readonly eye = new Vector3(0, 1.5, 5);
  /** 一米外的一米有多少像素 */
  private pxScale = 600;
  private readonly cleanup: (() => void)[] = [];
  pose: Pose | null = null;

  /** 分几口气搭好场景，着色器还没编译，先不画。动作、视角可以照常设，等 warm 完了再一起画出来 */
  static async open(canvas: HTMLCanvasElement, opts?: StageOptions): Promise<Stage> {
    const hill = new Hill();
    await breathe();
    const rig = new SkierRig();
    await breathe();
    const s = new Stage(canvas, opts, hill, rig);
    s.asleep = true;
    return s;
  }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly opts: StageOptions = {},
    private readonly hill = new Hill(),
    private readonly rig = new SkierRig(),
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.hill.slope.add(this.rig.root, this.overlays.root);
    if (opts.orbit !== false) this.bindOrbit();
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(canvas);
    this.cleanup.push(() => ro.disconnect());
    this.resize();
  }

  /** 编译着色器，这段时间页面照常能点能滚。编译完返回 true；中途被销毁返回 false */
  async warm(): Promise<boolean> {
    const { renderer, camera } = this;
    const { scene, slope, far } = this.hill;
    // 查错要停下来等显卡，只在开发时做
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    // 有的设备不能在后台编译，就一组一组来，中间让页面喘口气
    for (const part of [far, ...slope.children]) {
      renderer.compile(part, camera, scene);
      await breathe();
      if (this.disposed) return false;
    }
    if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
    this.asleep = false;
    return !this.disposed;
  }

  /* ------------------------------------------------------------ 动作 */

  setMotion(m: Motion, o: { run: Run; phase?: number; reach?: number }) {
    this.live = null;
    this.motion = m;
    this.table = new TrackTable(m);
    this.wrong = null;
    this.wrongTable = null;
    this.blend = this.blendTo = 0;
    const lane = Hill.laneOf(m);
    let half = 6;
    for (let i = 0; i <= 60; i++) {
      const { x, z } = m.at(i / 60);
      half = Math.max(half, Math.abs(x - lane * z) + 4.5);
    }
    this.hill.configure({ slope: m.slope, half, run: o.run });
    this.hill.lay(m);
    this.rig.setPolesVisible(m.poles);
    this.reach = o.reach ?? 1;
    this.u = o.phase ?? 0.1;
    this.focusInit = false;
    this.render();
  }

  /** 设定 / 取消“常见错误”。切换时平滑过渡，方便对比 */
  setWrong(m: Motion | null) {
    if (m) {
      this.wrong = m;
      this.wrongTable = new TrackTable(m);
    }
    this.blendTo = m ? 1 : 0;
    this.ease();
  }

  setTuning(t: Tuning) {
    this.tuning = { ...t };
    this.ease();
  }

  /** 首页：在不同级别的弯之间渐变 */
  setLive(turn: TurnSpec, o: { run: Run; slope: number }) {
    const spec = timed(turn);
    if (!this.live) {
      this.motion = null;
      this.live = { from: spec, to: spec, k: 1, now: spec, x: 0, z: 0, phase: 0.12, time: 0, L: [], R: [], half: 11 };
      this.hill.lay({ drift: [0, 0], loop: 'once' });
      this.hill.configure({ slope: o.slope, half: 11, run: o.run });
      this.warmLive();
    } else {
      this.live.from = this.live.now;
      this.live.to = spec;
      this.live.k = this.playing ? 0 : 1;
      if (!this.playing) {
        this.live.now = spec;
        this.live.L = [];
        this.live.R = [];
        this.warmLive();
      }
      this.hill.configure({ slope: o.slope, half: 11, run: o.run });
    }
    this.rig.setPolesVisible(spec.poles);
    this.render();
  }

  private warmLive() {
    // 先滑出一段轨迹，画面一出来就有弯
    for (let i = 0; i < 260; i++) this.stepLive(1 / 30);
  }

  private stepLive(dt: number): Channels {
    const l = this.live!;
    if (l.k < 1) {
      l.k = Math.min(1, l.k + dt / 1.1);
      const t = smooth(l.k);
      const now: Timed = { ...l.to };
      (Object.keys(l.to) as (keyof Timed)[]).forEach((key) => {
        const a = l.from[key];
        const b = l.to[key];
        if (typeof a === 'number' && typeof b === 'number') (now as unknown as Record<string, number>)[key] = lerp(a, b, t);
      });
      const wa = l.from.wedge;
      const wb = l.to.wedge;
      const at = (w: TurnSpec['wedge'], q: number) => (typeof w === 'number' ? w : w(q));
      now.wedge = (q) => lerp(at(wa, q), at(wb, q), t);
      now.inside = mixInside(l.from.inside, l.to.inside, t);
      l.now = l.k >= 1 ? l.to : now;
    }
    l.phase += dt / l.now.T;
    const c = turnChannels(l.now, fract(l.phase));
    l.x += Math.sin(c.dir) * c.speed * dt;
    l.z += Math.cos(c.dir) * c.speed * dt;
    // 慢慢拉回雪道中线，避免参数渐变后跑偏
    l.x *= 1 - 0.05 * dt;
    c.x = l.x;
    c.z = l.z;
    l.time += dt;
    for (const s of ['L', 'R'] as const) {
      const last = l[s][l[s].length - 1];
      l[s].push({ ...follow(trackPoint(c, s), last), t: l.time, j: (last?.j ?? 0) + 1 });
      if (l[s].length > 400) l[s].shift();
    }
    return c;
  }

  /* ------------------------------------------------------------ 播放 */

  play() {
    this.playing = true;
    this.wake();
  }
  /** 只停住动作。正在进行的镜头、对错切换会继续放完，不会冻在半路 */
  pause() {
    this.playing = false;
    this.ease();
  }
  get isPlaying() {
    return this.playing;
  }
  setSpeed(s: number) {
    this.speed = s;
  }
  /** 跳到某个相位（保持当前循环数） */
  seek(phase: number) {
    this.u = Math.floor(this.u) + clamp(phase, 0, 0.9999);
    this.hold = 0;
    if (!this.playing) this.render();
  }
  get phase() {
    return this.live ? fract(this.live.phase) : fract(this.u);
  }

  private wake() {
    if (this.raf || this.disposed || this.asleep) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }
  private loop = (now: number) => {
    this.raf = 0;
    // 上限 0.1 秒：慢到每秒 10 帧也按真实速度放；从后台切回来时不会猛跳一大段
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.advance(dt, this.playing);
    // 回调里可能已经重新开了循环，或者销毁了画面
    if (!this.raf && !this.disposed && (this.playing || !this.settled)) this.raf = requestAnimationFrame(this.loop);
  };

  /** 播放时由循环慢慢过渡；停着时补放一段过渡。系统要求减弱动态效果时直接到位 */
  private ease() {
    if (this.playing || this.disposed) return;
    if (this.calm.matches) this.settle();
    else this.wake();
  }
  /** 所有过渡直接到位，并画一帧。刚打开画面、生成静态图时用 */
  settle() {
    this.blend = this.blendTo;
    this.tuningNow = { ...this.tuning };
    this.shiftNow = this.shift;
    this.cam = this.goal();
    this.frame();
  }
  private get settled(): boolean {
    const g = this.goal();
    const close = (a: number, b: number, e: number) => Math.abs(a - b) < e;
    return (
      this.blend === this.blendTo &&
      (Object.keys(this.tuning) as (keyof Tuning)[]).every((n) => close(this.tuning[n], this.tuningNow[n], 0.002)) &&
      (!this.live || this.live.k >= 1) &&
      this.shift.every((x, i) => close(x, this.shiftNow[i], 0.0005)) &&
      close(this.nearest(g.az, this.cam.az), this.cam.az, 0.05) &&
      close(g.el, this.cam.el, 0.05) &&
      close(g.r, this.cam.r, 0.004) &&
      close(g.y, this.cam.y, 0.002)
    );
  }

  /** 推进 dt 秒并画一帧；run 为 false 时动作不走，只放过渡。工具脚本也直接调用 */
  advance(dt: number, run = true) {
    // 首页换级别换到一半：让它换完再停
    const moving = run || (!!this.live && this.live.k < 1);
    if (moving) this.clock += dt;
    const k = 1 - Math.exp(-dt * 7);
    this.blend += (this.blendTo - this.blend) * k;
    if (Math.abs(this.blend - this.blendTo) < 0.002) this.blend = this.blendTo;
    (Object.keys(this.tuning) as (keyof Tuning)[]).forEach((n) => (this.tuningNow[n] += (this.tuning[n] - this.tuningNow[n]) * k));
    if (this.motion && moving) {
      if (this.hold > 0) this.hold -= dt;
      else {
        const next = this.u + (dt * this.speed) / this.motion.T;
        if (this.motion.loop === 'once' && Math.floor(next) > Math.floor(this.u)) {
          // 单段动作：停在最后一拍，再从头来
          this.u = Math.floor(this.u) + 0.9999;
          if (this.hold === 0) this.hold = 0.9;
          else {
            this.hold = 0;
            this.u = Math.floor(this.u) + 1;
            this.focusInit = false;
          }
        } else this.u = next;
      }
    }
    this.render(dt, moving);
  }

  /* ------------------------------------------------------------ 视角 */

  setView(name: ViewName) {
    this.view = { ...VIEWS[name] };
    this.orbit = { az: 0, el: 0 };
    // 就近转过去
    this.cam.az = this.nearest(this.cam.az, this.goalAz());
    this.ease();
  }
  setFocus(p: Part | null, near = 1) {
    this.part = p;
    this.near = near;
    this.rig.setFocus(p);
    this.ease();
  }
  private goal() {
    const narrow = this.w / this.h < 0.95 ? 1.08 : 1;
    const wide = this.view.y ?? 0.8;
    const [cy, ck] = this.part ? CLOSE_UP[this.part] : [wide, 1];
    const [y, k] = [lerp(wide, cy, this.near), lerp(1, ck, this.near)];
    const top = this.view.el > 60;
    return {
      az: this.goalAz(),
      el: this.view.el + this.orbit.el,
      r: this.view.r * (this.opts.zoom ?? 1) * this.reach * narrow * (top ? lerp(1, k, 0.55) : k),
      y: top ? 0.5 : y,
    };
  }
  setOverlays(list: Overlay[]) {
    this.overlays.set(list);
    this.ease();
  }

  private goalAz(): number {
    return azOf(this.view, this.motion?.face, this.pose?.ch.dir ?? 0) + this.orbit.az;
  }
  private nearest(a: number, b: number) {
    return b + (mod(a - b + 180, 360) - 180);
  }

  private bindOrbit() {
    const el = this.canvas;
    let id = -1;
    let px = 0;
    let py = 0;
    const down = (e: PointerEvent) => {
      if (id !== -1) return;
      id = e.pointerId;
      px = e.clientX;
      py = e.clientY;
      el.setPointerCapture(id);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      this.orbitBy(-(e.clientX - px) * 0.4, (e.clientY - py) * 0.22);
      px = e.clientX;
      py = e.clientY;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === id) id = -1;
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    this.cleanup.push(() => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    });
  }

  orbitBy(az: number, el: number) {
    this.orbit.az += az;
    this.orbit.el = clamp(this.orbit.el + el, 3 - this.view.el, 84 - this.view.el);
    this.opts.onOrbit?.();
    if (!this.playing) {
      this.cam.az = this.goalAz();
      this.cam.el = this.view.el + this.orbit.el;
      this.render();
    }
  }

  /* ------------------------------------------------------------ 绘制 */

  resize() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.pxScale = (h * this.renderer.getPixelRatio()) / (2 * Math.tan((this.camera.fov * DEG) / 2));
    this.hill.spray.setScale(this.pxScale);
    this.frame();
  }

  setShift(right: number, up: number) {
    this.shift = [right, up];
    this.ease();
  }

  private project() {
    const { w, h } = this;
    const [right, up] = this.shiftNow;
    this.camera.aspect = w / h;
    if (right || up) this.camera.setViewOffset(w, h, -w * right, h * up, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  private frame() {
    this.project();
    this.render();
  }

  /** 雪面不是玻璃：速度越快，膝盖越要跟着细小的起伏一收一放 */
  private absorb(c: Channels, t: number): Channels {
    const wave = Math.sin(t * 10.7) + 0.6 * Math.sin(t * 17.3 + 1) + 0.4 * Math.sin(t * 26.9 + 2);
    c.flex += 0.011 * clamp((c.speed - 2) / 5, 0, 1.2) * wave;
    return c;
  }

  private channels(dt: number): Channels | null {
    if (this.live) return this.absorb(dt > 0 ? this.stepLive(dt * this.speed) : this.liveNow(), this.live.time);
    if (!this.motion) return null;
    let c = sampleMotion(this.motion, this.u);
    if (this.blend > 0 && this.wrong) {
      const b = sampleMotion(this.wrong, this.u);
      b.x = c.x;
      b.z = c.z;
      c = mixChannels(c, b, this.blend);
    }
    return this.absorb(tune(c, this.tuningNow), this.u * this.motion.T);
  }
  private liveNow(): Channels {
    const l = this.live!;
    const c = turnChannels(l.now, fract(l.phase));
    c.x = l.x;
    c.z = l.z;
    return c;
  }

  render(dt = 0, moving = true) {
    if (this.disposed) return;
    const c = this.channels(moving ? dt : 0);
    if (!c) return;
    const p = solvePose(c);
    this.pose = p;
    if (this.asleep) return;
    this.rig.apply(p, this.clock);
    this.overlays.update(p, footOf(p, this.part));
    this.hill.follow(p);
    this.updateCamera(p, dt);
    this.hill.cull(this.camera);
    this.marks(c);
    this.renderer.render(this.hill.scene, this.camera);
    this.opts.onTick?.({ phase: this.phase, pose: p, anchor: this.anchor(p) });
  }

  /** 雪痕和扬雪 */
  private marks(c: Channels) {
    const { trackL, trackR, spray } = this.hill;
    const l = this.live;
    const t = this.blend > 0.5 && this.wrongTable ? this.wrongTable : this.table;
    for (const [side, ribbon] of [['L', trackL], ['R', trackR]] as const) {
      ribbon.begin(this.eye, this.pxScale);
      if (l) l[side].forEach((p, i, all) => ribbon.add(p, 0, 0, i < all.length - 1 ? p.j : undefined));
      else t!.walk(this.u, side, c, ribbon.add);
      // 身后最远的三成慢慢淡掉；单段动作从站着开始，不用淡
      const [from, to] = l ? [l[side][0].j, l[side][l[side].length - 1].j] : t!.span(this.u);
      ribbon.end(l || this.motion!.loop === 'cycle' ? [from, from + (to - from) * 0.3] : undefined);
    }
    if (l)
      spray.update(l.time, (age, side, visit) => {
        // 最近的一段是按时间顺序存的，往回数就行
        const list = l[side];
        for (let i = list.length - 1; i >= 0; i--)
          if (l.time - list[i].t >= age) {
            visit(list[i], 0, 0);
            return;
          }
      });
    else {
      const T = this.motion!.T;
      spray.update(this.u * T, (age, side, visit) => t!.past(this.u - age / T, this.u, side, visit));
    }
  }

  private updateCamera(p: Pose, dt: number) {
    const goal = this.goal();
    const k = dt > 0 ? 1 - Math.exp(-dt * 5.5) : this.focusInit ? 0 : 1;
    this.cam.az += (this.nearest(goal.az, this.cam.az) - this.cam.az) * k;
    this.cam.el += (goal.el - this.cam.el) * k;
    this.cam.r += (goal.r - this.cam.r) * k;
    this.cam.y += (goal.y - this.cam.y) * k;
    if (this.shift.some((x, i) => x !== this.shiftNow[i])) {
      this.shiftNow = this.shiftNow.map((x, i) => (Math.abs(this.shift[i] - x) < 0.0005 ? this.shift[i] : x + (this.shift[i] - x) * k)) as Shift;
      this.project();
    }

    const tx = lerp(p.support[0], p.com[0], 0.5);
    const tz = lerp(p.support[2], p.com[2], 0.5);
    if (!this.focusInit) {
      this.focusPt.set(tx, 0, tz);
      this.focusInit = true;
    } else if (dt > 0) {
      const kf = 1 - Math.exp(-dt * 9);
      this.focusPt.x += (tx - this.focusPt.x) * kf;
      this.focusPt.z += (tz - this.focusPt.z) * kf;
    } else this.focusPt.set(tx, 0, tz);

    const a = this.cam.az * DEG;
    const e = this.cam.el * DEG;
    const { x, z } = this.focusPt;
    const r = this.cam.r;
    this.eye.set(x + Math.sin(a) * Math.cos(e) * r, this.cam.y + Math.sin(e) * r, z + Math.cos(a) * Math.cos(e) * r);
    this.hill.toWorld(this.eye.x, this.eye.y, this.eye.z, this.camera.position);
    this.hill.toWorld(x, this.cam.y, z, this.v);
    // 平看时天在上面；俯视时雪面占满画面，改用垂直雪面的方向，不然从别的方位往下看，画面会歪
    const flat = smooth((this.cam.el - 40) / 30);
    this.hill.toWorld(0, flat, 0, this.camera.up).sub(this.hill.toWorld(0, 0, 0, this.n));
    this.camera.up.y += 1 - flat;
    this.camera.lookAt(this.v);
    this.camera.updateMatrixWorld();
  }

  private anchor(p: Pose) {
    const { knee, ankle } = p.leg[footOf(p, this.part)];
    const at: Record<Part, V3> = {
      chest: [lerp(p.waist[0], p.neck[0], 0.6), lerp(p.waist[1], p.neck[1], 0.6), lerp(p.waist[2], p.neck[2], 0.6)],
      hips: p.pelvis,
      hands: p.arm[handOf(p)].hand,
      knees: knee,
      shins: ankle,
      feet: ankle,
      outside: ankle,
      inside: ankle,
      lower: ankle,
      upper: ankle,
      head: p.head,
    };
    if (!this.part) return { x: 0, y: 0, on: false };
    const q = at[this.part];
    this.hill.toWorld(q[0], q[1], q[2], this.v).project(this.camera);
    return { x: ((this.v.x + 1) / 2) * this.w, y: ((1 - this.v.y) / 2) * this.h, on: true };
  }

  dispose() {
    this.disposed = true;
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.rig.dispose();
    this.hill.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
