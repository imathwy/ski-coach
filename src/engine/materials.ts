import {
  BackSide, CanvasTexture, Color, DataTexture, LinearFilter, Material, MeshBasicMaterial, MeshToonMaterial, RedFormat, SRGBColorSpace, Texture,
} from 'three';
import { C } from './palette';

/** 两档明暗，中间一小段过渡：像动画赛璐璐，又不会有锯齿。dark 是暗部的亮度 */
export function toonRamp(dark: number): DataTexture {
  const n = 64;
  const px = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const s = (a: number, b: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    px[i] = Math.round(255 * (dark + (1 - dark) * (0.66 * s(0.46, 0.57) + 0.34 * s(0.78, 0.94))));
  }
  const t = new DataTexture(px, n, 1, RedFormat);
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

const glsl = (hex: number) => {
  const c = new Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

export interface Toon extends MeshToonMaterial {
  /** 0..1：混进多少强调色。讲到哪个部位，那里就亮起来 */
  hot: { value: number };
}

/** 赛璐璐材质，加一圈天光轮廓和“强调”开关 */
export function toon(ramp: Texture, color: number, o: { map?: Texture; vertexColors?: boolean; rim?: number } = {}): Toon {
  const m = new MeshToonMaterial({ color, gradientMap: ramp, map: o.map ?? null, vertexColors: o.vertexColors ?? false }) as Toon;
  m.hot = { value: 0 };
  const rim = { value: o.rim ?? 1 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uHot = m.hot;
    s.uniforms.uRim = rim;
    s.fragmentShader = `uniform float uHot;\nuniform float uRim;\n${s.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(C.hot)}, uHot);`)
      .replace(
        '#include <opaque_fragment>',
        // 黄色直接压暗会发绿；背光处往琥珀色偏一点
        `float lum = dot(outgoingLight, vec3(0.333)) / max(0.01, dot(diffuseColor.rgb, vec3(0.333)));
  float warm = (1.0 - smoothstep(0.5, 1.05, lum)) * smoothstep(0.25, 0.8, diffuseColor.r - diffuseColor.b);
  outgoingLight *= mix(vec3(1.0), vec3(1.42, 1.04, 0.6), warm);
  float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  outgoingLight += (0.35 + diffuseColor.rgb) * ${glsl(0x9fd0e8)} * uRim * 0.34 * smoothstep(0.55, 0.95, edge);
  #include <opaque_fragment>`,
      );
  };
  return m;
}

/**
 * 描边：沿法线外扩的背面。
 * push 把描边往镜头远处推一点，衣服和身体相交的地方就不会露出一圈毛边，
 * 只有真正隔开的部位（比如挡在胸前的手臂）才会描出线来。
 */
export function contour(width: number, push: number): Material {
  const m = new MeshBasicMaterial({ color: C.pine, side: BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${width.toFixed(4)};`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  vec4 far = projectionMatrix * (mvPosition - vec4(0.0, 0.0, ${push.toFixed(4)}, 0.0));
  gl_Position.z = far.z / far.w * gl_Position.w;`,
      );
  };
  m.customProgramCacheKey = () => `contour-${width}-${push}`;
  return m;
}

/* ---------------------------------------------------------------- 贴图 */

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

/** 滑雪服：黄身、深绿肩部，胸前一个尖朝下的 V 和一条拉链，一眼看得出胸口朝哪 */
export function jacketTexture(): CanvasTexture {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const [pine, soft, yellow] = [css(C.pine), css(C.pineSoft), css(C.yellow)];
  g.fillStyle = yellow;
  g.fillRect(0, 0, W, H);
  /** u：0 左侧、0.25 正前、0.5 右侧、0.75 正后；v：0 下摆、1 领口 */
  const X = (u: number) => u * W;
  const Y = (v: number) => (1 - v) * H;
  const path = (pts: [number, number][], close = true) => {
    g.beginPath();
    pts.forEach(([u, v], i) => (i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))));
    if (close) g.closePath();
  };
  // 肩部拼色：前面收成 V，后面平直
  const yoke: [number, number][] = [
    [0, 0.76], [0.1, 0.76], [0.25, 0.56], [0.4, 0.76], [0.62, 0.76], [0.66, 0.72], [0.84, 0.72], [0.88, 0.76], [1, 0.76], [1, 1.01], [0, 1.01],
  ];
  g.fillStyle = soft;
  path(yoke);
  g.fill();
  // V 下面再压一道白线，远看也清楚
  g.strokeStyle = '#ffffff';
  g.lineWidth = 12;
  g.lineJoin = 'miter';
  path([[0.06, 0.738], [0.1, 0.728], [0.25, 0.505], [0.4, 0.728], [0.44, 0.738]], false);
  g.stroke();
  // 拉链
  g.fillStyle = pine;
  g.fillRect(X(0.25) - 2.5, Y(1), 5, Y(0) - Y(1));
  g.fillRect(X(0.25) - 6, Y(0.86), 12, 26);
  // 口袋
  g.strokeStyle = pine;
  g.lineWidth = 5;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    path([[0.25 + s * 0.095, 0.36], [0.25 + s * 0.125, 0.19]], false);
    g.stroke();
  }
  // 下摆
  g.fillStyle = soft;
  g.fillRect(0, Y(0.078), W, H);
  // 背后：两道刻滑的弧线
  g.strokeStyle = pine;
  g.lineWidth = 12;
  for (const dx of [-0.018, 0.018]) {
    g.beginPath();
    g.moveTo(X(0.75 + dx), Y(0.66));
    g.bezierCurveTo(X(0.795 + dx), Y(0.58), X(0.795 + dx), Y(0.49), X(0.75 + dx), Y(0.42));
    g.bezierCurveTo(X(0.705 + dx), Y(0.35), X(0.705 + dx), Y(0.26), X(0.75 + dx), Y(0.18));
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
