import {
  AmbientLight, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide,
  DynamicDrawUsage, Fog, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D,
  PlaneGeometry, Quaternion, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, Vector3,
} from 'three';
import { SKI } from './body';
import { DEG, headingFwd, headingLeft, mod } from './math';
import { C } from './palette';
import type { Pose } from './pose';
import type { TrackPoint } from './track';

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

/* ---------------------------------------------------------------- 轨迹 */

const TRACK_MAX = 420;

export class TrackRibbon {
  readonly mesh: Mesh;
  private readonly pos = new Float32Array(TRACK_MAX * 2 * 3);
  private readonly col = new Float32Array(TRACK_MAX * 2 * 4);
  private readonly pa: BufferAttribute;
  private readonly ca: BufferAttribute;
  private readonly tint = new Color(0x7ea3bd);

  constructor() {
    const g = new BufferGeometry();
    this.pa = new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage) as BufferAttribute;
    this.ca = new BufferAttribute(this.col, 4).setUsage(DynamicDrawUsage) as BufferAttribute;
    g.setAttribute('position', this.pa);
    g.setAttribute('color', this.ca);
    const idx: number[] = [];
    for (let i = 0; i < TRACK_MAX - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    g.setIndex(idx);
    const m = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  update(points: TrackPoint[], fadeTail: boolean) {
    const n = Math.min(points.length, TRACK_MAX);
    const { r, g, b } = this.tint;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      const o = i * 6;
      this.pos[o] = p.x + p.px * p.w;
      this.pos[o + 1] = 0.006;
      this.pos[o + 2] = p.z + p.pz * p.w;
      this.pos[o + 3] = p.x - p.px * p.w;
      this.pos[o + 4] = 0.006;
      this.pos[o + 5] = p.z - p.pz * p.w;
      const a = p.a * (fadeTail ? Math.min(1, i / (n * 0.3)) : 1);
      const c = i * 8;
      this.col[c] = this.col[c + 4] = r;
      this.col[c + 1] = this.col[c + 5] = g;
      this.col[c + 2] = this.col[c + 6] = b;
      this.col[c + 3] = this.col[c + 7] = a;
    }
    this.pa.needsUpdate = true;
    this.ca.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.max(0, (n - 1) * 6));
  }
}

/* ---------------------------------------------------------------- 山坡 */

const RUN_COLOR = { flat: C.runGreen, green: C.runGreen, blue: C.runBlue, black: C.runBlack } as const;
export type Run = keyof typeof RUN_COLOR;

export class Hill {
  readonly scene = new Scene();
  /** 坡面坐标系：所有滑行内容都放在这里，再整体倾斜 */
  readonly slope = new Group();
  readonly trackL = new TrackRibbon();
  readonly trackR = new TrackRibbon();
  readonly sun: DirectionalLight;
  private readonly snow: Mesh;
  private readonly tex: CanvasTexture;
  private readonly trees: InstancedMesh[] = [];
  private readonly treeAt: { x: number; z: number; s: number }[] = [];
  private readonly stakes: InstancedMesh;
  private readonly discs: InstancedMesh;
  private readonly discMat: MeshLambertMaterial;
  private readonly ridges = new Group();
  private half = 9;
  private tilt = 0;
  private static readonly TREE_TILE = 84;
  private static readonly STAKE_GAP = 11;
  private static readonly STAKES = 14;

  constructor() {
    const sky = new Color(C.sky);
    this.scene.background = sky;
    this.scene.fog = new Fog(sky, 26, 74);
    this.scene.add(new HemisphereLight(0xf2f9ff, 0xaec9dc, 1.55), new AmbientLight(0xffffff, 0.16));
    const sun = new DirectionalLight(0xfff8ec, 2.05);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -2.6;
    sc.right = sc.top = 2.6;
    sc.near = 1;
    sc.far = 16;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.012;
    sun.shadow.radius = 3;
    this.sun = sun;
    this.scene.add(sun, sun.target, this.slope);

    this.tex = corduroy();
    const g = new PlaneGeometry(PLANE, PLANE);
    g.rotateX(-Math.PI / 2);
    this.snow = new Mesh(g, new MeshLambertMaterial({ map: this.tex, color: C.snow }));
    this.snow.receiveShadow = true;
    this.slope.add(this.snow, this.trackL.mesh, this.trackR.mesh);

    // 松树
    const mats = [new MeshLambertMaterial({ color: C.pineTree }), new MeshLambertMaterial({ color: 0x2b6657 })];
    const count = 84;
    const cones = [
      new ConeGeometry(1.05, 1.9, 7).translate(0, 1.35, 0),
      new ConeGeometry(0.82, 1.6, 7).translate(0, 2.35, 0),
      new ConeGeometry(0.55, 1.3, 7).translate(0, 3.25, 0),
    ];
    cones.forEach((c, i) => {
      const im = new InstancedMesh(c, mats[i % 2], count);
      im.frustumCulled = false;
      this.trees.push(im);
      this.slope.add(im);
    });
    const r = seeded(21);
    for (let i = 0; i < count; i++) {
      const s = i % 2 ? 1 : -1;
      this.treeAt.push({ x: s * (3 + Math.pow(r(), 1.4) * 22), z: r() * Hill.TREE_TILE, s: 0.7 + r() * 0.75 });
    }

    // 雪道边的标志杆：圆牌颜色就是雪道难度
    this.stakes = new InstancedMesh(new CylinderGeometry(0.035, 0.035, 1.7, 8).translate(0, 0.85, 0), new MeshLambertMaterial({ color: 0xff7a3c }), Hill.STAKES * 2);
    this.discMat = new MeshLambertMaterial({ color: C.runBlue });
    const disc = new CylinderGeometry(0.27, 0.27, 0.05, 24);
    disc.rotateX(Math.PI / 2).translate(0, 1.72, 0);
    this.discs = new InstancedMesh(disc, this.discMat, Hill.STAKES * 2);
    this.stakes.frustumCulled = this.discs.frustumCulled = false;
    this.slope.add(this.stakes, this.discs);

    // 远山剪影
    this.scene.add(this.ridges);
    [
      { rad: 92, h: 17, base: -26, color: 0xcfe2ed, seed: 3 },
      { rad: 84, h: 10, base: -26, color: C.ridge, seed: 11 },
    ].forEach((d) => this.ridges.add(this.ridge(d)));
  }

  private ridge({ rad, h, base, color, seed }: { rad: number; h: number; base: number; color: number; seed: number }) {
    const r = seeded(seed);
    const n = 72;
    const hs = Array.from({ length: n }, (_, i) => h * (0.45 + 0.55 * Math.abs(Math.sin(i * 0.37 + seed)) * (0.6 + 0.4 * r())));
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const y = hs[i % n];
      pos.push(Math.sin(a) * rad, base, Math.cos(a) * rad, Math.sin(a) * rad, y, Math.cos(a) * rad);
      if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    const m = new Mesh(g, new MeshBasicMaterial({ color, fog: false, side: DoubleSide, depthWrite: false }));
    m.renderOrder = -2;
    m.frustumCulled = false;
    return m;
  }

  configure(o: { slope: number; half: number; run: Run }) {
    this.tilt = o.slope * DEG;
    this.half = o.half;
    this.slope.rotation.x = this.tilt;
    this.slope.updateMatrixWorld(true);
    this.discMat.color.set(RUN_COLOR[o.run]);
    this.lastTile = NaN;
  }

  toWorld(x: number, y: number, z: number, out: Vector3): Vector3 {
    const c = Math.cos(this.tilt);
    const s = Math.sin(this.tilt);
    return out.set(x, y * c - z * s, y * s + z * c);
  }

  private lastTile = NaN;
  private readonly m4 = new Matrix4();
  private readonly q = new Quaternion();
  private readonly sv = new Vector3();
  private readonly pv = new Vector3();

  /** 让雪面、树、标志杆跟着滑手循环 */
  follow(p: Pose) {
    const { x, z } = p.ch;
    this.snow.position.set(x, 0, z);
    this.tex.offset.set(mod(x / TILE, 1), mod(-z / TILE, 1));
    this.toWorld(p.support[0], 0.6, p.support[2], this.sun.target.position);
    this.sun.position.copy(this.sun.target.position).add(this.pv.set(-3.4, 7.2, 2.6));
    this.sun.target.updateMatrixWorld();
    this.toWorld(x, 0, z, this.ridges.position);

    const tile = Math.floor(z / 4);
    if (tile === this.lastTile) return;
    this.lastTile = tile;
    this.q.setFromAxisAngle(this.pv.set(1, 0, 0), -this.tilt);
    const T = Hill.TREE_TILE;
    this.treeAt.forEach((t, i) => {
      const zz = z - 0.62 * T + mod(t.z - (z - 0.62 * T), T);
      const xx = t.x + Math.sign(t.x) * this.half;
      this.m4.compose(this.pv.set(xx, -0.25, zz), this.q, this.sv.setScalar(t.s));
      this.trees.forEach((im) => im.setMatrixAt(i, this.m4));
    });
    this.trees.forEach((im) => (im.instanceMatrix.needsUpdate = true));
    const G = Hill.STAKE_GAP;
    const z0 = Math.floor(z / G) - Math.floor(Hill.STAKES * 0.6);
    for (let i = 0; i < Hill.STAKES; i++) {
      [-1, 1].forEach((s, k) => {
        this.m4.compose(this.pv.set(s * this.half, 0, (z0 + i) * G), this.q, this.sv.setScalar(1));
        this.stakes.setMatrixAt(i * 2 + k, this.m4);
        this.discs.setMatrixAt(i * 2 + k, this.m4);
      });
    }
    this.stakes.instanceMatrix.needsUpdate = true;
    this.discs.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.traverse((o: Object3D) => {
      const m = o as Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
      }
    });
    this.tex.dispose();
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

export type Overlay = 'facing' | 'com' | 'edge' | 'fall';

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
    this.chest = new Mesh(arrowGeo(0.5, 1.75, 0.055), flat(C.pine));
    this.ski = new Mesh(arrowGeo(1.0, 1.6, 0.05), flat(C.hot));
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

  update(p: Pose) {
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
      const side = p.ch.loadR >= 0.5 ? 'R' : 'L';
      const ski = p.ski[side];
      const f = headingFwd(ski.yaw);
      const l = headingLeft(ski.yaw);
      const e = ski.edge;
      // 扇形画在外板板底和雪面之间，朝弯外张开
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
