import { BufferAttribute, BufferGeometry, LatheGeometry, Vector2 } from 'three';

/** 一头粗一头细的胶囊，沿 +Y 从 0 到 length */
export function limb(r1: number, r2: number, length: number, seg = 14): BufferGeometry {
  const pts: Vector2[] = [];
  const cap = 6;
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

export interface Section {
  y: number;
  /** 半宽（左右） */
  w: number;
  /** 半深（前后） */
  d: number;
  /** 前后偏移 */
  z?: number;
  /** 超椭圆指数：2 = 椭圆，越大越方 */
  n?: number;
}

/** 沿 +Y 放样的一串超椭圆截面，两端封口。用来做躯干、髋、头盔、雪鞋 */
export function loft(sections: Section[], seg = 20): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const ring = (s: Section) => {
    const n = s.n ?? 2.4;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const t = Math.sin(a);
      pos.push(
        Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * s.w,
        s.y,
        (s.z ?? 0) + Math.sign(t) * Math.pow(Math.abs(t), 2 / n) * s.d,
      );
    }
  };
  sections.forEach(ring);
  const rows = sections.length;
  for (let r = 0; r < rows - 1; r++) {
    for (let i = 0; i < seg; i++) {
      const a = r * seg + i;
      const b = r * seg + ((i + 1) % seg);
      const c = a + seg;
      const d = b + seg;
      idx.push(a, c, b, b, c, d);
    }
  }
  const capAt = (row: number, flip: boolean) => {
    const s = sections[row];
    const centre = pos.length / 3;
    pos.push(0, s.y, s.z ?? 0);
    for (let i = 0; i < seg; i++) {
      const a = row * seg + i;
      const b = row * seg + ((i + 1) % seg);
      if (flip) idx.push(centre, a, b);
      else idx.push(centre, b, a);
    }
  };
  capAt(0, true);
  capAt(rows - 1, false);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
