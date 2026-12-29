/**
 * 把动作变成雪痕图形（SVG path）。
 *
 * 路线按真实位移缩放；两块板的间距和刷痕的宽度单独放大，
 * 不然缩到图标大小以后，细线和刷痕就分不出来了。
 */
import { headingLeft, mod } from '../engine/math';
import type { Motion } from '../engine/motion';
import { TrackPoint, trackPoint } from '../engine/track';

export interface Trace {
  /** 每块板一条 path */
  paths: string[];
  w: number;
  h: number;
}

interface Dot {
  x: number;
  y: number;
  /** 法线方向（已乘半宽） */
  nx: number;
  ny: number;
  on: boolean;
}

const f1 = (v: number) => {
  const s = v.toFixed(1);
  return s.endsWith('.0') ? s.slice(0, -2) : s;
};

/** 一串点 → 带宽度的色带；抬起板子的地方断开 */
function ribbon(dots: Dot[]): string {
  let out = '';
  let run: Dot[] = [];
  const flush = () => {
    if (run.length > 1) {
      const a = run.map((d) => `${f1(d.x + d.nx)} ${f1(d.y + d.ny)}`);
      const b = run.map((d) => `${f1(d.x - d.nx)} ${f1(d.y - d.ny)}`).reverse();
      out += `M${a.join('L')}L${b.join('L')}Z`;
    }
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

/** 空间中的真实路线，用作练习图标 */
export function traceGlyph(m: Motion, o: GlyphOptions): Trace {
  const { w, h, pad = 0, detail = 11, hair = 0.75, samples = 44, dir = 'down', cycles = 1 } = o;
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
  const cx = (x0 + x1) / 2;
  // 连续弯首尾要接得上，不居中，直接从边缘开始
  const zOff = m.loop === 'cycle' && z1 - z0 > 1 ? pad : (along - (z1 - z0) * s) / 2;

  const side = (sd: 'L' | 'R') => {
    const dots: Dot[] = cs.map((c) => {
      const t = trackPoint(c, sd);
      // 从中线到这块板的偏移，用放大比例画
      const ox = (t.x - c.x) * detail;
      const oz = (t.z - c.z) * detail;
      const lx = (c.x - cx) * s + ox;
      const lz = (c.z - z0) * s + zOff + oz;
      const half = Math.max(hair, (t.w - 0.03) * detail);
      return place(dir, across, lx, lz, t, half);
    });
    return ribbon(dots);
  };
  return { paths: [side('L'), side('R')].filter(Boolean), w, h };
}

function place(dir: 'down' | 'right', across: number, lx: number, lz: number, t: TrackPoint, half: number): Dot {
  // 画面从山上往山下看：滑手的左手边在画面右侧
  return dir === 'down'
    ? { x: across / 2 + lx, y: lz, nx: t.px * half, ny: t.pz * half, on: t.a > 0 }
    : { x: lz, y: across / 2 - lx, nx: t.pz * half, ny: -t.px * half, on: t.a > 0 };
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
  const { w, h, detail = 12, hair = 1.1, samples = 72 } = o;
  const cs = Array.from({ length: samples + 1 }, (_, i) => m.at(i / samples));
  const xs = cs.map((c) => c.x);
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const amp = h - detail * 1.9;
  const s = hi - lo < 0.4 ? 0 : Math.min(amp / (hi - lo), 14);
  const mid = (lo + hi) / 2;
  const y = (x: number) => h / 2 - (x - mid) * s;
  const side = (sd: 'L' | 'R') =>
    ribbon(
      cs.map((c, i) => {
        const t = trackPoint(c, sd);
        const l = headingLeft((c.yawL + c.yawR) / 2);
        const gap = (sd === 'L' ? 1 : -1) * c.stance * 0.5 * detail * Math.max(0.55, Math.abs(l[0]));
        return { x: (i / samples) * w, y: y(c.x) - gap, nx: 0, ny: Math.max(hair, (t.w - 0.03) * detail * 0.8), on: t.a > 0 };
      }),
    );
  return {
    paths: [side('L'), side('R')].filter(Boolean),
    w,
    h,
    at: (p) => y(m.at(m.loop === 'cycle' ? mod(p, 1) : Math.min(1, Math.max(0, p))).x),
  };
}
