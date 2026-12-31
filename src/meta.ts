import { AIMS, ALL, STAGES, drillById, drillsOf, extrasOf, rungsOf, stageById, stageOf } from './content';
import { FAULTS, faultById } from './content/faults';
import { t } from './lang';
import type { Route } from './router';

/** 反馈问题的地方 */
export const ISSUES = 'https://github.com/imathwy/ski-coach/issues';
export const SITE = t('逐弯', 'Turn by Turn');
export const SLOGAN = t('往下滑，往上练。', 'Drill down. Level up.');

export interface Meta {
  title: string;
  description: string;
}

/** 转发出去的卡片、搜索结果里只有标题：没提到滑雪的，后面补上 */
const page = (name: string) => t(`${name}｜${SITE}${/双板|滑雪/.test(name) ? '' : '双板滑雪'}`, `${name} | ${SITE}${/\bski/i.test(name) ? '' : ' ski drills'}`);

/** 每一页的标题和摘要：预渲染和前端跳转共用 */
export function metaOf(r: Route): Meta {
  switch (r.name) {
    case 'home':
      return {
        title: t(`${SITE}：双板滑雪分级练习`, `${SITE}: ski drills, level by level`),
        description: t(
          `${SLOGAN}双板滑雪的线上教练：${STAGES.length} 级路线，${ALL.length} 个雪上练习，每个都有能转、能慢放的 3D 小人。上雪以后，一趟只练一件事。`,
          `${SLOGAN} An online ski coach: ${STAGES.length} levels, ${ALL.length} on-snow drills, each with a 3D skier you can turn and slow down. On the hill, one thing per run.`,
        ),
      };
    case 'stage': {
      const s = stageById(r.id)!;
      const [main, steps, more] = [drillsOf(s.id).length, rungsOf(s.id).length, extrasOf(s.id).length];
      return {
        title: page(t(`${s.name}一步一步怎么练`, `${s.name}, step by step`)),
        description: t(
          `${s.goal}${main} 个练习，分成 ${steps} 步，另有 ${more} 个动作挑着练。每一步怎样算做到、做不到是什么问题、退回哪一步，都写清楚了。`,
          `${s.goal} ${main} drills in ${steps} steps, plus ${more} more to pick from. Every step says when you’ve got it, what’s wrong if you haven’t, and which step to go back to.`,
        ),
      };
    }
    case 'moves':
      return {
        title: page(t(`${ALL.length} 个双板练习动作`, `${ALL.length} ski drills`)),
        description: t(
          `按级别从易到难排，也能按想练的东西挑：${AIMS.map((a) => a.name).join('、')}。每个动作都有 3D 示范、常见错误和改法。`,
          `Sorted from easy to hard, or pick what you want to work on: ${AIMS.map((a) => a.name.toLowerCase()).join(', ')}. Every drill has a 3D demo, common mistakes and fixes.`,
        ),
      };
    case 'drill': {
      const d = drillById(r.id)!;
      return {
        title: page(t(`${d.title}怎么练`, `How to: ${d.title}`)),
        description: t(`${stageOf(d).name}阶段的练习。${d.goal}${d.why}`, `A drill from level ${stageOf(d).no}, ${stageOf(d).name}. ${d.goal} ${d.why}`),
      };
    }
    case 'go': {
      const d = drillById(r.id)!;
      return {
        title: page(t(`上雪：${d.title}`, `On snow: ${d.title}`)),
        description: t(`${d.title}，分 ${d.runs.length} 步练。每步只想一件事，停下来再自查。`, `${d.title} in ${d.runs.length} steps. One thought per step, and a check when you stop.`),
      };
    }
    case 'faults': {
      const some = FAULTS.slice(0, 3).map((f) => f.symptom);
      return { title: page(t('查毛病', 'Fix a problem')), description: t(`从症状倒着找练习：${some.join('、')}……`, 'Start from what feels wrong, such as burning thighs or tails that wash out, and find the drills that fix it.') };
    }
    case 'fault': {
      const f = faultById(r.id)!;
      return { title: page(t(`${f.symptom}，怎么改`, `${f.symptom}: how to fix it`)), description: t(`${f.cause}${f.fix}`, `${f.cause} ${f.fix}`) };
    }
    case 'about':
      return { title: page(t('说明', 'About')), description: t('雪道安全、常用名词、教学资料出处和开源项目。', 'Trail safety, ski terms, sources and open-source credits.') };
    case 'missing':
      return { title: page(t('没有这一页', 'Page not found')), description: t('这个地址下没有内容。', 'There is nothing at this address.') };
  }
}

/** 需要预渲染的全部地址（相对站点根路径） */
export const ALL_PATHS: string[] = [
  '',
  ...STAGES.map((s) => `s/${s.id}/`),
  'moves/',
  ...ALL.map((d) => `d/${d.id}/`),
  ...ALL.map((d) => `go/${d.id}/`),
  'fix/',
  ...FAULTS.map((f) => `fix/${f.id}/`),
  'about/',
];
