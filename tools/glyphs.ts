/** 预览全部雪痕图形：node tools/run-ts.mjs tools/glyphs.ts > .work/glyphs.html；后面加练习 id 就只看这几个 */
import { ALL, Drill, STAGES, drillMotion, extrasOf, drillsOf } from '../src/content';
import { turns } from '../src/engine/motion';
import { traceGlyph, traceTimeline } from '../src/ui/trace';

const svg = (t: { paths: string[]; w: number; h: number }, c = '#0F3B32') =>
  `<svg width="${t.w}" height="${t.h}" viewBox="0 0 ${t.w} ${t.h}" style="overflow:visible">${t.paths.map((d) => `<path d="${d}" fill="${c}" fill-opacity=".62"/>`).join('')}</svg>`;
const ids = process.argv.slice(3);
const glyph = (d: Drill) => `<div style="width:112px;font:12px sans-serif"><div style="background:#fff;width:96px;height:96px">${svg(traceGlyph(drillMotion(d), { w: 96, h: 96 }))}</div>${d.title}</div>`;
const time = (d: Drill) => `<div style="font:12px sans-serif;padding-bottom:6px">${d.title}<br>${svg(traceTimeline(drillMotion(d), { w: 320, h: 56 }))}</div>`;
const row = (ds: Drill[]) => `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px">${ds.map(glyph).join('')}</div>`;
const list = ids.length ? ALL.filter((d) => ids.includes(d.id)) : ALL;
const line = `<div style="display:flex">${STAGES.map((s) => svg(traceGlyph(turns(s.demo), { w: 200, h: 130, dir: 'right', detail: 17, hair: 1.4 }))).join('')}</div>`;
const small = `<div style="display:flex">${STAGES.map((s) => svg(traceGlyph(turns(s.demo), { w: 59, h: 52, dir: 'right', detail: 9, hair: 0.8 }))).join('')}</div>`;
const bytes = list.reduce((n, d) => n + traceGlyph(drillMotion(d), { w: 96, h: 96 }).paths.join('').length, 0);
const icons = ids.length ? row(list) : STAGES.map((s) => row(drillsOf(s.id)) + row(extrasOf(s.id))).join('');
process.stdout.write(`<meta charset="utf-8"><body style="background:#F4F8FB;margin:16px;width:1360px"><p>${list.length} 个，${bytes} bytes</p><div id="line">${line}${small}</div><div id="icons">${icons}</div><div id="time" style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:24px">${list.map(time).join('')}</div>`);
