/** 小人身上不变形的零件。都是函数算出来的，没有模型文件。单位是米 */
import { BufferAttribute, BufferGeometry } from 'three';
import { BODY, SKI } from './body';
import { Section, cord, disc, limb, loft, merge, patch, turned } from './geometry';
import { TAU, V3, lerp, smooth } from './math';
import type { Side } from './pose';

const { PI, sin, cos, exp, max, abs, sign } = Math;
const R = BODY.headR;

/* ---------------------------------------------------------------- 头 */

/** 头盔外壳上的一点。th 从头顶往下量，ph = 0 朝前、正值朝左 */
function shell(th: number, ph: number, k: number): V3 {
  const st = sin(th);
  const z = cos(ph);
  // 后脑勺更鼓；头顶中间一道很浅的脊
  const x = sin(ph) * st;
  const ridge = 1 + 0.022 * exp(-((x / 0.24) ** 2)) * max(0, cos(th * 0.9));
  const r = R * k * ridge;
  return [x * r * 1.0, cos(th) * r * 1.05, z * st * r * (z > 0 ? 1.08 : 1.14)];
}
/** 头盔下沿：前面让出雪镜，两侧盖住耳朵，后面收到后颈 */
const brim = (ph: number) => {
  const a = abs(Math.atan2(sin(ph), cos(ph)));
  return PI * (0.385 + 0.265 * smooth((a - 0.95) / 0.55) - 0.035 * smooth((a - 2) / 0.9));
};

export function helmet() {
  const dome = patch(44, 16, (u, v) => shell(max(0.001, v * brim(u * TAU)), u * TAU, 1.13));
  const rim = cord(
    Array.from({ length: 56 }, (_, i) => shell(brim((i / 56) * TAU), (i / 56) * TAU, 1.125)),
    0.0066,
    true,
  );
  /** 头盔上的长条：通风口和中间的饰条 */
  const slot = (ph: number, a: number, b: number, w: number) =>
    patch(4, 8, (u, v) => {
      const th = lerp(a, b, v);
      const half = w * Math.sqrt(max(0, 1 - (2 * v - 1) ** 4));
      return shell(th, ph + ((u - 0.5) * 2 * half) / max(0.25, sin(th)), 1.137);
    });
  // 正中一道饰条从额前贯到脑后，头朝哪边一眼看得出；通风口放在后侧
  const stripe = patch(4, 26, (u, v) => {
    const a = lerp(-1.02, 1.3, v);
    return shell(abs(a) + 1e-3, (a < 0 ? 0 : PI) + ((0.5 - u) * 0.052 * (a < 0 ? 1 : -1)) / max(0.03, sin(abs(a))), 1.139);
  });
  const vents = [0.95, -0.95, 1.62, -1.62].map((s) => slot(s, 0.5, 0.92, 0.055));
  /** 雪镜带绕过头盔 */
  const strap = patch(40, 2, (u, v) => {
    const ph = lerp(1.12, TAU - 1.12, u);
    return shell(PI * (0.475 + 0.03 * sin(u * PI)) + (v - 0.5) * 0.235, ph, 1.146);
  });
  return { dome, dark: merge([rim, stripe, ...vents, strap]) };
}

/** 雪镜轮廓：中心 0、边缘 1。下沿正中让出鼻子 */
function goggleAt(r: number, a: number, k: number, grow: number): V3 {
  const n = 3.1;
  const u = sign(cos(a)) * abs(cos(a)) ** (2 / n) * r;
  const v = sign(sin(a)) * abs(sin(a)) ** (2 / n) * r;
  const nose = 0.3 * exp(-((u / 0.26) ** 2)) * max(0, -v);
  const ph = u * (1.1 + grow);
  const th = PI * 0.487 - (v + nose) * (0.31 + grow);
  const st = sin(th);
  return [sin(ph) * st * R * k, cos(th) * R * k * 1.05, cos(ph) * st * R * k * 1.1];
}
export function goggles() {
  const lens = disc(6, 48, (r, a) => goggleAt(r, a, 1.2 - 0.035 * r * r, 0));
  // 镜片从上到下由亮到暗，像映着天空
  const p = lens.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = smooth((p.getY(i) / R + 0.32) / 0.75);
    const c = [lerp(0.012, 0.16, t * t), lerp(0.035, 0.43, t), lerp(0.045, 0.62, t)];
    col.set(c, i * 3);
  }
  lens.setAttribute('color', new BufferAttribute(col, 3));
  const ring = Array.from({ length: 48 }, (_, i) => goggleAt(1, (i / 48) * TAU, 1.155, 0.035));
  const frame = merge([disc(4, 48, (r, a) => goggleAt(r, a, 1.15 - 0.02 * r, 0.05)), cord(ring, 0.0085, true)]);
  // 斜斜一道反光
  const glare = merge(
    [
      [-0.62, 0.17],
      [-0.33, 0.06],
    ].map(([x, w]) =>
      patch(2, 5, (u, v) => {
        const y = lerp(0.62, -0.5, v);
        const s = x + (u - 0.5) * w + y * 0.2;
        const ph = -s * 1.1;
        const th = PI * 0.487 - y * 0.31;
        const st = sin(th);
        const k = R * 1.203;
        return [sin(ph) * st * k, cos(th) * k * 1.05, cos(ph) * st * k * 1.1];
      }),
    ),
  );
  return { lens, frame, glare };
}

export function face() {
  const skin = patch(18, 8, (u, v) => {
    const ph = lerp(-1.25, 1.25, u);
    const th = PI * lerp(0.46, 0.7, v);
    const nose = 0.2 * exp(-((ph / 0.17) ** 2)) * exp(-(((th / PI - 0.585) / 0.05) ** 2));
    const st = sin(th);
    const k = R * (1.0 + nose);
    return [sin(ph) * st * k * 0.97, cos(th) * R * 1.05, cos(ph) * st * k * 1.07];
  });
  /** 护脸面巾：下巴以下都包住 */
  const scarf = loft(
    [
      { y: -R * 1.5, w: R * 0.5, d: R * 0.5, z: -0.012 },
      { y: -R * 1.12, w: R * 0.6, d: R * 0.66, z: 0.002 },
      { y: -R * 0.88, w: R * 0.76, d: R * 0.86, z: 0.011 },
      { y: -R * 0.7, w: R * 0.85, d: R * 0.96, z: 0.009 },
      { y: -R * 0.6, w: R * 0.875, d: R * 0.93, z: 0.0 },
      { y: -R * 0.3, w: R * 0.9, d: R * 0.86, z: -0.012 },
      { y: R * 0.2, w: R * 0.9, d: R * 0.86, z: -0.012 },
    ],
    24,
    { per: 3 },
  );
  return { skin, scarf };
}

/* ---------------------------------------------------------------- 手 */

/** 握着杖的手套。+Y 朝虎口，+Z 顺着小臂往外。side = 1 是左手 */
function glove(side: number) {
  const g = 0.047;
  const fist: Section[] = [
    { y: -g - 0.004, w: 0.012, d: 0.016, z: 0.004, n: 2.4 },
    { y: -g, w: 0.026, d: 0.03, z: 0.005, n: 2.6 },
  ];
  // 四根手指：表面一节一节地鼓起来
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const k = 1 + 0.075 * abs(sin(t * PI * 4));
    fist.push({ y: lerp(-g + 0.006, g - 0.006, t), w: 0.0335 * k, d: lerp(0.036, 0.041, t) * k, z: 0.007, n: 2.9 });
  }
  fist.push({ y: g, w: 0.027, d: 0.032, z: 0.004, n: 2.6 }, { y: g + 0.004, w: 0.014, d: 0.018, z: 0.002, n: 2.4 });
  const thumb = limb(0.0165, 0.0145, 0.044, 10, 4)
    .rotateX(PI / 2 - 0.25)
    .rotateY(side * 0.42)
    .translate(-side * 0.027, g - 0.006, -0.018);
  const back = loft(
    [
      { y: -0.05, w: 0.024, d: 0.028, n: 2.3 },
      { y: -0.042, w: 0.033, d: 0.037, n: 2.4 },
      { y: -0.02, w: 0.0345, d: 0.043, n: 2.6 },
      { y: 0.004, w: 0.031, d: 0.041, n: 2.6 },
      { y: 0.014, w: 0.022, d: 0.03, n: 2.6 },
    ],
    18,
    { axis: 'z', per: 2 },
  );
  return merge([loft(fist, 18), thumb, back]);
}
export const gloves = (): Record<Side, BufferGeometry> => ({ L: glove(1), R: glove(-1) });

/** 护腕：套在袖口外面，跟着小臂走。原点在手心，-Z 朝手肘 */
export function gauntlet() {
  const cuff = loft(
    [
      { y: -0.124, w: 0.047, d: 0.047, n: 2.1 },
      { y: -0.116, w: 0.0535, d: 0.0535, n: 2.1 },
      { y: -0.082, w: 0.048, d: 0.048, n: 2.1 },
      { y: -0.054, w: 0.0385, d: 0.041, n: 2.2 },
      { y: -0.03, w: 0.034, d: 0.037, n: 2.3 },
      { y: -0.018, w: 0.022, d: 0.025, n: 2.3 },
    ],
    20,
    { axis: 'z', per: 2 },
  );
  const strap = loft(
    [
      { y: -0.08, w: 0.046, d: 0.046, n: 2.1 },
      { y: -0.078, w: 0.0512, d: 0.0512, n: 2.1 },
      { y: -0.061, w: 0.0452, d: 0.0466, n: 2.1 },
      { y: -0.059, w: 0.039, d: 0.041, n: 2.1 },
    ],
    20,
    { axis: 'z' },
  );
  return { cuff, strap };
}

/** 雪杖：+Y 从握把指向杖尖，原点在手心 */
export function pole() {
  const L = BODY.pole;
  const grip = turned(
    [
      [0, -0.066], [0.013, -0.066], [0.0175, -0.06], [0.0165, -0.048], [0.0135, -0.036], [0.0132, 0.01], [0.0145, 0.036], [0.0185, 0.056], [0.0175, 0.064], [0.0095, 0.072], [0, 0.072],
    ],
    12,
  );
  const shaft = turned([[0, 0.05], [0.0092, 0.05], [0.0072, L - 0.05], [0.0045, L - 0.04], [0.003, L], [0, L]], 10);
  const basket = turned([[0.008, L - 0.088], [0.03, L - 0.078], [0.0415, L - 0.07], [0.0425, L - 0.066], [0.03, L - 0.068], [0.008, L - 0.07]], 18);
  const bands = merge([
    turned([[0.009, 0.1], [0.0112, 0.101], [0.0112, 0.205], [0.009, 0.206]], 10),
    turned([[0.009, 0.222], [0.0112, 0.223], [0.0112, 0.238], [0.009, 0.239]], 10),
  ]);
  return { dark: merge([grip, shaft, basket]), bands };
}

/* ---------------------------------------------------------------- 脚 */

/** 靴子绕着小腿的一段带子：a 从正前方量起，正值朝左 */
const strapAround = (y: number, w: number, d: number, a0: number, a1: number, h: number) =>
  patch(18, 2, (u, v) => {
    const a = lerp(a0, a1, u);
    // 和靴面用同样的截面形状，再浮起两三毫米
    const e = v === 0.5 ? 0.0034 : 0.0022;
    const bulge = (x: number) => sign(x) * abs(x) ** (2 / 2.6);
    return [bulge(sin(a)) * (w + e), y + (0.5 - v) * h, bulge(cos(a)) * (d + e)];
  });

/** 雪靴下壳，锁在板上。原点在靴心正下方的板底，+Z 朝板头 */
const LOWER: Section[] = [
  { y: -0.142, w: 0.02, d: 0.03, z: 0.085, n: 2.4 },
  { y: -0.136, w: 0.036, d: 0.05, z: 0.088, n: 2.8 },
  { y: -0.105, w: 0.047, d: 0.074, z: 0.106, n: 3 },
  { y: -0.055, w: 0.051, d: 0.088, z: 0.122, n: 3 },
  { y: -0.005, w: 0.052, d: 0.085, z: 0.119, n: 3 },
  { y: 0.04, w: 0.054, d: 0.066, z: 0.101, n: 3 },
  { y: 0.085, w: 0.055, d: 0.047, z: 0.083, n: 3 },
  { y: 0.13, w: 0.052, d: 0.036, z: 0.073, n: 3.2 },
  { y: 0.16, w: 0.043, d: 0.029, z: 0.067, n: 3 },
  { y: 0.174, w: 0.026, d: 0.018, z: 0.062, n: 2.6 },
];
/** 靴筒，跟着小腿倾。原点在脚踝，+Y 顺着小腿往上 */
const CUFF: Section[] = [
  { y: -0.03, w: 0.05, d: 0.066, n: 2.6 },
  { y: 0.0, w: 0.058, d: 0.076, n: 2.6 },
  { y: 0.07, w: 0.061, d: 0.077, n: 2.5 },
  { y: 0.14, w: 0.064, d: 0.078, n: 2.4 },
  { y: 0.19, w: 0.066, d: 0.079, n: 2.4 },
  { y: 0.2, w: 0.06, d: 0.072, n: 2.4 },
];

export function boot(side: Side) {
  const out = side === 'L' ? 1 : -1;
  const cuff = loft(CUFF, 24, { per: 2 });
  // 前后两块橡胶底，加鞋头鞋跟的卡槽
  const sole = merge([
    loft([{ y: 0.062, w: 0.03, d: 0.012, z: 0.038 }, { y: 0.07, w: 0.036, d: 0.013, z: 0.038 }, { y: 0.168, w: 0.036, d: 0.013, z: 0.038 }, { y: 0.186, w: 0.029, d: 0.011, z: 0.039 }, { y: 0.189, w: 0.02, d: 0.007, z: 0.039 }].map((s) => ({ n: 4, ...s })), 14, { axis: 'z' }),
    loft([{ y: -0.157, w: 0.022, d: 0.008, z: 0.039 }, { y: -0.153, w: 0.03, d: 0.012, z: 0.038 }, { y: -0.075, w: 0.034, d: 0.013, z: 0.038 }, { y: -0.068, w: 0.028, d: 0.012, z: 0.038 }].map((s) => ({ n: 4, ...s })), 14, { axis: 'z' }),
  ]);
  // 两道卡扣在脚背，两道在靴筒，扣头都在外侧
  const buckle = (y: number, w: number, d: number, h: number) => {
    const band = strapAround(y, w, d, out * -1.15, out * 1.5, h);
    const clip = loft(
      [{ y: -0.024, w: 0.002, d: h * 0.42 }, { y: -0.019, w: 0.0052, d: h * 0.66 }, { y: 0.016, w: 0.0058, d: h * 0.66 }, { y: 0.022, w: 0.002, d: h * 0.42 }].map((s) => ({ n: 4, ...s })),
      10,
      { axis: 'z' },
    ).translate(out * (w + 0.003), y, d * 0.2);
    return merge([out > 0 ? band : flip(band), clip]);
  };
  const low = merge([buckle(0, 0.0545, 0.052, 0.017).rotateX(-1.0).translate(0, 0.1, 0.05), buckle(0, 0.0562, 0.042, 0.017).rotateX(-1.12).translate(0, 0.078, 0.1)]);
  const high = merge([buckle(0.05, 0.0612, 0.0772, 0.019), buckle(0.108, 0.0632, 0.0778, 0.019)]);
  // 靴头换一种颜色
  const cut = LOWER.findIndex((s) => s.y >= 0.13);
  const toe = loft(LOWER.slice(cut), 22, { axis: 'z', per: 3 });
  return { white: loft(LOWER.slice(0, cut + 1), 22, { axis: 'z', per: 3 }), cuff, sole, low, high, toe };
}
/** 反转绕向 */
function flip(g: BufferGeometry): BufferGeometry {
  const ix = g.getIndex()!.array;
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  g.computeVertexNormals();
  return g;
}

/** 固定器：前后两块，夹住靴头和靴跟 */
export function binding() {
  const y = SKI.thickness;
  const block = (list: Section[]) => loft(list.map((s) => ({ n: 4, ...s })), 14, { axis: 'z' });
  const plate = block([{ y: -0.25, w: 0.03, d: 0.004, z: y + 0.004 }, { y: -0.24, w: 0.036, d: 0.006, z: y + 0.005 }, { y: 0.24, w: 0.036, d: 0.006, z: y + 0.005 }, { y: 0.25, w: 0.03, d: 0.004, z: y + 0.004 }]);
  const toe = block([{ y: 0.176, w: 0.03, d: 0.014, z: y + 0.03 }, { y: 0.182, w: 0.04, d: 0.02, z: y + 0.03 }, { y: 0.205, w: 0.036, d: 0.021, z: y + 0.029 }, { y: 0.24, w: 0.024, d: 0.013, z: y + 0.022 }, { y: 0.252, w: 0.018, d: 0.008, z: y + 0.017 }]);
  const heel = block([{ y: -0.252, w: 0.02, d: 0.01, z: y + 0.02 }, { y: -0.24, w: 0.03, d: 0.019, z: y + 0.028 }, { y: -0.2, w: 0.035, d: 0.031, z: y + 0.038 }, { y: -0.168, w: 0.034, d: 0.027, z: y + 0.035 }, { y: -0.146, w: 0.026, d: 0.012, z: y + 0.032 }]);
  const lever = block([{ y: -0.262, w: 0.013, d: 0.004, z: y + 0.07 }, { y: -0.235, w: 0.016, d: 0.006, z: y + 0.066 }, { y: -0.19, w: 0.014, d: 0.006, z: y + 0.066 }]);
  return { dark: merge([plate, toe, heel]), bright: lever };
}

/** 骨盆：裤子最上面那一段，平时藏在上衣下摆里 */
export const seat = () =>
  loft(
    [
      { y: -0.125, w: 0.07, d: 0.055 },
      { y: -0.1, w: 0.125, d: 0.092 },
      { y: -0.05, w: 0.163, d: 0.118 },
      { y: 0.0, w: 0.168, d: 0.121 },
      { y: 0.06, w: 0.156, d: 0.112 },
      { y: 0.12, w: 0.132, d: 0.096 },
    ],
    26,
    { per: 2 },
  );
