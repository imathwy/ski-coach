import { BackSide, BufferAttribute, BufferGeometry, DynamicDrawUsage, Material, Mesh, MeshBasicMaterial } from 'three';
import { SKI } from './body';
import { DEG, clamp, smooth } from './math';
import { C } from './palette';
import type { SkiPose } from './pose';

/** 板面图案：[起, 止, 亮度]，位置从靴心量起，亮度乘在板面颜色上 */
const BANDS: [from: number, to: number, shade: number][] = [
  [-0.76, -0.66, 0.16],
  [-0.63, -0.615, 0.16],
  [0.47, 0.485, 0.16],
  [0.51, 0.6, 0.16],
  [0.86, 0.9, 0.16],
];

/** 沿板长取样：板头板尾密一些，图案的分界处放两个几乎重合的截面，边缘才利落 */
function stations(): number[] {
  const list: number[] = [];
  const span = (a: number, b: number, n: number) => {
    for (let i = 0; i < n; i++) list.push(a + ((b - a) * i) / n);
  };
  span(-SKI.back, -0.66, 5);
  span(-0.66, 0.62, 16);
  span(0.62, SKI.front, 13);
  list.push(SKI.front);
  for (const [a, b] of BANDS) for (const s of [a, b]) if (s > -SKI.back && s < SKI.front) list.push(s - 0.0006, s + 0.0006);
  return list.sort((a, b) => a - b);
}
const S = stations();

function halfWidth(s: number): number {
  let w = SKI.waistHalf + (s * s) / (2 * SKI.sidecut);
  const nose = 0.17;
  const k = (s - (SKI.front - nose)) / nose;
  if (k > 0) w = SKI.tipHalf * Math.pow(Math.max(0, 1 - Math.pow(k, 2.3)), 0.52);
  const t = (-SKI.back + 0.05 - s) / 0.05;
  if (t > 0) w = SKI.tailHalf * (1 - 0.3 * t * t * t);
  return Math.max(0.004, w);
}
const HALF = S.map(halfWidth);

/** 板底离雪面的高度：侧切压弯 + 板头翘起 */
function rise(s: number, bend: number): number {
  let y = s * s * bend;
  if (s > 0.6) y += Math.pow((s - 0.6) / 0.3, 2.2) * 0.088;
  if (s < -0.68) y += Math.pow((-0.68 - s) / 0.08, 2) * 0.012;
  return y;
}

/** 每个截面 10 个点：板面 4、左右板边各 2、板底 2。板面和板边不共用点，棱线才清楚 */
const COLS = 10;
const H = SKI.thickness;

export class SkiMesh {
  readonly mesh: Mesh<BufferGeometry, Material[]>;
  /** 描边是另外算的一块稍大的板，不靠法线外扩，薄薄的板边也不会破 */
  readonly outline: Mesh;
  private readonly pos = new Float32Array(S.length * COLS * 3);
  private readonly nor = new Float32Array(S.length * COLS * 3);
  private readonly hull = new Float32Array(S.length * 4 * 3);
  private readonly attrs: BufferAttribute[];
  private bent = NaN;

  constructor(top: Material, side: Material, base: Material) {
    const g = new BufferGeometry();
    const [pa, na, ha] = [this.pos, this.nor, this.hull].map((a) => new BufferAttribute(a, 3).setUsage(DynamicDrawUsage) as BufferAttribute);
    this.attrs = [pa, na, ha];
    g.setAttribute('position', pa);
    g.setAttribute('normal', na);
    const col = new Float32Array(S.length * COLS * 3).fill(1);
    S.forEach((s, i) => {
      const band = BANDS.find(([a, b]) => s > a && s < b);
      if (band) for (let k = 0; k < 4; k++) col.fill(band[2], (i * COLS + k) * 3, (i * COLS + k + 1) * 3);
    });
    g.setAttribute('color', new BufferAttribute(col, 3));
    const faces: number[][] = [[], [], []];
    const n = S.length;
    for (let i = 0; i < n - 1; i++) {
      const a = i * COLS;
      const b = a + COLS;
      const quad = (list: number[], p: number, q: number) => list.push(a + p, a + q, b + p, a + q, b + q, b + p);
      // 板面：左斜边、平面、右斜边。左 = +x
      quad(faces[0], 0, 1);
      quad(faces[0], 1, 2);
      quad(faces[0], 2, 3);
      quad(faces[1], 5, 4);
      quad(faces[1], 6, 7);
      quad(faces[2], 9, 8);
    }
    // 板尾端面
    faces[1].push(4, 5, 7, 4, 7, 6);
    const idx: number[] = [];
    faces.forEach((f, m) => {
      g.addGroup(idx.length, f.length, m);
      for (const x of f) idx.push(x);
    });
    g.setIndex(idx);
    this.mesh = new Mesh(g, [top, side, base]);

    const o = new BufferGeometry();
    o.setAttribute('position', ha);
    const ix: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const a = i * 4;
      const b = a + 4;
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4;
        ix.push(a + k, a + j, b + k, a + j, b + j, b + k);
      }
    }
    ix.push(0, 2, 1, 0, 3, 2);
    const e = (n - 1) * 4;
    ix.push(e, e + 1, e + 2, e, e + 2, e + 3);
    o.setIndex(ix);
    this.outline = new Mesh(o, new MeshBasicMaterial({ color: C.pine, side: BackSide }));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = this.outline.frustumCulled = false;
  }

  update(p: SkiPose) {
    // 抬起来的板是直的；踩实了、立起来了才压弯
    const contact = 1 - smooth(p.lift / 0.03);
    const bend = (Math.tan(clamp(Math.abs(p.edge), 0, 62 * DEG)) / (2 * SKI.sidecut)) * clamp(0.35 + p.load, 0, 1) * contact;
    if (Math.abs(bend - this.bent) < 1e-5) return;
    this.bent = bend;
    const L = 0.0085;
    S.forEach((s, i) => {
      const w = HALF[i];
      const y = rise(s, bend);
      const slope = (rise(s + 0.01, bend) - rise(s - 0.01, bend)) / 0.02;
      const k = 1 / Math.hypot(1, slope);
      const [ny, nz] = [k, -slope * k];
      const cut = Math.min(0.011, w * 0.3);
      const p3 = (c: number, x: number, h: number, nx: number, up: number) => {
        const o = (i * COLS + c) * 3;
        this.pos[o] = x;
        this.pos[o + 1] = y + h;
        this.pos[o + 2] = s;
        this.nor[o] = nx;
        this.nor[o + 1] = up * ny;
        this.nor[o + 2] = up * nz;
      };
      p3(0, w * 0.99, H * 0.62, 0.45, 0.89);
      p3(1, w - cut, H, 0.1, 0.99);
      p3(2, -w + cut, H, -0.1, 0.99);
      p3(3, -w * 0.99, H * 0.62, -0.45, 0.89);
      p3(4, w * 0.99, H * 0.62, 1, 0);
      p3(5, w, 0, 1, 0);
      p3(6, -w * 0.99, H * 0.62, -1, 0);
      p3(7, -w, 0, -1, 0);
      p3(8, w, 0, 0, -1);
      p3(9, -w, 0, 0, -1);
      const end = i === 0 ? -L : i === S.length - 1 ? L : 0;
      const o = i * 12;
      const q = (c: number, x: number, h: number) => {
        this.hull[o + c * 3] = x;
        this.hull[o + c * 3 + 1] = y + h;
        this.hull[o + c * 3 + 2] = s + end;
      };
      q(0, w + L, H + L * 0.8);
      q(1, -w - L, H + L * 0.8);
      q(2, -w - L, -L * 0.4);
      q(3, w + L, -L * 0.4);
    });
    this.attrs.forEach((a) => (a.needsUpdate = true));
  }
}
