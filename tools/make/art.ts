/** 图标和分享图。雪痕同样由动作引擎算出来 */
import '../../src/styles/tokens.css';
import { STAGES, stageById } from '../../src/content';
import { TURN, turns } from '../../src/engine/motion';
import { Stage } from '../../src/engine/stage';
import { traceGlyph } from '../../src/ui/trace';

const PINE = '#0F3B32';
const YELLOW = '#FFD21F';
const CARVE = stageById('carve')!;
/** 分享图下面那条雪痕：每一级占多宽 */
const W = 1200 / STAGES.length;

/** 图标：黄底上两条刻滑的细线 */
export function icon(size: number, inset: number, radius: number): string {
  const { paths } = traceGlyph(turns({ ...CARVE.demo, A: 62 }), { w: 120, h: 120, detail: 34, hair: 5.4, samples: 72 });
  // 按图形边界放大、居中
  const xy = paths.flatMap((d) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]));
  const [x0, x1] = [Math.min(...xy.map((p) => p[0])), Math.max(...xy.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...xy.map((p) => p[1])), Math.max(...xy.map((p) => p[1]))];
  const k = (size * (1 - inset * 2)) / Math.max(x1 - x0, y1 - y0);
  const at = `translate(${(size / 2 - ((x0 + x1) / 2) * k).toFixed(2)} ${(size / 2 - ((y0 + y1) / 2) * k).toFixed(2)}) scale(${k.toFixed(4)})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${radius * size}" fill="${YELLOW}"/><g transform="${at}" fill="${PINE}">${paths.map((d) => `<path d="${d}"/>`).join('')}</g></svg>`;
}

async function og() {
  await document.fonts.load("80px 'Yitang Display'", '一趟只练一件事');
  document.body.innerHTML = `
    <div style="position:relative;width:1200px;height:630px;overflow:hidden;background:#F4F8FB;color:${PINE};font-family:'Yitang Display'">
      <canvas style="position:absolute;left:0;top:0;width:1200px;height:520px;-webkit-mask-image:linear-gradient(90deg,transparent 32%,#000 60%)"></canvas>
      <div style="position:absolute;left:64px;top:56px;font-size:150px;line-height:1">一趟</div>
      <div style="position:absolute;left:68px;top:228px;font-size:58px;line-height:1.25">双板滑雪分级练习<br>一趟只练一件事</div>
      <svg style="position:absolute;left:40px;top:478px;overflow:visible" width="1120" height="124" viewBox="0 0 1200 132">${STAGES.map(
        (s, i) =>
          `<g transform="translate(${i * W} 0)" fill="${PINE}">${traceGlyph(turns(s.demo), { w: W, h: 132, dir: 'right', detail: 18, hair: 1.8 })
            .paths.map((d) => `<path d="${d}"/>`)
            .join('')}</g>`,
      ).join('')}</svg>
    </div>`;
  const s = new Stage(document.querySelector('canvas')!, { orbit: false });
  s.setShift(0.2, 0.02);
  s.setLive({ ...TURN, ...CARVE.demo }, { run: CARVE.run, slope: CARVE.demo.slope ?? 12 });
  // 停在左弯的弯中：外侧板朝着镜头，看得见板面
  while (s.phase < 0.24 || s.phase > 0.3) s.advance(1 / 60);
}
Object.assign(window, { icon, og });
