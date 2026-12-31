import {
  AmbientLight, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, DynamicDrawUsage, Fog,
  Frustum, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PerspectiveCamera, PlaneGeometry,
  Quaternion, RepeatWrapping, Scene, Sphere, SphereGeometry, SRGBColorSpace, Texture, Vector3,
} from 'three';
import { Forest, forest, ridges, seeded, sky } from './backdrop';
import { SKI } from './body';
import { DEG, headingFwd, headingLeft, mod } from './math';
import type { Motion, Prop } from './motion';
import { C } from './palette';
import type { Pose, Side } from './pose';
import { SUN, Spray, TrackRibbon } from './snow';

const PLANE = 130;
const TILE = 5; // 压雪车一个车道 5 米

/** 压雪车纹路：沿滚落线的细条，一眼就能看出哪边是山下 */
function corduroy(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 512, 512);
  const lanes = 40;
  const w = 512 / lanes;
  for (let i = 0; i < lanes; i++) {
    const gr = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.55, '#fafcfd');
    gr.addColorStop(0.8, '#e9f0f5');
    gr.addColorStop(1, '#ffffff');
    g.fillStyle = gr;
    g.fillRect(i * w, 0, w + 0.5, 512);
  }
  // 车道接缝
  g.fillStyle = 'rgba(176,199,215,0.55)';
  g.fillRect(0, 0, 5, 512);
  // 碎雪粒：提供速度感
  const r = seeded(7);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.9)' : 'rgba(188,207,221,0.6)';
    g.fillRect(r() * 512, r() * 512, 1.5 + r() * 2.5, 2 + r() * 7);
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  t.repeat.set(PLANE / TILE, PLANE / TILE);
  return t;
}

/* ---------------------------------------------------------------- 山坡 */

const RUN_COLOR = { flat: C.runGreen, green: C.runGreen, blue: C.runBlue, black: C.runBlack } as const;
export type Run = keyof typeof RUN_COLOR;
const KINDS = ['bar', 'stub', 'line'] as const satisfies readonly Prop['kind'][];

export class Hill {
  readonly scene = new Scene();
  /** 坡面坐标系：所有滑行内容都放在这里，再整体倾斜 */
  readonly slope = new Group();
  readonly trackL = new TrackRibbon();
  readonly trackR = new TrackRibbon();
  readonly spray = new Spray();
  readonly sun: DirectionalLight;
  private readonly snow: Mesh;
  private readonly tex: CanvasTexture;
  private readonly forest: Forest;
  private readonly stakes: InstancedMesh;
  private readonly discs: InstancedMesh;
  private readonly discMat: MeshLambertMaterial;
  /** 天空和远山：一直在远处，跟着人平移 */
  readonly far = new Group();
  private half = 9;
  private tilt = 0;
  private static readonly TREES = 96;
  private static readonly TREE_TILE = 88;
  private static readonly STAKE_GAP = 11;
  private static readonly STAKES = 14;
  /** 离镜头不到这么远（米）的标志杆不画 */
  private static readonly CLEAR = 4.5;
  private static readonly PROPS = 24;
  /** 横在雪上的杖、插在雪里的短桩 */
  private readonly props: Record<Prop['kind'], InstancedMesh>;
  private laid: Pick<Motion, 'props' | 'drift' | 'loop'> = { drift: [0, 0], loop: 'once' };
  private lane = 0;

  constructor() {
    this.scene.fog = new Fog(new Color(C.sky), 26, 78);
    this.scene.add(new HemisphereLight(0xf2f9ff, 0xd9e2e8, 1.55), new AmbientLight(0xffffff, 0.16));
    const sun = new DirectionalLight(0xfff8ec, 2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -2.6;
    sc.right = sc.top = 2.6;
    sc.near = 1;
    sc.far = 16;
    sun.shadow.bias = -0.0012;
    sun.shadow.normalBias = 0.022;
    sun.shadow.radius = 3;
    this.sun = sun;
    this.scene.add(sun, sun.target, this.slope, this.far);
    this.far.add(sky(), ridges());

    this.tex = corduroy();
    const g = new PlaneGeometry(PLANE, PLANE);
    g.rotateX(-Math.PI / 2);
    this.snow = new Mesh(g, new MeshLambertMaterial({ map: this.tex, color: C.snow }));
    this.snow.receiveShadow = true;
    this.slope.add(this.snow, this.trackL.mesh, this.trackR.mesh, this.spray.root);

    this.forest = forest(Hill.TREES, Hill.TREE_TILE);
    this.slope.add(this.forest.shadows, ...this.forest.trees);

    // 雪道边的标志杆：圆牌颜色就是雪道难度
    this.stakes = new InstancedMesh(new CylinderGeometry(0.028, 0.028, 1.7, 10).translate(0, 0.85, 0), new MeshLambertMaterial({ color: 0xff7a3c }), Hill.STAKES * 2);
    this.discMat = new MeshLambertMaterial({ color: C.runBlue });
    const disc = new CylinderGeometry(0.25, 0.25, 0.045, 24);
    disc.rotateX(Math.PI / 2).translate(0, 1.72, 0);
    this.discs = new InstancedMesh(disc, this.discMat, Hill.STAKES * 2);
    this.stakes.frustumCulled = this.discs.frustumCulled = false;
    this.slope.add(this.stakes, this.discs);

    const prop = (geo: BufferGeometry, color: number) => {
      const m = new InstancedMesh(geo, new MeshLambertMaterial({ color }), Hill.PROPS);
      m.castShadow = true;
      m.frustumCulled = m.visible = false;
      this.slope.add(m);
      return m;
    };
    this.props = {
      bar: prop(new CylinderGeometry(0.016, 0.016, 1.24, 8).rotateZ(Math.PI / 2).translate(0, 0.022, 0), C.pine),
      stub: prop(new CylinderGeometry(0.024, 0.036, 0.42, 12).translate(0, 0.21, 0), 0xff7a3c),
      line: prop(new PlaneGeometry(2.4, 0.045).rotateX(-Math.PI / 2).translate(0, 0.004, 0), 0x7fa3b8),
    };
  }

  /** 左右弯不一样大的，每一圈都往旁边偏几米。雪道跟着斜过去：往山下一米，往旁边挪多少米。不然播上一分钟，人就滑进树林了 */
  static laneOf(m: Pick<Motion, 'drift' | 'loop'>): number {
    return m.loop === 'cycle' && m.drift[1] > 1 ? m.drift[0] / m.drift[1] : 0;
  }

  configure(o: { slope: number; half: number; run: Run }) {
    this.tilt = o.slope * DEG;
    this.half = o.half;
    this.slope.rotation.x = this.tilt;
    this.slope.updateMatrixWorld(true);
    this.discMat.color.set(RUN_COLOR[o.run]);
    this.lastTile = NaN;
  }

  /** 摆上这个动作要用的东西 */
  lay(m: Pick<Motion, 'props' | 'drift' | 'loop'>) {
    this.laid = m;
    this.lane = Hill.laneOf(m);
    this.lastTile = NaN;
    for (const k of KINDS) this.props[k].visible = !!m.props?.some((o) => o.kind === k);
  }

  toWorld(x: number, y: number, z: number, out: Vector3): Vector3 {
    const c = Math.cos(this.tilt);
    const s = Math.sin(this.tilt);
    return out.set(x, y * c - z * s, y * s + z * c);
  }

  private lastTile = NaN;
  /** 每棵树此刻的位置和大小，以及连同树影在内的包围球 */
  private readonly stand = Array.from({ length: Hill.TREES }, () => ({ tree: new Matrix4(), shadow: new Matrix4(), ball: new Sphere() }));
  /** 每根标志杆此刻插在哪 */
  private readonly posts = Array.from({ length: Hill.STAKES * 2 }, () => new Vector3());
  private readonly frustum = new Frustum();
  private readonly m4 = new Matrix4();
  private readonly q = new Quaternion();
  private readonly turn = new Quaternion();
  private readonly sv = new Vector3();
  private readonly pv = new Vector3();

  /** 让雪面、树、标志杆跟着滑手循环 */
  follow(p: Pose) {
    const { x, z } = p.ch;
    this.snow.position.set(x, 0, z);
    this.tex.offset.set(mod(x / TILE, 1), mod(-z / TILE, 1));
    this.toWorld(p.support[0], 0.6, p.support[2], this.sun.target.position);
    this.sun.position.copy(this.sun.target.position).add(this.pv.set(SUN.x, SUN.y, SUN.z));
    this.sun.target.updateMatrixWorld();
    this.toWorld(x, 0, z, this.far.position);

    const tile = Math.floor(z / 4);
    if (tile === this.lastTile) return;
    this.lastTile = tile;
    // 树和标志杆竖直往上长，不垂直于坡面
    this.q.setFromAxisAngle(this.pv.set(1, 0, 0), -this.tilt);
    const T = Hill.TREE_TILE;
    this.forest.at.forEach((t, i) => {
      const one = this.stand[i];
      const zz = z - 0.62 * T + mod(t.z - (z - 0.62 * T), T);
      const xx = this.lane * zz + t.x + Math.sign(t.x) * this.half;
      this.turn.setFromAxisAngle(this.sv.set(0, 1, 0), t.turn).premultiply(this.q);
      one.tree.compose(this.pv.set(xx, -0.12, zz), this.turn, this.sv.setScalar(t.s));
      one.shadow.makeScale(t.s, 1, t.s).setPosition(xx, 0.012, zz);
      this.toWorld(xx, 1.7 * t.s, zz, one.ball.center);
      one.ball.radius = 3.4 * t.s;
    });
    const G = Hill.STAKE_GAP;
    const z0 = Math.floor(z / G) - Math.floor(Hill.STAKES * 0.6);
    for (let i = 0; i < Hill.STAKES; i++) {
      [-1, 1].forEach((s, k) => {
        this.posts[i * 2 + k].set(this.lane * (z0 + i) * G + s * this.half, 0, (z0 + i) * G);
      });
    }
    this.place(z);
  }

  /** 摆的东西跟着循环往山下重复：身后留一点，身前多摆一些 */
  private place(z: number) {
    const { props = [], loop, drift } = this.laid;
    const seat = { bar: 0, stub: 0, line: 0 };
    for (const o of props) {
      const lap = loop === 'cycle' ? Math.max(1, drift[1]) : Infinity;
      const [from, to] = lap === Infinity ? [0, 0] : [Math.ceil((z - 12 - o.at[1]) / lap), Math.floor((z + 28 - o.at[1]) / lap)];
      for (let k = from; k <= to && seat[o.kind] < Hill.PROPS; k++) {
        this.m4.compose(this.pv.set(o.at[0] + drift[0] * k, 0, o.at[1] + drift[1] * k), o.kind === 'stub' ? this.q : this.turn.identity(), this.sv.setScalar(1));
        this.props[o.kind].setMatrixAt(seat[o.kind]++, this.m4);
      }
    }
    for (const k of KINDS) {
      this.props[k].count = seat[k];
      this.props[k].instanceMatrix.needsUpdate = true;
    }
  }

  /** 镜头外的树不画：一圈九十多棵，同时看得见的不到一半。太近的标志杆也不画：侧面看时一根从镜头跟前擦过，能挡住半个画面 */
  cull(camera: PerspectiveCamera) {
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const { trees, shadows, at } = this.forest;
    const seat = [0, 0];
    let n = 0;
    at.forEach((t, i) => {
      const one = this.stand[i];
      if (!this.frustum.intersectsSphere(one.ball)) return;
      trees[t.kind].setMatrixAt(seat[t.kind]++, one.tree);
      shadows.setMatrixAt(n++, one.shadow);
    });
    trees.forEach((im, k) => (im.count = seat[k]));
    shadows.count = n;
    let k = 0;
    for (const at of this.posts) {
      // 远近只按镜头正前方量：侧面看时镜头和人并排走，一根杆从进画面到出画面都一样远，不会半路消失
      const away = -this.toWorld(at.x, 0.85, at.z, this.pv).applyMatrix4(camera.matrixWorldInverse).z;
      if (away < Hill.CLEAR) continue;
      this.m4.compose(at, this.q, this.sv.setScalar(1));
      this.stakes.setMatrixAt(k, this.m4);
      this.discs.setMatrixAt(k++, this.m4);
    }
    this.stakes.count = this.discs.count = k;
    [...trees, shadows, this.stakes, this.discs].forEach((im) => (im.instanceMatrix.needsUpdate = true));
  }

  dispose() {
    this.scene.traverse((o: Object3D) => {
      const m = o as Mesh;
      if (!m.geometry) return;
      m.geometry.dispose();
      for (const x of Array.isArray(m.material) ? m.material : [m.material]) {
        (x as { map?: Texture | null }).map?.dispose();
        x.dispose();
      }
    });
    this.sun.dispose();
  }
}

/* -------------------------------------------------------------- 辅助线 */

const flat = (color: number) =>
  new MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: true, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });

function arrowGeo(r0: number, r1: number, half: number): BufferGeometry {
  const head = half * 2.7;
  const neck = r1 - head * 1.25;
  const g = new BufferGeometry();
  g.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array([-half, 0, r0, half, 0, r0, half, 0, neck, -half, 0, neck, -head, 0, neck, head, 0, neck, 0, 0, r1]),
      3,
    ),
  );
  g.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5]);
  return g;
}

/** load 由界面画成仪表，不在三维场景里 */
export type Overlay = 'facing' | 'com' | 'edge' | 'fall' | 'load';

export class Overlays {
  readonly root = new Group();
  private readonly chest: Mesh;
  private readonly ski: Mesh;
  private readonly fall = new Group();
  private readonly com = new Group();
  private readonly ball: Mesh;
  private readonly rod: Mesh;
  private readonly wedge: Mesh;
  private readonly wedgePos = new Float32Array(20 * 3);
  private active = new Set<Overlay>();

  constructor() {
    this.chest = new Mesh(arrowGeo(0.45, 1.2, 0.05), flat(C.pine));
    this.ski = new Mesh(arrowGeo(1.0, 1.4, 0.05), flat(C.hot));
    const dash = new PlaneGeometry(0.07, 0.5).rotateX(-Math.PI / 2);
    const dm = flat(C.pine);
    dm.opacity = 0.42;
    for (let i = -7; i < 9; i++) {
      const m = new Mesh(dash, dm);
      m.position.set(0, 0, i * 1.0);
      this.fall.add(m);
    }
    this.ball = new Mesh(new SphereGeometry(0.055, 16, 12), new MeshBasicMaterial({ color: C.hot, depthTest: false }));
    this.rod = new Mesh(new CylinderGeometry(0.012, 0.012, 1, 8).translate(0, 0.5, 0), new MeshBasicMaterial({ color: C.hot, depthTest: false }));
    this.ball.renderOrder = this.rod.renderOrder = 6;
    this.com.add(this.ball, this.rod);
    const wg = new BufferGeometry();
    wg.setAttribute('position', new BufferAttribute(this.wedgePos, 3).setUsage(DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 1; i < 18; i++) idx.push(0, i, i + 1);
    wg.setIndex(idx);
    this.wedge = new Mesh(wg, new MeshBasicMaterial({ color: C.hot, transparent: true, opacity: 0.55, side: DoubleSide, depthTest: false }));
    this.wedge.renderOrder = 5;
    this.wedge.frustumCulled = false;
    this.root.add(this.chest, this.ski, this.fall, this.com, this.wedge);
    this.set([]);
  }

  set(list: Overlay[]) {
    this.active = new Set(list);
    this.chest.visible = this.ski.visible = this.active.has('facing');
    this.fall.visible = this.active.has('fall') || this.active.has('facing');
    this.com.visible = this.active.has('com');
    this.wedge.visible = this.active.has('edge');
  }

  /** foot：立刃的扇形画在哪只脚的板子上 */
  update(p: Pose, foot: Side) {
    const [sx, , sz] = p.support;
    const y = 0.02;
    if (this.chest.visible) {
      this.chest.position.set(sx, y + 0.004, sz);
      this.chest.rotation.y = p.ch.torsoYaw;
      this.ski.position.set(sx, y, sz);
      this.ski.rotation.y = p.yaw;
    }
    if (this.fall.visible) this.fall.position.set(sx, y - 0.006, Math.round(sz));
    if (this.com.visible) {
      this.ball.position.fromArray(p.com);
      const s = new Vector3(sx, 0.03, sz);
      const d = new Vector3().fromArray(p.com).sub(s);
      const L = d.length();
      this.rod.position.copy(s);
      this.rod.scale.y = L;
      this.rod.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.divideScalar(L));
    }
    if (this.wedge.visible) {
      const ski = p.ski[foot];
      const f = headingFwd(ski.yaw);
      const l = headingLeft(ski.yaw);
      const e = ski.edge;
      // 扇形画在板底和雪面之间，朝弯外张开
      const sg = -Math.sign(e || 1);
      const R = 0.42;
      const off = 0.3;
      const edgeX = Math.sign(e || 1) * SKI.waistHalf;
      const ox = ski.origin[0] + f[0] * off + l[0] * edgeX * Math.cos(e);
      const oz = ski.origin[2] + f[2] * off + l[2] * edgeX * Math.cos(e);
      const oy = Math.max(0.01, ski.origin[1] - Math.abs(Math.sin(e)) * SKI.waistHalf + 0.01);
      const w = this.wedgePos;
      w[0] = ox;
      w[1] = oy;
      w[2] = oz;
      for (let i = 0; i <= 18; i++) {
        const a = (i / 18) * Math.abs(e);
        const c = Math.cos(a) * R * sg;
        w[(i + 1) * 3] = ox + l[0] * c;
        w[(i + 1) * 3 + 1] = oy + Math.sin(a) * R;
        w[(i + 1) * 3 + 2] = oz + l[2] * c;
      }
      (this.wedge.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    }
  }
}
