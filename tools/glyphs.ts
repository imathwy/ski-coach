/** 预览全部雪痕图标：node tools/run-ts.mjs tools/glyphs.ts > .work/glyphs.html */
import { DRILLS, STAGES, drillMotion } from '../src/content';
import { turns } from '../src/engine/motion';
import { traceGlyph, traceTimeline } from '../src/ui/trace';

const svg = (t: { paths: string[]; w: number; h: number }, c = '#0F3B32') =>
  `<svg width="${t.w}" height="${t.h}" viewBox="0 0 ${t.w} ${t.h}" style="overflow:visible">${t.paths.map((d) => `<path d="${d}" fill="${c}" fill-opacity=".62"/>`).join('')}</svg>`;
const g = DRILLS.map((d) => `<div style="width:120px;font:12px sans-serif">${svg(traceGlyph(drillMotion(d), { w: 96, h: 96 }))}<div>${d.title}</div></div>`).join('');
const tl = DRILLS.map((d) => `<div style="font:12px sans-serif">${d.title}<br>${svg(traceTimeline(drillMotion(d), { w: 300, h: 56 }))}</div>`).join('');
const line = `<div style="display:flex">${STAGES.map((s) => svg(traceGlyph(turns(s.demo), { w: 200, h: 130, dir: 'right', detail: 17, hair: 1.4 }))).join('')}</div>`;
const small = `<div style="display:flex">${STAGES.map((s) => svg(traceGlyph(turns(s.demo), { w: 59, h: 52, dir: 'right', detail: 9, hair: 0.8 }))).join('')}</div>`;
const bytes = DRILLS.reduce((n, d) => n + traceGlyph(drillMotion(d), { w: 96, h: 96 }).paths.join('').length, 0);
process.stdout.write(`<body style="background:#F4F8FB;margin:16px;width:1200px"><p>${bytes} bytes</p>${line}${small}<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:24px">${g}</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:24px">${tl}</div>`);
