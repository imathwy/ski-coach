/**
 * 把动作变成雪痕图形（SVG path）。
 *
 * 路线按真实位移缩放；两块板的间距和刷痕的宽度单独放大，
 * 不然缩到图标大小以后，细线和刷痕就分不出来了。
 * 原地迈步是另一种画法：印子就是板子，板子和路用同一个比例。
 */
import { clamp, headingLeft, mod } from '../engine/math';
import { Motion, sampleMotion } from '../engine/motion';
import { TrackPoint, trackPoint } from '../engine/track';

export interface Trace {
  /** 每块板一条 path */
  paths: string[];
  w: number;
  h: number;
}

type Pt = [x: number, y: number];

interface Dot {
  x: number;
  y: number;
  /** 法线方向（已乘半宽） */
  nx: number;
  ny: number;
  on: boolean;
}

const SIDES = ['L', 'R'] as const;

const f1 = (v: number) => {
  const s = v.toFixed(1);
  return s === '-0.0' ? '0' : s.endsWith('.0') ? s.slice(0, -2) : s;
};

/** 差不多在一条直线上的点只留两头：图标直接写在网页里，点越少越好 */
function thin(pts: Pt[]): Pt[] {
  const out = [pts[0]];
  let from = 0;
  for (let i = 2; i < pts.length; i++) {
    const [a, b] = [pts[from], pts[i]];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(dx, dy) || 1;
    if (pts.slice(from + 1, i).some(([x, y]) => Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / len > 0.05)) out.push(pts[(from = i - 1)]);
  }
  if (pts.length > 1) out.push(pts[pts.length - 1]);
  return out;
}

const poly = (pts: Pt[]) => `M${pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')}Z`;

/** 一串点 → 带宽度的色带；抬起板子的地方断开 */
function ribbon(dots: Dot[]): string {
  let out = '';
  let run: Dot[] = [];
  const flush = () => {
    const edge = (k: 1 | -1) => thin(run.map((d): Pt => [d.x + d.nx * k, d.y + d.ny * k]));
    if (run.length > 1) out += poly([...edge(1), ...edge(-1).reverse()]);
    run = [];
  };
  for (const d of dots) {
    if (d.on) run.push(d);
    else flush();
  }
  flush();
  return out;
}

export interface GlyphOptions {
  w: number;
  h: number;
  /** 上下留白 */
  pad?: number;
  /** 板距和刷痕的放大比例（像素/米） */
  detail?: number;
  /** 细线的最小半宽（像素） */
  hair?: number;
  samples?: number;
  /** 'down' 山下在下面；'right' 山下在右边 */
  dir?: 'down' | 'right';
  cycles?: number;
}

/** 蹬冰、葫芦步：一个循环很短，两只脚各走各的 */
const apart = (m: Motion) =>
  m.loop === 'cycle' &&
  Math.hypot(...m.drift) < 12 &&
  [0.2, 0.4, 0.6, 0.8].some((p) => {
    const c = m.at(p);
    return Math.abs(c.dirL - c.dirR) > 0.05;
  });

/** 空间中的真实路线，用作练习图标 */
export function traceGlyph(m: Motion, o: GlyphOptions): Trace {
  if (m.prints) return printGlyph(m, o);
  // 一趟有很多弯：线画细一点，左右拉宽一点，每个弯才看得清
  const many = (m.bends ?? 0) > 2;
  // 两只脚各走各的：多画一个循环，两条线都按脚的实际位置画
  const own = apart(m);
  const { w, h, pad = 0, detail = many ? 7.5 : 11, hair = many ? 0.7 : 0.75, dir = 'down', cycles = own ? 2 : 1 } = o;
  const samples = o.samples ?? (many ? m.bends! * 20 : 44);
  const along = dir === 'down' ? h : w;
  const across = dir === 'down' ? w : h;
  const n = samples * cycles;
  const cs = Array.from({ length: n + 1 }, (_, i) => {
    const u = i / samples;
    const k = m.loop === 'cycle' ? Math.min(Math.floor(u), cycles - 1) : 0;
    const c = m.at(u - k);
    return { ...c, x: c.x + m.drift[0] * k, z: c.z + m.drift[1] * k };
  });
  const xs = cs.map((c) => c.x);
  const zs = cs.map((c) => c.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const room = 0.9 * detail; // 给刷痕留边
  const s = Math.min((along - pad * 2) / Math.max(0.5, z1 - z0), (across - room * 2) / Math.max(0.5, x1 - x0));
  const wide = many ? clamp((across * 0.5 - room * 2) / ((x1 - x0) * s), 1, 2.4) : own ? 3 : 1;
  const cx = (x0 + x1) / 2;
  // 连续弯首尾要接得上，不居中，直接从边缘开始
  const zOff = m.loop === 'cycle' && z1 - z0 > 1 ? pad : (along - (z1 - z0) * s) / 2;

  const side = (sd: 'L' | 'R') => {
    const dots: Dot[] = cs.map((c) => {
      const t = trackPoint(c, sd);
      // 左右拉宽以后，线的走向变了，法线跟着变
      const k = 1 / Math.hypot(t.px, t.pz * wide);
      const [px, pz] = [t.px * k, t.pz * k * wide];
      // 从中线到这块板的偏移，用放大比例画
      const [dx, dz] = [t.x - c.x, t.z - c.z];
      const [left, fwd] = [(dx * t.px + dz * t.pz) * detail, (dz * t.px - dx * t.pz) * detail];
      const [ox, oz] = own ? [dx * s * wide, dz * s] : [left * px - fwd * pz, left * pz + fwd * px];
      const lx = (c.x - cx) * s * wide + ox;
      const lz = (c.z - z0) * s + zOff + oz;
      const half = Math.max(hair, (t.w - 0.03) * detail);
      const [x, y] = place(dir, across, lx, lz);
      const [nx, ny] = place(dir, 0, px * half, pz * half);
      return { x, y, nx, ny, on: t.a > 0 };
    });
    return ribbon(dots);
  };
  return { paths: SIDES.map(side).filter(Boolean), w, h };
}

/** 画面从山上往山下看：滑手的左手边在画面右侧 */
const place = (dir: 'down' | 'right', across: number, lx: number, lz: number): Pt => (dir === 'down' ? [across / 2 + lx, lz] : [lz, across / 2 - lx]);

/** 踩一脚，印一条。按先后给出每一脚的四个角（米），x 朝滑手左边，z 朝山下 */
function stamps(m: Motion, sd: 'L' | 'R', laps: number): Pt[][] {
  const S = 60;
  const once = m.loop === 'once';
  const out: Pt[][] = [];
  const stamp = (a: TrackPoint, b: TrackPoint) => {
    const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    // 板子宽 10 厘米
    const at = (k: number, j: number): Pt => [x + a.px * a.w * k + a.pz * 0.05 * j, z + a.pz * a.w * k - a.px * 0.05 * j];
    out.push([at(1, 1), at(1, -1), at(-1, -1), at(-1, 1)]);
  };
  let a: TrackPoint | null = null;
  let b: TrackPoint | null = null;
  // 循环动作里，一开始踩着的那一脚属于上一个循环，不算
  let fresh = once;
  for (let i = 0; i <= (once ? 1 : laps + 1) * S; i++) {
    const t = trackPoint(once ? m.at(i / S) : sampleMotion(m, i / S), sd);
    if (t.a > 0) {
      if (a || (fresh && i <= laps * S)) [a, b] = [a ?? t, t];
    } else {
      if (a) stamp(a, b!);
      a = null;
      fresh = true;
    }
  }
  // 从头到尾没抬过的脚，印一条
  if (a || !out.length) stamp((a ??= trackPoint(m.at(0), sd)), b ?? a);
  return out;
}

/** 原地迈步的图标：多走几步，才看得出是梯子、鱼骨还是扇子 */
function printGlyph(m: Motion, { w, h, pad = 2, dir = 'down', cycles }: GlyphOptions): Trace {
  const along = (dir === 'down' ? h : w) - pad * 2;
  const across = (dir === 'down' ? w : h) - pad * 2;
  // 最宽画到七成，和别的图标一样轻
  const room = across * 0.7;
  const walk = (laps: number) => {
    const feet = SIDES.map((sd) => stamps(m, sd, laps));
    const [xs, zs] = [0, 1].map((k) => feet.flat(2).map((p) => p[k]));
    const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
    return { feet, x0, z0, wide: Math.max(...xs) - x0, long: Math.max(...zs) - z0 };
  };
  const one = walk(1);
  const step = Math.hypot(...m.drift);
  const laps = cycles ?? (step < 0.05 ? 1 : clamp(Math.floor(((along * one.wide) / room - one.long) / step) + 1, 4, 8));
  const { feet, x0, z0, wide, long } = laps === 1 ? one : walk(laps);
  const s = Math.min(room / wide, along / long);
  const put = ([x, z]: Pt) => {
    const [a, b] = place(dir, across, (x - x0 - wide / 2) * s, (z - z0 - long / 2) * s + along / 2);
    return [a + pad, b + pad] as Pt;
  };
  return { paths: feet.map((f) => f.map((q) => poly(q.map(put))).join('')), w, h };
}

export interface LineOptions {
  w: number;
  h: number;
  detail?: number;
  hair?: number;
  samples?: number;
}

/**
 * 时间轴：横向是时间，纵向是离中线的距离。
 * 横向和进度严格成正比，手指拖到哪，小人就在哪。
 */
export function traceTimeline(m: Motion, o: LineOptions): Trace & { at(p: number): number } {
  const { w, h, detail = 12, hair = 1.1, samples = Math.max(72, (m.bends ?? 0) * 16) } = o;
  const cs = Array.from({ length: samples + 1 }, (_, i) => m.at(i / samples));
  const xs = cs.map((c) => c.x);
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const amp = h - detail * 1.9;
  const s = hi - lo < 0.4 ? 0 : Math.min(amp / (hi - lo), 14);
  const mid = (lo + hi) / 2;
  const y = (x: number) => h / 2 - (x - mid) * s;
  // 站着、原地迈步：板子没有刮雪，只看哪只脚踩着、哪只脚抬着
  const still = cs.every((c) => c.speed < 0.05 || c.air > 0.01);
  const side = (sd: 'L' | 'R') =>
    ribbon(
      cs.map((c, i) => {
        const t = trackPoint(c, sd);
        const l = headingLeft((c.yawL + c.yawR) / 2);
        const gap = (sd === 'L' ? 1 : -1) * c.stance * 0.5 * detail * Math.max(0.55, Math.abs(l[0]));
        const half = still ? hair * 1.2 : Math.max(hair, (t.w - 0.03) * detail * 0.8);
        return { x: (i / samples) * w, y: y(c.x) - gap, nx: 0, ny: half, on: t.a > 0 };
      }),
    );
  return {
    paths: SIDES.map(side).filter(Boolean),
    w,
    h,
    at: (p) => y(m.at(m.loop === 'cycle' ? mod(p, 1) : Math.min(1, Math.max(0, p))).x),
  };
}
