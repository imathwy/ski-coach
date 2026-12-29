/** 打印练习的全部文字，方便通读校对：node tools/run-ts.mjs tools/proof.ts stem parallel */
import { DRILLS } from '../src/content';
const want = process.argv.slice(3);
for (const d of DRILLS.filter((x) => !want.length || want.includes(x.stage))) {
  console.log(`\n### ${d.title}（${d.stage}/${d.id}）目标：${d.goal}\n为什么：${d.why}\n地形：${d.terrain.run} ${d.terrain.note}${d.caution ? `\n当心：${d.caution}` : ''}`);
  console.log(`步骤：${d.steps.join(' / ')}`);
  console.log(`字幕：${d.beats.map((b) => b[1]).join(' / ')}`);
  for (const c of d.cues) console.log(`要领 ${c.say}：${c.feel}`);
  for (const m of d.mistakes) console.log(`错误 ${m.name}：${m.looks} → ${m.fix}`);
  for (const r of d.runs) console.log(`组 ${r.focus}：${r.how}｜${r.dose}｜${r.check}`);
  console.log(`过关：${d.pass.join(' / ')}\n雪痕：${d.trace}｜出处 ${d.sources.join(',')}`);
}
