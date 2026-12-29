/** 雪上的两样东西：板子压出的沟，和板刃扬起的雪 */
import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, DynamicDrawUsage, Group, LinearFilter, LinearMipmapLinearFilter, Mesh,
  MeshBasicMaterial, Points, RepeatWrapping, RGBAFormat, ShaderMaterial, SRGBColorSpace,
} from 'three';
import { clamp, headingFwd, headingLeft, lerp } from './math';
import type { TrackPoint } from './track';

/** 阳光照过来的方向：斜坡坐标系，已归一化 */
export const SUN = { x: -3.7, y: 6.6, z: 4.4 };
const flat = Math.hypot(SUN.x, SUN.z);

/** 最多画多少个截面。取点按远近来，一般只用到三分之一 */
const ROWS = 420;
/** 再远就全在雾里了 */
const FAR = 80;
const COLS = 8;

/** 刷痕里的细条：横向随机深浅，顺着走就成了一道道划痕 */
function streaks(): DataTexture {
  const n = 64;
  const px = new Uint8Array(n * 4);
  let s = 9;
  for (let i = 0; i < n; i++) {
    s = (s * 16807) % 2147483647;
    const v = 255 - Math.round(46 * (s / 2147483647) ** 1.6);
    px.set([v, Math.min(255, v + 5), Math.min(255, v + 8), 255], i * 4);
  }
  const t = new DataTexture(px, n, 1, RGBAFormat);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** 一块板的雪痕。横截面是一条沟：背光的沟壁暗、向光的亮，外面堆着推出来的雪 */
export class TrackRibbon {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly pos = new Float32Array(ROWS * COLS * 3);
  private readonly col = new Float32Array(ROWS * COLS * 4);
  private readonly uv = new Float32Array(ROWS * COLS * 2);
  private readonly depth = new Float32Array(ROWS);
  private readonly at = new Float32Array(ROWS);
  private readonly attrs: BufferAttribute[];
  private readonly shade = new Color(0x7fa4bf);
  private readonly mid = new Color(0xb3ccdd);
  private readonly lit = new Color(0xffffff);
  private n = 0;

  constructor() {
    const g = new BufferGeometry();
    this.attrs = [
      new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage),
      new BufferAttribute(this.col, 4).setUsage(DynamicDrawUsage),
      new BufferAttribute(this.uv, 2).setUsage(DynamicDrawUsage),
    ] as BufferAttribute[];
    ['position', 'color', 'uv'].forEach((k, i) => g.setAttribute(k, this.attrs[i]));
    const idx: number[] = [];
    for (let i = 0; i < ROWS - 1; i++)
      for (let k = 0; k < COLS - 1; k++) {
        const a = i * COLS + k;
        idx.push(a, a + COLS, a + 1, a + 1, a + COLS, a + COLS + 1);
      }
    g.setIndex(idx);
    this.mesh = new Mesh(
      g,
      new MeshBasicMaterial({ map: streaks(), vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /** eye：镜头在斜坡坐标系里的位置；px：一米外的一米有多少像素 */
  begin(eye: { x: number; y: number; z: number }, px: number) {
    this.n = 0;
    this.eye = eye;
    this.px = px;
  }

  private eye = { x: 0, y: 1, z: 0 };
  private px = 600;

  /** 隔几个点取一个，0 = 太远了不画。近处约 10 厘米一个，越远越稀。取 2 的幂、按序号取，前后两帧取到同一批点，痕迹不会抖 */
  private stride(p: TrackPoint, dx: number, dz: number) {
    const dist = Math.hypot(p.x + dx - this.eye.x, p.z + dz - this.eye.z);
    if (dist > FAR) return 0;
    const want = clamp(0.018 * dist, 0.08, 0.6) / Math.max(1e-3, p.step);
    return want < 2 ? 1 : want < 4 ? 2 : want < 8 ? 4 : 8;
  }

  /** 这个地方要画多宽才有一个多像素。太细的线在远处会断成虚线 */
  private least(x: number, z: number, px: number, pz: number) {
    const [dx, dz] = [x - this.eye.x, z - this.eye.z];
    const flatDist = Math.hypot(dx, dz) || 1;
    const dist = Math.hypot(flatDist, this.eye.y);
    const along = (px * dx + pz * dz) / flatDist;
    const seen = Math.sqrt(1 - along * along + ((along * this.eye.y) / dist) ** 2);
    return Math.min(0.3, (0.8 * dist) / (this.px * Math.max(0.03, seen)));
  }

  /** j：第几个取样点；不填 = 此刻板子的位置，一定要画 */
  readonly add = (p: TrackPoint, dx: number, dz: number, j?: number) => {
    if (this.n >= ROWS) return;
    if (j !== undefined) {
      const every = this.stride(p, dx, dz);
      if (every === 0 || j % every !== 0) return;
    }
    const { x, z, px, pz } = p;
    const row = this.n++;
    this.at[row] = j ?? Infinity;
    const w = Math.max(p.w, this.least(x + dx, z + dz, px, pz));
    // 加宽了多少就淡多少，但不会淡到看不见
    this.depth[row] = p.a * Math.max(0.55, Math.sqrt(p.w / w));
    const [bl, br] = [0.02 + Math.max(0, p.berm), 0.02 + Math.max(0, -p.berm)];
    // 阳光从左还是从右照进这条沟
    const sun = (px * SUN.x + pz * SUN.z) / flat;
    const span = w + Math.max(bl, br);
    const put = (k: number, off: number, a: Color, b: Color, t: number) => {
      const o = row * COLS + k;
      const along = p.skew * (off / span);
      this.pos[o * 3] = x + dx + px * off - pz * along;
      this.pos[o * 3 + 1] = 0.006;
      this.pos[o * 3 + 2] = z + dz + pz * off + px * along;
      this.col[o * 4] = lerp(a.r, b.r, t);
      this.col[o * 4 + 1] = lerp(a.g, b.g, t);
      this.col[o * 4 + 2] = lerp(a.b, b.b, t);
      this.uv[o * 2] = off / 0.34;
      this.uv[o * 2 + 1] = 0.5;
    };
    const wall = (l: number) => 0.5 + 0.5 * l;
    put(0, -(w + br), this.mid, this.lit, wall(-sun));
    put(1, -(w + br * 0.45), this.mid, this.lit, wall(-sun));
    put(2, -w, this.shade, this.lit, wall(sun));
    put(3, -w * 0.6, this.mid, this.mid, 0);
    put(4, w * 0.6, this.mid, this.mid, 0);
    put(5, w, this.shade, this.lit, wall(-sun));
    put(6, w + bl * 0.45, this.mid, this.lit, wall(sun));
    put(7, w + bl, this.mid, this.lit, wall(sun));
  };

  /** 每一列有多浓 */
  private static readonly ALPHA = [0, 0.85, 0.95, 0.5, 0.5, 0.95, 0.85, 0];

  /** fade：从第几个取样点到第几个，由无到有慢慢显出来 */
  end(fade?: [from: number, to: number]) {
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const a = this.depth[i] * (fade ? clamp((this.at[i] - fade[0]) / (fade[1] - fade[0]), 0, 1) : 1);
      for (let k = 0; k < COLS; k++) this.col[(i * COLS + k) * 4 + 3] = a * TrackRibbon.ALPHA[k];
    }
    for (const a of this.attrs) {
      // 只把用到的部分传给显卡
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * COLS * a.itemSize);
      a.needsUpdate = true;
    }
    this.mesh.geometry.setDrawRange(0, Math.max(0, (n - 1) * (COLS - 1) * 6));
  }
}

/* ---------------------------------------------------------------- 扬雪 */

const PUFFS = 860;
const hash = (a: number, b: number) => {
  let t = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b ^ 0x5bd1e995, 0xc2b2ae35);
  t = Math.imul(t ^ (t >>> 15), 0x2c1b3c6d);
  t = Math.imul(t ^ (t >>> 12), 0x297a2d39);
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
};

/** grow：画多大。雾要比雪粒大出几倍 */
const SPRAY_POINT = `attribute float size;
uniform float px;
uniform float grow;
varying float soft;
void main() {
  vec4 v = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * v;
  float s = size * px / -v.z;
  gl_PointSize = size > 0.0 ? grow * max(1.4, s) : 0.0;
  soft = clamp(2.2 / max(1.0, s), 0.04, 0.6);
}`;
const SPRAY_MIST = `uniform vec3 shade;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = 1.0 - smoothstep(0.0, 1.0, r);
  gl_FragColor = vec4(shade, 0.22 * a * a);
  #include <colorspace_fragment>
}`;
const SPRAY_SHADE = `uniform vec3 shade;
varying float soft;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  gl_FragColor = vec4(shade, 0.8 * (1.0 - smoothstep(1.0 - soft * 1.6, 1.0, r)));
  #include <colorspace_fragment>
}`;
const SPRAY_LIT = `uniform vec3 lit;
uniform vec3 shade;
varying float soft;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float body = length(p - vec2(-0.1, -0.15));
  float top = length(p - vec2(-0.26, -0.36));
  vec3 c = mix(mix(lit, shade, 0.2), lit, 1.0 - smoothstep(0.62 - soft, 0.62 + soft, top));
  gl_FragColor = vec4(c, 1.0 - smoothstep(0.82 - soft, 0.82 + soft * 0.4, body));
  #include <colorspace_fragment>
}`;

/** 从某个过去时刻查板子在哪。age 是多少秒以前 */
export type Past = (age: number, side: 'L' | 'R', visit: (p: TrackPoint, dx: number, dz: number) => void) => void;

/**
 * 每一粒雪的位置只由“现在是第几秒”决定，不累加状态。
 * 所以停住时雪会定在空中，拖进度条、慢放、往回拖都对得上。
 */
export class Spray {
  readonly root = new Group();
  private readonly px = { value: 600 };
  private readonly pos = new Float32Array(PUFFS * 3);
  /** 每一团的直径，0 = 不画 */
  private readonly size = new Float32Array(PUFFS);
  private readonly attrs: BufferAttribute[];

  constructor() {
    this.attrs = [new BufferAttribute(this.pos, 3), new BufferAttribute(this.size, 1)].map((a) => a.setUsage(DynamicDrawUsage) as BufferAttribute);
    const cloud = (count: number) => {
      const g = new BufferGeometry();
      g.setAttribute('position', this.attrs[0]);
      g.setAttribute('size', this.attrs[1]);
      g.setDrawRange(0, count);
      return g;
    };
    const g = cloud(PUFFS);
    // 白雪飞在白雪前面，要靠冷色的暗边才看得见。先画完所有暗的，再画所有亮的，
    // 挨在一起的雪粒就连成一团，只有整团的背光面露出暗边
    // 雾是一大片半透明，最费显卡，隔一半画一团就够浓
    this.root.add(this.layer(cloud(PUFFS / 2), 3, SPRAY_MIST, 5), this.layer(g, 4, SPRAY_SHADE), this.layer(g, 5, SPRAY_LIT));
  }

  private layer(g: BufferGeometry, order: number, fragmentShader: string, grow = 1) {
    const uniforms = { px: this.px, grow: { value: grow }, lit: { value: new Color(0xffffff) }, shade: { value: new Color(0x9dc0d7) } };
    const m = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms, vertexShader: SPRAY_POINT, fragmentShader }));
    m.frustumCulled = false;
    m.renderOrder = order;
    return m;
  }

  /** 画布上一米高的东西在一米外有多少像素 */
  setScale(px: number) {
    this.px.value = px;
  }

  update(time: number, past: Past) {
    const G = 9.81;
    for (let i = 0; i < PUFFS; i++) {
      const life = lerp(0.3, 0.85, hash(i, 1) ** 1.4);
      const beat = time / life + hash(i, 2);
      const born = Math.floor(beat);
      const age = (beat - born) * life;
      this.size[i] = 0;
      past(age, i % 2 ? 'L' : 'R', (p, dx, dz) => {
        const r = (k: number) => hash(i + k * 1031, born);
        if (p.spray <= 0.015 || r(3) > 0.12 + p.spray * 1.1) return;
        const ski = headingFwd(p.yaw);
        const slip = p.dir - p.yaw;
        // 雪堆在板子的哪一边，就往哪一边飞
        const side = Math.sign(p.berm) || 1;
        const l = headingLeft(p.yaw);
        const [ox, oz] = [l[0] * side, l[2] * side];
        // 顺着滑时雪从中后段的刃口出来，横过来刮时整条刃都在推
        const s = lerp(-0.74, lerp(0.4, 0.78, Math.abs(Math.sin(slip))), r(4) ** 0.8);
        const gap = lerp(0.035, 0.09, r(10));
        // 横着刮的时候，雪是被板子推着走的，不会比板子慢
        const shove = Math.max(0, Math.sin(slip) * p.v * side) * lerp(1, 1.22, r(11));
        const push = (0.35 + 2.1 * r(5)) * (0.45 + 0.9 * p.spray);
        const up = (0.45 + 2.5 * r(6) * r(7)) * (0.45 + 0.95 * p.spray);
        const carry = Math.cos(slip) * p.v * lerp(0.3, 0.72, r(8));
        // 大团轻、飞不远；小粒重、甩得开
        const big = r(9) ** lerp(4, 2.2, p.spray);
        const drag = lerp(1.6, 4.2, big);
        const d = (1 - Math.exp(-drag * age)) / drag;
        const y = up * d - lerp(0.44, 0.16, big) * G * age * age;
        const o = i * 3;
        const out = gap + shove * age + push * d;
        const on = s + carry * d;
        this.pos[o] = p.x + dx + ski[0] * on + ox * out;
        this.pos[o + 1] = Math.max(0.012, y + 0.02);
        this.pos[o + 2] = p.z + dz + ski[2] * on + oz * out;
        // 出来时迅速涨开，最后缩小消失；落回雪面的也很快化掉
        const k = age / life;
        this.size[i] = lerp(0.014, 0.105, big) * (0.55 + 0.8 * p.spray) * clamp(k / 0.16, 0.25, 1) * (1 - k ** 2.2) * (y < 0 ? Math.exp(y * 7) : 1);
      });
    }
    this.attrs.forEach((a) => (a.needsUpdate = true));
  }
}
