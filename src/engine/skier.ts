import { BufferGeometry, Color, Group, Material, Matrix4, Mesh, MeshBasicMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { BODY } from './body';
import { Cuff, Sleeve, Sweep, loft } from './geometry';
import { Frame, V3, add, clamp, cross, dot, frameFrom, keys, lerp, mad, mix3, mul, norm, smooth, sub } from './math';
import { Toon, contour, jacketTexture, toon, toonRamp } from './materials';
import { C } from './palette';
import { binding, boot, face, gauntlet, gloves, goggles, helmet, pole, seat } from './parts';
import { Pose, Side, SkiPose, lowerOf } from './pose';
import { SkiMesh } from './skis';

export type Part = 'chest' | 'hips' | 'hands' | 'knees' | 'shins' | 'outside' | 'inside' | 'lower' | 'head' | 'feet';

const SIDES: Side[] = ['L', 'R'];

const tmpM = new Matrix4();
const vx = new Vector3();
const vy = new Vector3();
const vz = new Vector3();

function setFrame(o: Object3D, at: V3, f: Frame) {
  tmpM.makeBasis(vx.fromArray(f.lat), vy.fromArray(f.up), vz.fromArray(f.fwd));
  o.quaternion.setFromRotationMatrix(tmpM);
  o.position.fromArray(at);
}

const Y = new Vector3(0, 1, 0);
const qd = new Quaternion();
function setBone(o: Object3D, from: V3, to: V3) {
  vy.fromArray(norm(sub(to, from)));
  qd.setFromUnitVectors(Y, vy);
  o.quaternion.copy(qd);
  o.position.fromArray(from);
}

/* ------------------------------------------------------------ 裤腿、袖子 */

const cuffs = (ts: number[], u: (t: number) => number, v: (t: number) => number): Cuff[] => ts.map((t) => ({ t, u: u(t), v: v(t) }));

/** 裤腿：盖住靴筒上沿，膝弯和裤脚各有一点堆出来的褶 */
const LEG = cuffs(
  [0.06, 0.22, 0.4, 0.56, 0.68, 0.77, 0.84, 0.9, 0.95, 1, 1.05, 1.1, 1.17, 1.25, 1.34, 1.43, 1.5, 1.55, 1.59, 1.625],
  keys([[0, 0.094], [0.3, 0.09], [0.7, 0.073], [0.86, 0.07], [1, 0.0695], [1.16, 0.068], [1.3, 0.0695], [1.42, 0.0735], [1.5, 0.074], [1.56, 0.0805], [1.625, 0.0785]]),
  keys([[0, 0.102], [0.3, 0.098], [0.7, 0.079], [0.86, 0.0765], [1, 0.0765], [1.16, 0.0745], [1.3, 0.0785], [1.42, 0.0845], [1.5, 0.0855], [1.56, 0.0925], [1.625, 0.0905]]),
);
/** 袖子：肩头圆，手肘处略收 */
const ARM = cuffs(
  [0.02, 0.14, 0.3, 0.48, 0.62, 0.74, 0.83, 0.9, 0.96, 1.02, 1.09, 1.17, 1.27, 1.4, 1.54, 1.66, 1.72],
  keys([[0, 0.069], [0.2, 0.0665], [0.6, 0.0565], [0.86, 0.052], [1, 0.0525], [1.2, 0.0495], [1.5, 0.0455], [1.72, 0.043]]),
  keys([[0, 0.071], [0.2, 0.067], [0.6, 0.057], [0.86, 0.053], [1, 0.054], [1.2, 0.05], [1.5, 0.0455], [1.72, 0.043]]),
);
const LEG_SEG = 20;
const ARM_SEG = 20;

/* ---------------------------------------------------------------- 上衣 */

/** 从下摆到领口。y 沿脊柱从骨盆量起，v 是贴图坐标 */
const TORSO: { y: number; w: number; d: number; z: number; n: number; v: number }[] = (() => {
  const L = BODY.lumbar;
  const top = L + BODY.thorax;
  const rows: [y: number, w: number, d: number, z: number, n: number][] = [
    [0.034, 0.12, 0.09, 0, 2.4], // 里衬
    [0.012, 0.165, 0.126, 0.002, 2.4],
    [0.02, 0.1775, 0.138, 0.002, 2.4],
    [0.045, 0.178, 0.1375, 0.002, 2.4], // 下摆的松紧带
    [0.058, 0.171, 0.131, 0.002, 2.4],
    [0.09, 0.1705, 0.128, 0.003, 2.4],
    [0.12, 0.165, 0.1225, 0.004, 2.4],
    [L, 0.1615, 0.119, 0.006, 2.45],
    [L + 0.05, 0.1575, 0.1165, 0.008, 2.5],
    [L + 0.1, 0.1655, 0.123, 0.01, 2.55],
    [L + 0.15, 0.1745, 0.1285, 0.011, 2.6],
    [L + 0.2, 0.182, 0.1305, 0.01, 2.6],
    [L + 0.24, 0.1855, 0.1275, 0.007, 2.6],
    [L + 0.27, 0.184, 0.1205, 0.004, 2.55],
    [L + 0.295, 0.176, 0.111, 0, 2.5],
    [L + 0.317, 0.158, 0.0995, -0.004, 2.4],
    [L + 0.336, 0.131, 0.089, -0.007, 2.3],
    [top + 0.004, 0.1015, 0.0805, -0.008, 2.2],
    [top + 0.02, 0.0825, 0.0755, -0.006, 2.1],
    [top + 0.042, 0.0775, 0.0735, -0.002, 2.1],
    [top + 0.062, 0.0765, 0.0735, 0.002, 2.1], // 立领上沿
    [top + 0.066, 0.071, 0.068, 0.002, 2.1],
    [top + 0.05, 0.064, 0.061, 0.001, 2.1],
  ];
  const lo = 0.012;
  const hi = top + 0.066;
  return rows.map(([y, w, d, z, n]) => ({ y, w, d, z, n, v: clamp((y - lo) / (hi - lo), 0, 1) }));
})();
const TORSO_SEG = 40;
/** 腰以下算下摆，讲“胯”的时候只亮这一段 */
const HEM_ROW = TORSO.findIndex((r) => r.y >= 0.058);

/** 浅色的材质 */
const LIGHT = ['jacket', 'hem', 'stripe', 'helmet', 'frame', 'skin', 'glove', 'boot', 'ski', 'steel'];

export class SkierRig {
  readonly root = new Group();
  /** 白色、黄色的衣物暗部浅一些，否则会发灰 */
  private readonly light = toonRamp(0.7);
  private readonly deep = toonRamp(0.42);
  private readonly tex = jacketTexture();
  /** 衣服鞋帽的描边：往后推一点，衣褶相交处不露线 */
  private readonly line = contour(0.0085, 0.05);
  private readonly mats: Record<string, Toon> = {};
  private readonly plain: Material[] = [];
  private readonly bones: Record<string, Object3D> = {};
  private readonly skis: Record<Side, SkiMesh>;
  /** 固定器：没穿板的脚上不画 */
  private readonly binds: Record<Side, Mesh[]> = { L: [], R: [] };
  private readonly poles: Record<Side, Group>;
  private readonly legs: Record<Side, Sleeve>;
  private readonly arms: Record<Side, Sleeve>;
  private readonly torso: Sweep;
  private readonly cold = new Color(C.cold);
  private readonly warm = new Color(0xffc53d);
  private readonly hot = new Color(C.hot);
  private focus: Part | null = null;
  /** 是否用颜色表示压力 */
  showLoad = true;

  constructor() {
    const mat = (name: string, color: number, o: Parameters<typeof toon>[2] = {}) => (this.mats[name] = toon(LIGHT.includes(name.replace(/[LR]$/, '')) ? this.light : this.deep, color, o));
    mat('jacket', C.white, { map: this.tex });
    mat('hem', C.white, { map: this.tex });
    mat('sleeve', C.pineSoft);
    mat('hips', C.pineSoft);
    mat('stripe', C.yellow);
    mat('dark', C.pine);
    mat('rubber', C.goggle);
    mat('steel', 0xb9cad6);
    mat('base', 0x5d7f90, { rim: 0.3 });
    mat('helmet', C.yellow);
    mat('frame', C.white);
    mat('lens', C.white, { vertexColors: true, rim: 1.6 });
    mat('skin', C.skin, { rim: 0.4 });
    mat('scarf', C.pine);
    for (const s of SIDES) {
      mat(`glove${s}`, C.white);
      mat(`pants${s}`, C.pineSoft);
      mat(`knee${s}`, C.pine);
      mat(`boot${s}`, C.boot);
      mat(`ski${s}`, C.cold, { vertexColors: true, rim: 0.3 });
    }
    const shine = new MeshBasicMaterial({ color: C.white, transparent: true, opacity: 0.72 });
    this.plain.push(shine);

    // 描边的都是撑起轮廓的大块，影子也只由它们来投；小零件的影子本来就看不见
    const add = (parent: Object3D, g: BufferGeometry, m: Material | Material[], o: { outline?: boolean; soft?: boolean } = {}) => {
      const mesh = new Mesh(g, m);
      mesh.castShadow = o.outline ?? true;
      mesh.receiveShadow = true;
      if (o.soft) mesh.frustumCulled = false;
      if (o.outline ?? true) {
        const l = new Mesh(g, this.line);
        l.frustumCulled = !o.soft;
        mesh.add(l);
      }
      parent.add(mesh);
      return mesh;
    };
    const joint = (name: string) => {
      const g = new Group();
      this.bones[name] = g;
      this.root.add(g);
      return g;
    };
    const M = this.mats;

    // 上衣：一整块从下摆连到领口的布，跟着骨盆和胸口一起扭
    this.torso = new Sweep(TORSO.length, TORSO_SEG, { seam: TORSO.map((r) => r.v), material: (row) => (row < HEM_ROW ? 1 : 0) });
    add(this.root, this.torso.geometry, [M.jacket, M.hem], { soft: true });
    add(joint('pelvis'), seat(), M.hips);

    // 头
    const head = joint('head');
    const h = helmet();
    const g = goggles();
    const f = face();
    add(head, h.dome, M.helmet);
    add(head, h.dark, M.dark, { outline: false });
    add(head, f.skin, M.skin, { outline: false });
    add(head, f.scarf, M.scarf);
    add(head, g.frame, M.frame);
    add(head, g.lens, M.lens, { outline: false });
    add(head, g.glare, shine, { outline: false });
    add(joint('neck'), loft([{ y: -0.02, w: 0.058, d: 0.06, n: 2 }, { y: 0.1, w: 0.058, d: 0.062, n: 2 }], 18), M.scarf, { outline: false });

    this.legs = {} as Record<Side, Sleeve>;
    this.arms = {} as Record<Side, Sleeve>;
    this.skis = {} as Record<Side, SkiMesh>;
    this.poles = {} as Record<Side, Group>;
    const glove = gloves();
    const wear = gauntlet();
    const rod = pole();
    const bind = binding();
    for (const s of SIDES) {
      /** 外侧缝：左腿在 0 度、右腿在 180 度 */
      const seam = s === 'L' ? 0 : LEG_SEG / 2;
      this.legs[s] = new Sleeve(LEG, LEG_SEG, 0.085, (t, col) => {
        const off = Math.min((col - seam + LEG_SEG + 1) % LEG_SEG, (seam - 1 - col + LEG_SEG + 1) % LEG_SEG);
        if (off <= 1 && ((col - seam + LEG_SEG) % LEG_SEG === 0 || (seam - 1 - col + LEG_SEG) % LEG_SEG === 0)) return 1;
        // 护膝：膝盖正前方一块
        const front = Math.abs(col + 0.5 - LEG_SEG * 0.75);
        return t > 0.79 && t < 1.24 && front < 4 ? 2 : 0;
      });
      add(this.root, this.legs[s].sweep.geometry, [M[`pants${s}`], M.stripe, M[`knee${s}`]], { soft: true });
      // 袖子后侧也有一条同色的侧条
      this.arms[s] = new Sleeve(ARM, ARM_SEG, 0.065, (_, col) => (Math.abs(col + 0.5 - ARM_SEG * 0.75) < 1 ? 1 : 0));
      add(this.root, this.arms[s].sweep.geometry, [M.sleeve, M.stripe], { soft: true });

      const b = boot(s);
      const cuff = joint(`cuff${s}`);
      add(cuff, b.cuff, M[`boot${s}`]);
      add(cuff, b.high, M.dark, { outline: false });
      const low = joint(`shell${s}`);
      add(low, b.white, M[`boot${s}`]);
      add(low, b.toe, M.steel, { outline: false });
      add(low, b.low, M.dark, { outline: false });
      add(low, b.sole, M.rubber, { outline: false });
      this.binds[s] = [add(low, bind.dark, M.rubber), add(low, bind.bright, M.stripe, { outline: false })];

      const hand = joint(`glove${s}`);
      add(hand, glove[s], M[`glove${s}`]);
      const wrist = joint(`wrist${s}`);
      add(wrist, wear.cuff, M[`glove${s}`]);
      add(wrist, wear.strap, M.dark, { outline: false });

      const p = joint(`pole${s}`);
      add(p, rod.dark, M.dark, { outline: false }).castShadow = true;
      add(p, rod.bands, M.stripe, { outline: false });
      this.poles[s] = p;

      const ski = new SkiMesh(M[`ski${s}`], M.rubber, M.base);
      ski.mesh.add(ski.outline);
      this.root.add(ski.mesh);
      this.skis[s] = ski;
    }
  }

  setFocus(p: Part | null) {
    this.focus = p;
  }

  setPolesVisible(v: boolean) {
    this.poles.L.visible = v;
    this.poles.R.visible = v;
  }

  apply(p: Pose, time = 0) {
    const b = this.bones;
    this.drape(p);
    setFrame(b.pelvis, p.pelvis, p.pelvisFrame);
    setFrame(b.head, p.head, p.headFrame);
    setBone(b.neck, p.neck, p.head);
    for (const s of SIDES) {
      const leg = p.leg[s];
      const ski = p.ski[s];
      this.legs[s].update(leg.hip, leg.knee, leg.ankle, ski.frame.lat);
      setFrame(b[`cuff${s}`], leg.ankle, frameFrom(sub(leg.knee, leg.ankle), ski.frame.fwd));
      setFrame(b[`shell${s}`], ski.origin, ski.frame);
      const worn = p.ch.bare !== s;
      this.skis[s].mesh.visible = worn;
      for (const m of this.binds[s]) m.visible = worn;
      if (worn) this.skis[s].update(ski);
      setFrame(this.skis[s].mesh, ski.origin, ski.frame);

      const a = p.arm[s];
      const fore = norm(sub(a.hand, a.elbow));
      // 手臂弯曲平面的法线
      const plane = norm(cross(sub(a.elbow, a.shoulder), fore));
      this.arms[s].update(a.shoulder, a.elbow, a.hand, plane);
      // 虎口顺着雪杖朝上；横端雪杖时虎口朝里
      let grip = norm(sub(a.poleGrip, a.poleTip));
      const held = sub(a.poleGrip, a.hand);
      if (dot(held, held) > 0.01) grip = mul(p.chestFrame.lat, s === 'L' ? -1 : 1);
      // 手腕最多弯三十来度，再多就是杖在手里松开转，拳头不跟
      const c = dot(grip, fore);
      const flat = mad(grip, fore, -c);
      const lim = clamp(c, -0.55, 0.55);
      const up = norm(add(mul(norm(flat), Math.sqrt(1 - lim * lim)), mul(fore, lim)));
      setFrame(b[`glove${s}`], a.hand, frameFrom(up, fore));
      setFrame(b[`wrist${s}`], a.hand, { lat: cross(norm(flat), fore), up: norm(flat), fwd: fore });
      setBone(this.poles[s], a.poleGrip, a.poleTip);
      this.tint(s, ski);
    }
    this.pulse(p, time);
  }

  /** 上衣：脊柱在腰部弯过去，截面的朝向从骨盆慢慢转到胸口 */
  private drape(p: Pose) {
    const L = BODY.lumbar;
    const d1 = norm(sub(p.waist, p.pelvis));
    const d2 = norm(sub(p.neck, p.waist));
    const r = 0.1;
    const p0 = mad(p.waist, d1, -r);
    const p2 = mad(p.waist, d2, r);
    TORSO.forEach(({ y, w, d, z, n }, i) => {
      let at: V3;
      let up: V3;
      if (y <= L - r) [at, up] = [mad(p.pelvis, d1, y), d1];
      else if (y >= L + r) [at, up] = [mad(p.waist, d2, y - L), d2];
      else {
        const k = (y - L + r) / (2 * r);
        const j = 1 - k;
        at = add(add(mul(p0, j * j), mul(p.waist, 2 * j * k)), mul(p2, k * k));
        up = norm(add(mul(d1, j), mul(d2, k)));
      }
      const turn = smooth((y - 0.01) / (L + 0.2));
      const lat0 = mix3(p.pelvisFrame.lat, p.chestFrame.lat, turn);
      const lat = norm(mad(lat0, up, -dot(up, lat0)));
      const fwd = cross(lat, up);
      this.torso.ring(i, mad(at, fwd, z), lat, fwd, w, d, n);
    });
    this.torso.commit();
  }

  private tint(s: Side, ski: SkiPose) {
    const m = this.mats[`ski${s}`];
    if (!this.showLoad) {
      m.color.copy(this.cold);
      return;
    }
    const k = clamp((ski.load - 0.3) / 0.55, 0, 1) * (1 - smooth(ski.lift / 0.03));
    if (k < 0.45) m.color.copy(this.cold).lerp(this.warm, k / 0.45);
    else m.color.copy(this.warm).lerp(this.hot, (k - 0.45) / 0.55);
  }

  /** 讲到哪个部位，那个部位就一亮一亮 */
  private pulse(p: Pose, time: number) {
    const { outer } = p;
    const inner: Side = outer === 'R' ? 'L' : 'R';
    const leg = (s: Side) => [`pants${s}`, `knee${s}`, `boot${s}`];
    const at: Record<Part, string[]> = {
      chest: ['jacket'],
      hips: ['hips', 'hem'],
      hands: ['gloveL', 'gloveR', 'sleeve'],
      knees: ['kneeL', 'kneeR', 'pantsL', 'pantsR'],
      shins: ['bootL', 'bootR'],
      feet: ['bootL', 'bootR'],
      outside: leg(outer),
      inside: leg(inner),
      lower: leg(lowerOf(p)),
      head: ['helmet'],
    };
    const on = this.focus ? at[this.focus] : [];
    const k = lerp(0.56, 0.95, 0.5 + 0.5 * Math.sin(time * 4.6));
    for (const [n, m] of Object.entries(this.mats)) m.hot.value = on.includes(n) ? k : 0;
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
    });
    Object.values(this.mats).forEach((m) => m.dispose());
    this.plain.forEach((m) => m.dispose());
    this.line.dispose();
    this.tex.dispose();
    this.light.dispose();
    this.deep.dispose();
  }
}
