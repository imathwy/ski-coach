import {
  BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture, DynamicDrawUsage, Group, LinearFilter,
  Material, Matrix4, Mesh, MeshBasicMaterial, MeshToonMaterial, NearestFilter, Object3D, Quaternion, RedFormat, SphereGeometry, Vector3,
} from 'three';
import { BODY, SKI } from './body';
import { limb, loft } from './geometry';
import { DEG, Frame, V3, clamp, frameFrom, mix3, norm, sub } from './math';
import { C } from './palette';
import type { Pose, Side, SkiPose } from './pose';

export type Part = 'chest' | 'hips' | 'hands' | 'knees' | 'shins' | 'outside' | 'inside' | 'head' | 'feet';

const SIDES: Side[] = ['L', 'R'];

function toonRamp(): DataTexture {
  const t = new DataTexture(new Uint8Array([150, 205, 255, 255]), 4, 1, RedFormat);
  t.minFilter = NearestFilter;
  t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** 描边：沿法线外扩的背面。让小人在白雪上轮廓清楚 */
function outlineMaterial(width: number): Material {
  const m = new MeshBasicMaterial({ color: C.pine, side: BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      `vec3 transformed = position + normalize(normal) * ${width.toFixed(4)};`,
    );
  };
  return m;
}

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

const SECTIONS = 26;

/** 一块雪板：每帧按立刃角压弯，侧切边正好贴住雪面 */
class SkiMesh {
  readonly mesh: Mesh<BufferGeometry, MeshToonMaterial>;
  readonly outline: Mesh;
  private pos: Float32Array;
  private readonly attr: BufferAttribute;
  private readonly s: number[] = [];
  private readonly hw: number[] = [];

  constructor(mat: MeshToonMaterial, line: Material) {
    this.pos = new Float32Array(SECTIONS * 4 * 3);
    this.attr = new BufferAttribute(this.pos, 3);
    this.attr.setUsage(DynamicDrawUsage);
    const idx: number[] = [];
    for (let i = 0; i < SECTIONS; i++) {
      const t = i / (SECTIONS - 1);
      const s = -SKI.back + t * (SKI.front + SKI.back);
      this.s.push(s);
      let w = SKI.waistHalf + (s * s) / (2 * SKI.sidecut);
      // 板头收圆
      if (s > SKI.front - 0.13) {
        const k = (s - (SKI.front - 0.13)) / 0.13;
        w = SKI.tipHalf * Math.sqrt(Math.max(0.02, 1 - k * k));
      }
      if (s < -SKI.back + 0.05) w = Math.min(w, SKI.tailHalf * (0.82 + 0.18 * ((s + SKI.back) / 0.05)));
      this.hw.push(w);
      if (i < SECTIONS - 1) {
        const a = i * 4;
        const b = a + 4;
        // 0 左上 1 右上 2 左下 3 右下
        idx.push(a, a + 1, b, a + 1, b + 1, b); // 顶
        idx.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3); // 底
        idx.push(a, b, a + 2, b, b + 2, a + 2); // 左
        idx.push(a + 1, a + 3, b + 1, a + 3, b + 3, b + 1); // 右
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', this.attr);
    g.setIndex(idx);
    this.mesh = new Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.outline = new Mesh(g, line);
    this.outline.frustumCulled = false;
  }

  update(p: SkiPose) {
    const contact = p.lift > 0.01 ? 0 : clamp(0.35 + p.load, 0, 1);
    const bend = (Math.tan(clamp(Math.abs(p.edge), 0, 62 * DEG)) / (2 * SKI.sidecut)) * contact;
    for (let i = 0; i < SECTIONS; i++) {
      const s = this.s[i];
      let up = s * s * bend;
      if (s > 0.62) up += Math.pow((s - 0.62) / 0.28, 2) * 0.085;
      if (s < -0.68) up += Math.pow((-0.68 - s) / 0.08, 2) * 0.012;
      const w = this.hw[i];
      const o = i * 12;
      this.pos[o] = w * 0.94;
      this.pos[o + 1] = up + SKI.thickness;
      this.pos[o + 2] = s;
      this.pos[o + 3] = -w * 0.94;
      this.pos[o + 4] = up + SKI.thickness;
      this.pos[o + 5] = s;
      this.pos[o + 6] = w;
      this.pos[o + 7] = up;
      this.pos[o + 8] = s;
      this.pos[o + 9] = -w;
      this.pos[o + 10] = up;
      this.pos[o + 11] = s;
    }
    this.attr.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    setFrame(this.mesh, p.origin, p.frame);
    this.outline.position.copy(this.mesh.position);
    this.outline.quaternion.copy(this.mesh.quaternion);
  }
}

export class SkierRig {
  readonly root = new Group();
  private readonly ramp = toonRamp();
  private readonly line = outlineMaterial(0.011);
  private readonly mats: Record<string, MeshToonMaterial> = {};
  private readonly base: Record<string, Color> = {};
  private readonly bones: Record<string, Mesh> = {};
  private readonly skis: Record<Side, SkiMesh>;
  private readonly poles: Record<Side, Group>;
  private readonly cold = new Color(C.cold);
  private readonly warm = new Color(0xffc53d);
  private readonly hot = new Color(C.hot);
  private focus: Part | null = null;
  /** 是否用颜色表示压力 */
  showLoad = true;

  constructor() {
    const mat = (name: string, color: number) => {
      const m = new MeshToonMaterial({ color, gradientMap: this.ramp });
      this.mats[name] = m;
      this.base[name] = new Color(color);
      return m;
    };
    mat('jacket', C.yellow);
    mat('sleeve', C.pineSoft);
    mat('gloveL', C.white);
    mat('gloveR', C.white);
    mat('pantsL', C.pineSoft);
    mat('pantsR', C.pineSoft);
    mat('hips', C.pineSoft);
    mat('kneeL', C.pineSoft);
    mat('kneeR', C.pineSoft);
    mat('bootL', C.boot);
    mat('bootR', C.boot);
    mat('helmet', C.yellow);
    mat('goggle', C.goggle);
    mat('skin', C.skin);
    mat('pole', C.pine);
    mat('skiL', C.cold);
    mat('skiR', C.cold);
    mat('stripe', C.pine);
    mat('gaiter', C.pine);
    mat('sole', C.goggle);

    const add = (name: string, g: BufferGeometry, m: string, outline = true, parent: Object3D = this.root) => {
      const mesh = new Mesh(g, this.mats[m]);
      mesh.castShadow = true;
      if (outline) mesh.add(new Mesh(g, this.line));
      parent.add(mesh);
      this.bones[name] = mesh;
      return mesh;
    };

    // 躯干：腰细肩宽，胸前一道竖条 + 背后号码布，用来看清胸口朝向
    const T = BODY.thorax;
    add(
      'chest',
      loft([
        // 下摆外扩一圈盖住腰，弯腰时裤子不会从里面穿出来
        { y: -0.075, w: 0.15, d: 0.112 },
        { y: -0.07, w: 0.166, d: 0.128 },
        { y: 0.04, w: 0.158, d: 0.12 },
        { y: T * 0.45, w: 0.172, d: 0.128, z: 0.008 },
        { y: T * 0.78, w: 0.19, d: 0.122, z: 0.004 },
        { y: T * 0.95, w: 0.168, d: 0.098 },
        { y: T * 1.05, w: 0.1, d: 0.075 },
        { y: T * 1.12, w: 0.062, d: 0.062 },
      ]),
      'jacket',
    );
    // 胸前朝向标：一个朝前的箭形块
    const badge = add('badge', loft([
      { y: T * 0.3, w: 0.018, d: 0.012, z: 0.128, n: 4 },
      { y: T * 0.52, w: 0.06, d: 0.014, z: 0.13, n: 4 },
      { y: T * 0.74, w: 0.06, d: 0.014, z: 0.122, n: 4 },
    ], 12), 'stripe', false, this.bones.chest);
    badge.castShadow = false;
    add('waist', new SphereGeometry(0.135, 18, 14).scale(1, 0.8, 0.8), 'hips');
    add(
      'pelvis',
      loft([
        { y: -0.115, w: 0.1, d: 0.075 },
        { y: -0.08, w: 0.15, d: 0.102 },
        { y: 0.0, w: 0.17, d: 0.118 },
        { y: 0.08, w: 0.155, d: 0.11 },
        { y: 0.13, w: 0.12, d: 0.09 },
      ]),
      'hips',
    );

    // 头：头盔 + 大雪镜，看得出在看哪
    const h = BODY.headR;
    const PI = Math.PI;
    const shell = (r: number, t0: number, t1: number, halfPhi = PI) =>
      new SphereGeometry(h * r, 26, 14, PI / 2 - halfPhi, halfPhi * 2, PI * t0, PI * (t1 - t0)).scale(1, 1.05, 1.1);
    // 护脸面巾打底，头盔盖住上半，雪镜横在前面
    add('head', new SphereGeometry(h, 24, 18).scale(1, 1.05, 1.1), 'gaiter');
    const head = this.bones.head;
    add('helmet', shell(1.09, 0, 0.56), 'helmet', true, head);
    add('face', shell(1.02, 0.5, 0.68, 0.95), 'skin', false, head);
    add('goggleRim', shell(1.13, 0.38, 0.6, 1.2), 'gloveL', false, head);
    add('goggle', shell(1.16, 0.405, 0.58, 1.08), 'goggle', false, head);
    add('strap', shell(1.11, 0.44, 0.52), 'stripe', false, head);
    add('neckPart', limb(0.062, 0.058, BODY.neck), 'gaiter');

    this.skis = {
      L: new SkiMesh(this.mats.skiL, this.line),
      R: new SkiMesh(this.mats.skiR, this.line),
    };
    this.poles = { L: this.makePole(), R: this.makePole() };

    for (const s of SIDES) {
      add(`thigh${s}`, limb(0.066, 0.092, BODY.thigh), `pants${s}`);
      add(`knee${s}`, new SphereGeometry(0.071, 16, 12), `knee${s}`, false);
      add(`shank${s}`, limb(0.056, 0.066, BODY.shank), `pants${s}`);
      // 靴筒跟着小腿走，靴底锁在板上
      add(`cuff${s}`, loft([
        { y: -0.02, w: 0.058, d: 0.074, n: 3 },
        { y: 0.1, w: 0.064, d: 0.078, n: 2.8 },
        { y: 0.2, w: 0.071, d: 0.082, n: 2.6 },
        { y: 0.215, w: 0.066, d: 0.076, n: 2.6 },
      ], 16), `boot${s}`);
      add(`shell${s}`, loft([
        { y: 0.02, w: 0.05, d: 0.155, z: 0.025, n: 4 },
        { y: 0.06, w: 0.055, d: 0.158, z: 0.022, n: 3.6 },
        { y: 0.1, w: 0.056, d: 0.135, z: 0.0, n: 3 },
        { y: 0.15, w: 0.052, d: 0.085, z: -0.03, n: 2.6 },
        { y: 0.175, w: 0.04, d: 0.055, z: -0.035, n: 2.4 },
      ], 18), `boot${s}`);
      // 固定器和卡扣
      add(`plate${s}`, loft([
        { y: 0.012, w: 0.042, d: 0.215, z: 0.0, n: 5 },
        { y: 0.032, w: 0.042, d: 0.205, z: 0.0, n: 5 },
      ], 12), 'sole', false, this.bones[`shell${s}`]);
      for (const [i, yy] of [0.055, 0.115, 0.17].entries()) {
        add(`buckle${s}${i}`, loft([
          { y: yy - 0.009, w: 0.05, d: 0.012, z: 0.076, n: 4 },
          { y: yy + 0.009, w: 0.05, d: 0.012, z: 0.076, n: 4 },
        ], 10), 'sole', false, this.bones[`cuff${s}`]);
      }
      add(`upper${s}`, limb(0.058, 0.05, BODY.upperArm), 'sleeve');
      add(`fore${s}`, limb(0.049, 0.043, BODY.foreArm - 0.03), 'sleeve');
      add(`glove${s}`, new SphereGeometry(0.058, 16, 12).scale(0.92, 1.05, 1.1), `glove${s}`);
      this.root.add(this.skis[s].mesh, this.skis[s].outline, this.poles[s]);
    }
  }

  private makePole(): Group {
    const g = new Group();
    const L = BODY.pole;
    const shaft = new Mesh(new CylinderGeometry(0.0085, 0.007, L, 8).translate(0, L / 2, 0), this.mats.pole);
    const grip = new Mesh(new CylinderGeometry(0.018, 0.016, 0.15, 10).translate(0, -0.01, 0), this.mats.pole);
    const basket = new Mesh(new CylinderGeometry(0.038, 0.03, 0.012, 14).translate(0, L - 0.07, 0), this.mats.pole);
    for (const m of [shaft, grip, basket]) {
      m.castShadow = true;
      g.add(m);
    }
    return g;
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
    setFrame(b.pelvis, p.pelvis, p.pelvisFrame);
    setFrame(b.chest, p.waist, frameFrom(sub(p.neck, p.waist), p.chestFrame.fwd));
    setFrame(b.waist, mix3(p.waist, p.pelvis, 0.12), p.pelvisFrame);
    setFrame(b.head, p.head, p.headFrame);
    setBone(b.neckPart, p.neck, p.head);
    for (const s of SIDES) {
      const leg = p.leg[s];
      setBone(b[`shank${s}`], leg.ankle, leg.knee);
      setBone(b[`thigh${s}`], leg.knee, leg.hip);
      b[`knee${s}`].position.fromArray(leg.knee);
      const ski = p.ski[s];
      const cuffUp = sub(leg.knee, leg.ankle);
      setFrame(b[`cuff${s}`], leg.ankle, frameFrom(cuffUp, ski.frame.fwd));
      setFrame(b[`shell${s}`], ski.origin, ski.frame);
      this.skis[s].update(ski);
      const a = p.arm[s];
      setBone(b[`upper${s}`], a.shoulder, a.elbow);
      setBone(b[`fore${s}`], a.elbow, a.hand);
      setFrame(b[`glove${s}`], a.hand, frameFrom(norm(sub(a.hand, a.elbow)), p.chestFrame.fwd));
      setBone(this.poles[s], a.poleGrip, a.poleTip);
      this.tint(s, ski);
    }
    this.pulseFocus(p, time);
  }

  private tint(s: Side, ski: SkiPose) {
    const m = this.mats[`ski${s}`];
    if (!this.showLoad) {
      m.color.copy(this.cold);
      return;
    }
    const k = ski.lift > 0.015 ? 0 : clamp((ski.load - 0.3) / 0.55, 0, 1);
    if (k < 0.45) m.color.copy(this.cold).lerp(this.warm, k / 0.45);
    else m.color.copy(this.warm).lerp(this.hot, (k - 0.45) / 0.55);
  }

  private pulseFocus(p: Pose, time: number) {
    const k = 0.78 + 0.22 * Math.sin(time * 4.6);
    const on = (names: string[]) =>
      Object.entries(this.mats).forEach(([n, m]) => {
        if (n === 'skiL' || n === 'skiR') return;
        m.color.copy(this.base[n]);
        if (names.includes(n)) m.color.lerp(this.hot, k);
      });
    const outer: Side = p.ch.loadR >= 0.5 ? 'R' : 'L';
    const inner: Side = outer === 'R' ? 'L' : 'R';
    switch (this.focus) {
      case 'chest':
        return on(['jacket']);
      case 'hips':
        return on(['hips']);
      case 'hands':
        return on(['gloveL', 'gloveR', 'sleeve']);
      case 'knees':
        return on(['kneeL', 'kneeR', 'pantsL', 'pantsR']);
      case 'shins':
        return on(['bootL', 'bootR']);
      case 'feet':
        return on(['bootL', 'bootR']);
      case 'outside':
        return on([`pants${outer}`, `knee${outer}`, `boot${outer}`]);
      case 'inside':
        return on([`pants${inner}`, `knee${inner}`, `boot${inner}`]);
      case 'head':
        return on(['helmet']);
      default:
        return on([]);
    }
  }

  dispose() {
    this.root.traverse((o) => {
      if ((o as Mesh).isMesh) (o as Mesh).geometry.dispose();
    });
    Object.values(this.mats).forEach((m) => m.dispose());
    this.line.dispose();
    this.ramp.dispose();
  }
}
