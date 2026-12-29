/** 远处的东西：天空、远山、松树和树影 */
import {
  BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace,
} from 'three';
import { TAU, V3, clamp, lerp, smooth } from './math';
import { C } from './palette';
import { SUN } from './snow';

export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 一堆三角形，每个面一种颜色 */
class Facets {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  tri(a: V3, b: V3, c: V3, ...cs: Color[]) {
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) {
      const k = cs[Math.min(i, cs.length - 1)];
      this.col.push(k.r, k.g, k.b);
    }
  }
  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.computeVertexNormals();
    return g;
  }
}

/** 松树：一层层下垂的枝叶，每层上半截压着雪 */
function pine(seed: number): BufferGeometry {
  const f = new Facets();
  const r = seeded(seed);
  const [deep, leaf, snow, cool, bark] = [0x123c32, 0x2a6b58, 0xffffff, 0xd3e4ee, 0x4a3a30].map((c) => new Color(c));
  const seg = 14;
  const tiers = 5;
  for (let i = 0; i < 6; i++) {
    const [a, b] = [(i / 6) * TAU, ((i + 1) / 6) * TAU];
    const p = (t: number, y: number): V3 => [Math.cos(t) * 0.11, y, Math.sin(t) * 0.11];
    f.tri(p(a, 0), p(a, 0.7), p(b, 0), bark);
    f.tri(p(b, 0), p(a, 0.7), p(b, 0.7), bark);
  }
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1);
    const base = lerp(0.42, 2.75, k);
    const h = lerp(1.35, 1.2, k);
    const R = lerp(1.08, 0.42, k ** 0.85);
    const twist = r() * TAU;
    const ring = (rad: number, y: number, star: number, wob: number) =>
      Array.from({ length: seg }, (_, i): V3 => {
        const a = twist + (i / seg) * TAU;
        const odd = i % 2;
        const q = rad * (odd ? 1 - star : 1) * (1 + (r() - 0.5) * wob);
        return [Math.cos(a) * q, base + y + (odd ? star * 0.32 : 0) + (r() - 0.5) * wob * 0.12, Math.sin(a) * q];
      });
    const top: V3 = [0, base + h, 0];
    const mid = ring(R * 0.5, h * 0.4, 0.14, 0.1);
    const rim = ring(R, 0, 0.24, 0.12);
    const cap = ring(R * 0.62, h * 0.31, 0.34, 0.18);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      f.tri(rim[i], mid[i], rim[j], deep, leaf, deep);
      f.tri(rim[j], mid[i], mid[j], deep, leaf, leaf);
      f.tri(mid[i], top, mid[j], leaf);
      // 雪盖在枝叶外面一点点
      const lift = (p: V3): V3 => [p[0] * 1.12, p[1] + 0.03, p[2] * 1.12];
      f.tri(lift(cap[i]), [0, top[1] + 0.035, 0], lift(cap[j]), cool, snow, cool);
    }
  }
  return f.geometry();
}

/** 树影：顺着阳光的方向，中间深边上淡 */
function shadowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const px = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) {
      const u = (x + 0.5) / 64 - 1;
      const v = (y + 0.5) / 128;
      // 根部宽、树梢尖
      const half = lerp(0.78, 0.12, smooth(clamp(v, 0, 1)));
      const a = smooth((half - Math.abs(u)) / 0.3) * smooth(v / 0.14) * (1 - smooth((v - 0.45) / 0.55));
      px.data.set([120, 156, 184, Math.round(190 * a)], (y * 128 + x) * 4);
    }
  g.putImageData(px, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export interface Forest {
  trees: InstancedMesh[];
  shadows: InstancedMesh;
  /** 每棵树：离雪道边多远、沿坡的位置、大小、转角 */
  at: { x: number; z: number; s: number; turn: number; kind: number }[];
}

export function forest(count: number, tile: number): Forest {
  const r = seeded(21);
  const at = Array.from({ length: count }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * (2.6 + r() ** 1.5 * 24),
    z: r() * tile,
    s: 0.72 + r() ** 1.3 * 0.9,
    turn: r() * TAU,
    kind: i % 3 === 0 ? 1 : 0,
  }));
  const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const trees = [pine(5), pine(17)].map((g, k) => {
    const im = new InstancedMesh(g, mat, at.filter((t) => t.kind === k).length);
    im.frustumCulled = false;
    return im;
  });
  const plane = new PlaneGeometry(1.9, 3.3).rotateX(-Math.PI / 2).translate(0, 0, 1.3);
  // 贴图的下边（v = 0）对着树根
  plane.rotateY(Math.atan2(-SUN.x, -SUN.z));
  const shadows = new InstancedMesh(plane, new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), count);
  shadows.frustumCulled = false;
  return { trees, shadows, at };
}

/** 一圈远山。每座山两个面，一面向光一面背光 */
export function ridges(): Group {
  const out = new Group();
  const range = (rad: number, h: number, base: number, n: number, seed: number, lit: number, dark: number, order: number) => {
    const r = seeded(seed);
    const f = new Facets();
    const [L, D] = [new Color(lit), new Color(dark)];
    const fade = new Color(C.sky);
    const at = (a: number, y: number): V3 => [Math.sin(a) * rad, y, Math.cos(a) * rad];
    for (let i = 0; i < n; i++) {
      const a = ((i + (r() - 0.5) * 0.6) / n) * TAU;
      const w = (TAU / n) * lerp(0.85, 1.5, r());
      const top = base + h * lerp(0.7, 1, r());
      const peak = at(a, top);
      const fold = a + w * (r() - 0.5) * 0.5;
      const [bl, bm, br] = [at(a - w, base), at(fold, base), at(a + w, base)];
      // 山腰的折线，让轮廓不是一个光秃秃的三角形
      const sl = at(a - w * lerp(0.32, 0.5, r()), lerp(base, top, lerp(0.5, 0.66, r())));
      const sr = at(a + w * lerp(0.32, 0.5, r()), lerp(base, top, lerp(0.5, 0.66, r())));
      const sm = at(lerp(a, fold, 0.5) + w * 0.06, lerp(base, top, 0.52));
      // 从里面往外看：左右和角度的增减相反
      f.tri(peak, sr, sm, L);
      f.tri(sr, br, bm, L, fade, fade);
      f.tri(sr, bm, sm, L, fade, L);
      f.tri(peak, sm, sl, D);
      f.tri(sl, sm, bm, D, D, fade);
      f.tri(sl, bm, bl, D, fade, fade);
    }
    const m = new Mesh(f.geometry(), new MeshBasicMaterial({ vertexColors: true, fog: false, side: DoubleSide, depthWrite: false, depthTest: false }));
    m.renderOrder = order;
    m.frustumCulled = false;
    out.add(m);
  };
  range(96, 43, -24, 17, 3, 0xe9f3f9, 0xc6dbe8, -8);
  range(88, 32, -24, 25, 11, 0xd8e8f1, 0xaccadb, -7);
  return out;
}

/** 天空：地平线亮，头顶深一点 */
export function sky(): Mesh {
  const g = new SphereGeometry(110, 24, 16);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const [low, high] = [new Color(C.sky), new Color(0x7fb4d3)];
  const c = new Color();
  for (let i = 0; i < p.count; i++) {
    c.copy(low).lerp(high, smooth((p.getY(i) / 110 - 0.02) / 0.75));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false, depthTest: false }));
  m.renderOrder = -9;
  m.frustumCulled = false;
  return m;
}
