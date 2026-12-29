import { BufferAttribute, BufferGeometry, DynamicDrawUsage, LatheGeometry, Vector2 } from 'three';
import { TAU, V3, add, clamp, cross, dot, mad, mul, norm, sub } from './math';

/* ------------------------------------------------------------ 静态几何 */

function build(pos: number[], idx: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 一头粗一头细的胶囊，沿 +Y 从 0 到 length */
export function limb(r1: number, r2: number, length: number, seg = 14, cap = 6): BufferGeometry {
  const pts: Vector2[] = [];
  for (let i = 0; i <= cap; i++) {
    const a = -Math.PI / 2 + (i / cap) * (Math.PI / 2);
    pts.push(new Vector2(Math.max(1e-4, Math.cos(a) * r1), Math.sin(a) * r1));
  }
  for (let i = 0; i <= cap; i++) {
    const a = (i / cap) * (Math.PI / 2);
    pts.push(new Vector2(Math.max(1e-4, Math.cos(a) * r2), length + Math.sin(a) * r2));
  }
  return new LatheGeometry(pts, seg);
}

/** 车削件：[半径, 高度] 沿 +Y 转一圈 */
export const turned = (profile: [number, number][], seg = 14) => new LatheGeometry(profile.map(([r, y]) => new Vector2(Math.max(1e-4, r), y)), seg);

export interface Section {
  /** 沿轴线的位置 */
  y: number;
  /** 半宽（左右） */
  w: number;
  /** 另一个方向的半径：沿 Y 放样时是前后，沿 Z 放样时是上下 */
  d: number;
  /** 这个方向上的偏移 */
  z?: number;
  /** 超椭圆指数：2 = 椭圆，越大越方 */
  n?: number;
}

const pow = (c: number, n: number) => Math.sign(c) * Math.pow(Math.abs(c), 2 / n);

/** 截面之间用 Catmull-Rom 补出中间的截面，少写几个数也能得到顺滑的曲面 */
function refine(list: Section[], per: number): Section[] {
  if (per <= 1) return list;
  const out: Section[] = [];
  const get = (s: Section, k: 'y' | 'w' | 'd' | 'z' | 'n') => s[k] ?? (k === 'n' ? 2.4 : 0);
  for (let i = 0; i < list.length - 1; i++) {
    const p = [list[Math.max(0, i - 1)], list[i], list[i + 1], list[Math.min(list.length - 1, i + 2)]];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const f = (k: 'y' | 'w' | 'd' | 'z' | 'n') => {
        const [a, b, c, d] = p.map((s) => get(s, k));
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      };
      out.push({ y: f('y'), w: Math.max(1e-3, f('w')), d: Math.max(1e-3, f('d')), z: f('z'), n: Math.max(1.6, f('n')) });
    }
  }
  out.push(list[list.length - 1]);
  return out;
}

/** 放样：一串超椭圆截面连成曲面，两端封口。axis = 'z' 时从后往前放样，用来做雪靴、固定器这类前后方向的东西 */
export function loft(list: Section[], seg = 20, o: { axis?: 'y' | 'z'; per?: number } = {}): BufferGeometry {
  const sections = refine(list, o.per ?? 1);
  const z = o.axis === 'z';
  const pos: number[] = [];
  const idx: number[] = [];
  const put = (x: number, along: number, off: number) => (z ? pos.push(x, off, along) : pos.push(x, along, off));
  // 沿 Z 放样等于把两个轴对调，三角形的绕向也要反过来
  const tri = (a: number, b: number, c: number) => (z ? idx.push(a, c, b) : idx.push(a, b, c));
  for (const s of sections) {
    const n = s.n ?? 2.4;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU;
      put(pow(Math.cos(a), n) * s.w, s.y, (s.z ?? 0) + pow(Math.sin(a), n) * s.d);
    }
  }
  const rows = sections.length;
  for (let r = 0; r < rows - 1; r++)
    for (let i = 0; i < seg; i++) {
      const a = r * seg + i;
      const b = r * seg + ((i + 1) % seg);
      tri(a, a + seg, b);
      tri(b, a + seg, b + seg);
    }
  for (const row of [0, rows - 1]) {
    const s = sections[row];
    const c = pos.length / 3;
    put(0, s.y, s.z ?? 0);
    for (let i = 0; i < seg; i++) {
      const a = row * seg + i;
      const b = row * seg + ((i + 1) % seg);
      if (row) tri(c, b, a);
      else tri(c, a, b);
    }
  }
  return build(pos, idx);
}

/** 参数曲面片：u、v 各从 0 到 1 */
export function patch(nu: number, nv: number, at: (u: number, v: number) => V3): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...at(i / nu, j / nv));
  const w = nu + 1;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * w + i;
      idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  return build(pos, idx);
}

/** 圆盘状曲面片：r 从中心 0 到边缘 1，a 绕一圈 */
export function disc(nr: number, seg: number, at: (r: number, a: number) => V3): BufferGeometry {
  const pos: number[] = [...at(0, 0)];
  const idx: number[] = [];
  for (let j = 1; j <= nr; j++) for (let i = 0; i < seg; i++) pos.push(...at(j / nr, (i / seg) * TAU));
  for (let i = 0; i < seg; i++) idx.push(0, 1 + i, 1 + ((i + 1) % seg));
  for (let j = 0; j < nr - 1; j++)
    for (let i = 0; i < seg; i++) {
      const a = 1 + j * seg + i;
      const b = 1 + j * seg + ((i + 1) % seg);
      idx.push(a, a + seg, b, b, a + seg, b + seg);
    }
  return build(pos, idx);
}

/** 沿一串点走的圆绳 */
export function cord(path: V3[], r: number, closed = false, seg = 6): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = path.length;
  const at = (i: number) => (closed ? path[(i + n) % n] : path[clamp(i, 0, n - 1)]);
  let u: V3 = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    const t = norm(sub(at(i + 1), at(i - 1)));
    if (Math.abs(dot(u, t)) > 0.95) u = [1, 0, 0];
    u = norm(mad(u, t, -dot(u, t)));
    const v = cross(t, u);
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * TAU;
      pos.push(...add(path[i], add(mul(u, Math.cos(a) * r), mul(v, Math.sin(a) * r))));
    }
  }
  for (let i = 0; i < (closed ? n : n - 1); i++)
    for (let k = 0; k < seg; k++) {
      const a = i * seg + k;
      const b = i * seg + ((k + 1) % seg);
      const c = ((i + 1) % n) * seg + k;
      const d = ((i + 1) % n) * seg + ((k + 1) % seg);
      idx.push(a, b, c, b, d, c);
    }
  return build(pos, idx);
}

/** 把几块静态几何拼成一块：同一种材质只画一次 */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (const p of parts) {
    const base = pos.length / 3;
    const [a, b] = [p.getAttribute('position').array, p.getAttribute('normal').array];
    for (let i = 0; i < a.length; i++) {
      pos.push(a[i]);
      nor.push(b[i]);
    }
    const ix = p.getIndex()!.array;
    for (let i = 0; i < ix.length; i++) idx.push(ix[i] + base);
    p.dispose();
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  return g;
}

/* ------------------------------------------------------ 每帧变形的曲面 */

/** 单位截面一圈的坐标 [x, y, x, y, …]。形状只跟点数和指数有关，算一次存着用 */
const outlines = new Map<string, Float32Array>();
function outline(seg: number, cols: number, n: number): Float32Array {
  const key = `${seg} ${cols} ${n}`;
  let o = outlines.get(key);
  if (!o) {
    o = new Float32Array(cols * 2);
    for (let i = 0; i < cols; i++) {
      const a = (i / seg) * TAU;
      o[i * 2] = pow(Math.cos(a), n);
      o[i * 2 + 1] = pow(Math.sin(a), n);
    }
    outlines.set(key, o);
  }
  return o;
}

/** 一圈一圈的截面连成的软曲面：裤腿、袖子、上衣。每帧重新摆放截面，关节处就是连续弯曲的布料 */
export class Sweep {
  readonly geometry = new BufferGeometry();
  private readonly pos: Float32Array;
  private readonly nor: Float32Array;
  private readonly attrs: BufferAttribute[];
  private readonly cols: number;

  /**
   * seam：带贴图时首尾两列分开，各有各的 u。
   * material：第 row 行、第 col 列用第几种材质，用来做侧条、护膝这类拼色
   */
  constructor(
    private readonly rows: number,
    private readonly seg: number,
    o: { seam?: number[]; material?: (row: number, col: number) => number } = {},
  ) {
    this.cols = o.seam ? seg + 1 : seg;
    this.pos = new Float32Array(rows * this.cols * 3);
    this.nor = new Float32Array(this.pos.length);
    this.attrs = [this.pos, this.nor].map((a) => new BufferAttribute(a, 3).setUsage(DynamicDrawUsage) as BufferAttribute);
    this.geometry.setAttribute('position', this.attrs[0]);
    this.geometry.setAttribute('normal', this.attrs[1]);
    const buckets: number[][] = [];
    for (let r = 0; r < rows - 1; r++)
      for (let i = 0; i < seg; i++) {
        const a = r * this.cols + i;
        const b = r * this.cols + ((i + 1) % this.cols);
        const c = a + this.cols;
        const d = b + this.cols;
        (buckets[o.material?.(r, i) ?? 0] ??= []).push(a, c, b, b, c, d);
      }
    const idx: number[] = [];
    buckets.forEach((b, m) => {
      if (o.material) this.geometry.addGroup(idx.length, b.length, m);
      for (const x of b) idx.push(x);
    });
    this.geometry.setIndex(idx);
    if (o.seam) {
      const uv = new Float32Array(rows * this.cols * 2);
      for (let r = 0; r < rows; r++)
        for (let i = 0; i <= seg; i++) {
          uv[(r * this.cols + i) * 2] = i / seg;
          uv[(r * this.cols + i) * 2 + 1] = o.seam[r];
        }
      this.geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    }
  }

  /** 第 row 圈：以 at 为中心，u、v 两个方向的半径分别是 ru、rv */
  ring(row: number, at: V3, u: V3, v: V3, ru: number, rv: number, n = 2) {
    const { pos, cols } = this;
    const unit = outline(this.seg, cols, n);
    let o = row * cols * 3;
    for (let i = 0; i < cols; i++) {
      const c = unit[i * 2] * ru;
      const s = unit[i * 2 + 1] * rv;
      pos[o++] = at[0] + u[0] * c + v[0] * s;
      pos[o++] = at[1] + u[1] * c + v[1] * s;
      pos[o++] = at[2] + u[2] * c + v[2] * s;
    }
  }

  /** 法线：沿布料方向的差，叉乘绕圈方向的差。首尾两列（贴图接缝）算出来一样，看不出接缝 */
  commit() {
    const { pos, nor, rows, cols, seg } = this;
    for (let r = 0; r < rows; r++) {
      const up = (r > 0 ? r - 1 : 0) * cols;
      const dn = (r < rows - 1 ? r + 1 : r) * cols;
      const me = r * cols;
      for (let i = 0; i < cols; i++) {
        const a = (up + i) * 3;
        const b = (dn + i) * 3;
        const c = (me + (i > 0 ? i - 1 : seg - 1)) * 3;
        const d = (me + (i < seg - 1 ? i + 1 : i + 1 - seg)) * 3;
        const [x1, y1, z1] = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
        const [x2, y2, z2] = [pos[d] - pos[c], pos[d + 1] - pos[c + 1], pos[d + 2] - pos[c + 2]];
        const x = y1 * z2 - z1 * y2;
        const y = z1 * x2 - x1 * z2;
        const z = x1 * y2 - y1 * x2;
        const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
        const o = (me + i) * 3;
        nor[o] = x * k;
        nor[o + 1] = y * k;
        nor[o + 2] = z * k;
      }
    }
    this.attrs.forEach((x) => (x.needsUpdate = true));
  }
}

export interface Cuff {
  /** 0..1 在第一段骨头上，1..2 在第二段上 */
  t: number;
  /** 弯曲平面以外的半径（左右） */
  u: number;
  /** 弯曲平面以内的半径（前后） */
  v: number;
}

/** 裹在两段骨头外面的布料。关节处按 bend 的半径圆滑地弯过去 */
export class Sleeve {
  readonly sweep: Sweep;
  private static readonly CAP = 4;

  constructor(
    private readonly cuffs: Cuff[],
    seg: number,
    private readonly bend: number,
    material?: (t: number, col: number) => number,
  ) {
    const C = Sleeve.CAP;
    this.sweep = new Sweep(C + cuffs.length + 1, seg, {
      material: material && ((row, col) => (row < C ? material(0, col) : row >= C + cuffs.length - 1 ? material(2, col) : material((cuffs[row - C].t + cuffs[row - C + 1].t) / 2, col))),
    });
  }

  /** a → b → c 三个关节；side 是弯曲平面的法线，决定截面的左右方向 */
  update(a: V3, b: V3, c: V3, side: V3) {
    const ab = sub(b, a);
    const bc = sub(c, b);
    const [la, lc] = [Math.hypot(...ab), Math.hypot(...bc)];
    const d1 = mul(ab, 1 / la);
    const d2 = mul(bc, 1 / lc);
    const ra = this.bend / la;
    const rc = this.bend / lc;
    const p0 = mad(b, d1, -this.bend);
    const p2 = mad(b, d2, this.bend);
    const place = (row: number, at: V3, t: V3, u: number, v: number) => {
      const lat = norm(mad(side, t, -dot(side, t)));
      this.sweep.ring(row, at, lat, cross(lat, t), u, v);
    };
    const first = this.cuffs[0];
    for (let i = 0; i < Sleeve.CAP; i++) {
      const k = ((i + 0.04) / Sleeve.CAP) * (Math.PI / 2);
      const s = Math.sin(k);
      place(i, mad(mad(a, d1, first.t * la), d1, -Math.cos(k) * first.u * 0.9), d1, first.u * s, first.v * s);
    }
    this.cuffs.forEach(({ t, u, v }, i) => {
      let at: V3;
      let dir: V3;
      if (t <= 1 - ra) [at, dir] = [mad(a, d1, t * la), d1];
      else if (t >= 1 + rc) [at, dir] = [mad(b, d2, (t - 1) * lc), d2];
      else {
        const k = (t - 1 + ra) / (ra + rc);
        const j = 1 - k;
        at = add(add(mul(p0, j * j), mul(b, 2 * j * k)), mul(p2, k * k));
        dir = norm(add(mul(d1, j), mul(d2, k)));
      }
      place(Sleeve.CAP + i, at, dir, u, v);
    });
    // 袖口往里收一圈，看不到里面是空的
    const last = this.cuffs[this.cuffs.length - 1];
    place(Sleeve.CAP + this.cuffs.length, mad(b, d2, (last.t - 1) * lc - 0.012), d2, last.u * 0.3, last.v * 0.3);
    this.sweep.commit();
  }
}
