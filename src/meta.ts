import { AIMS, ALL, STAGES, drillById, drillsOf, extrasOf, rungsOf, stageById, stageOf } from './content';
import { FAULTS, faultById } from './content/faults';
import type { Route } from './router';

export const SITE = '一趟';

export interface Meta {
  title: string;
  description: string;
}

/** 每一页的标题和摘要：预渲染和前端跳转共用 */
export function metaOf(r: Route): Meta {
  switch (r.name) {
    case 'home':
      return {
        title: `${SITE}：双板滑雪分级练习`,
        description: `双板滑雪的线上教练。${STAGES.length} 级路线，${ALL.length} 个雪上练习，每个都有能转、能慢放的 3D 小人。上雪以后，一趟只练一件事。`,
      };
    case 'stage': {
      const s = stageById(r.id)!;
      return {
        title: `${s.name}一步一步怎么练｜${SITE}`,
        description: `${s.goal}${drillsOf(s.id).length} 个练习，分成 ${rungsOf(s.id).length} 步，另有 ${extrasOf(s.id).length} 个动作挑着练。每一步怎样算做到、做不到是什么问题、退回哪一步，都写清楚了。`,
      };
    }
    case 'moves':
      return {
        title: `${ALL.length} 个双板练习动作｜${SITE}`,
        description: `按级别从易到难排，也能按想练的东西挑：${AIMS.map((a) => a.name).join('、')}。每个动作都有 3D 示范、常见错误和改法。`,
      };
    case 'drill': {
      const d = drillById(r.id)!;
      return { title: `${d.title}怎么练｜${SITE}`, description: `${stageOf(d).name}阶段的练习。${d.goal}${d.why}` };
    }
    case 'go': {
      const d = drillById(r.id)!;
      return { title: `上雪：${d.title}｜${SITE}`, description: `${d.title}，分 ${d.runs.length} 步练。每步只想一件事，停下来再自查。` };
    }
    case 'faults':
      return { title: `查毛病｜${SITE}`, description: `从症状倒着找练习：${FAULTS.slice(0, 3).map((f) => f.symptom).join('、')}……` };
    case 'fault': {
      const f = faultById(r.id)!;
      return { title: `${f.symptom}，怎么改｜${SITE}`, description: `${f.cause}${f.fix}` };
    }
    case 'about':
      return { title: `说明｜${SITE}`, description: '雪道安全、常用名词、教学资料出处和开源项目。' };
    case 'missing':
      return { title: `没有这一页｜${SITE}`, description: '这个地址下没有内容。' };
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
