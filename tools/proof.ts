/** 打印一级或几级的全部文字，方便通读校对：npm run -s proof -- stork parallel，最后加 en 是英文版。每一级先主线，再“更多动作” */
import { STAGES, aimName, doneWhen, drillById, drillsOf, extrasOf, videosOf } from '../src/content';
import type { Demo, Drill, MotionDef, PracticeRun } from '../src/content';

const want = process.argv.slice(3);
const see = (id: string) => `https://www.youtube.com/watch?v=${id}`;
/** 完整动作按什么方式演 */
const shape = (m: MotionDef) => (m.kind === 'turns' ? '连着滑的弯' : m.kind === 'line' ? `一路在变的弯，一共 ${m.seq.length} 个` : m.spec.loop === 'once' ? '做一遍就停的动作' : '来回做的动作');
const own = (d: Demo) => [d.view, d.move && shape(d.move), ...(d.beats ?? []).map((b) => b[1])].filter(Boolean).join(' / ') || '自己的动作，沿用练习的字幕';
const step = (d: Drill, r: PracticeRun, i: number) => {
  const wrong = r.stuck.see === undefined ? '' : `（看错的样子：${d.mistakes[r.stuck.see].name}）`;
  const demo = r.demo ? `\n     小人：${own(r.demo)}` : '';
  return `  ${i + 1}. ${r.focus}：${r.how}\n     ${r.dose}｜${r.check}→${doneWhen(r.check)}\n     没做到：${r.stuck.why}→ ${r.stuck.fix}${wrong}${demo}`;
};
function print(d: Drill) {
  console.log(`\n## ${d.title}（${d.id}${d.alias ? `，也叫${d.alias}` : ''}）${d.goal}\n练什么：${aimName(d)}｜小人：${shape(d.motion)}\n做什么：${d.act}\n为什么：${d.why}`);
  console.log(`地形：${d.terrain.run} ${d.terrain.note}${d.caution ? `｜当心：${d.caution}` : ''}｜更简单的：${d.back ? drillById(d.back)!.title : '没有'}`);
  console.log(`怎么做：${d.steps.join(' / ')}\n字幕：${d.beats.map((b) => b[1]).join(' / ')}`);
  for (const c of d.cues) console.log(`要领 ${c.say}：${c.feel}`);
  for (const m of d.mistakes) console.log(`错误 ${m.name}：${m.looks} 因为：${m.why} 改：${m.fix}`);
  console.log(`分步：\n${d.runs.map((r, i) => step(d, r, i)).join('\n')}`);
  console.log(`过关：${d.pass.join(' / ')}\n雪痕：${d.trace}｜出处 ${d.sources.join(',')}`);
  for (const v of videosOf(d)) console.log(`真人示范：${v.by}（${v.lang ?? '英文'}）${see(v.id)}`);
}

for (const s of STAGES.filter((x) => !want.length || want.includes(x.id))) {
  console.log(`\n\n# ${s.no} ${s.name}（${s.id}）${s.goal}\n适合：${s.fit}\n地形：${s.terrain}\n过关：${s.exam.how}\n${s.exam.items.map((x) => `  - ${x}`).join('\n')}`);
  console.log(`做不到：\n${s.stuck.map((k) => `  - ${k.see}：${k.why}→ 退回“${drillById(k.go)!.title}”第 ${k.run + 1} 步：${drillById(k.go)!.runs[k.run].focus}`).join('\n')}`);
  drillsOf(s.id).forEach(print);
  const more = extrasOf(s.id);
  if (more.length) console.log(`\n\n# ${s.no} ${s.name}：更多动作 ${more.length} 个，过关不看它们`);
  more.forEach(print);
}
