import type { Stage } from './types';

/** 六级路线。每一级的 demo 同时用于首页小人。 */
export const STAGES: Stage[] = [
  {
    id: 'wedge',
    no: 1,
    name: '犁式',
    short: '犁式',
    tier: '初级',
    official: '国标 1–4 级',
    fit: '第一次上雪，或者还不能想停就停。',
    goal: '想停就停，靠换脚承重转弯。',
    run: 'green',
    terrain: '魔毯区、最缓的绿道',
    demo: {
      T: 9, v: 2.7, A: 42, slope: 8, skid: 4, knee: 2, ang: 0.4, tilt: 7, sep: 0.45, out: 0.78,
      flexA: 0.38, flexT: 0.26, wedge: 18, wedgeEdge: 11, tipLead: 0, plant: false, poles: true, stance: 0.3,
    },
  },
  {
    id: 'stem',
    no: 2,
    name: '半犁式',
    short: '半犁式',
    tier: '初级到中级',
    official: '国标 5 级',
    fit: '犁式能转能停，弯末想把两板并起来。',
    goal: '犁式入弯，平行出弯。',
    run: 'green',
    terrain: '绿道、较缓的蓝道',
    demo: {
      T: 8.2, v: 3.6, A: 50, slope: 10, skid: 9, skidLag: 0.05, knee: 3, ang: 0.65, tilt: 4, sep: 0.5, out: 0.82,
      flexA: 0.44, flexT: 0.22, wedge: stemWedge, wedgeEdge: 10, tipLead: 0.05, plant: false, poles: true, stance: 0.3,
    },
  },
  {
    id: 'parallel',
    no: 3,
    name: '平行式',
    short: '平行式',
    tier: '中级',
    official: '国标 6 级',
    fit: '能连续滑半犁式，想全程双板平行。',
    goal: '两板同时换刃，上身稳，腿在下面转。',
    run: 'blue',
    terrain: '较陡的绿道、蓝道',
    demo: {
      T: 7.4, v: 4.4, A: 58, slope: 12, skid: 14, knee: 4, ang: 0.78, tilt: 3, sep: 0.55, out: 0.85,
      flexA: 0.46, flexT: 0.2, wedge: 0, tipLead: 0.09, plant: true, poles: true, stance: 0.3,
    },
  },
  {
    id: 'transition',
    no: 4,
    name: '换弯与小弯',
    short: '换弯',
    tier: '中高级',
    official: '国标 7–8 级',
    fit: '蓝道平行式能连着滑，但换弯急、小弯转不快。',
    goal: '换弯不慌，一条车道宽里连续小弯。',
    run: 'blue',
    terrain: '蓝道，熟练后上缓一点的黑道',
    demo: {
      T: 3.8, v: 3.7, A: 46, slope: 14, skid: 20, knee: 6, ang: 0.88, tilt: 5, sep: 0.88, out: 0.85,
      flexA: 0.55, flexT: 0.3, wedge: 0, tipLead: 0.08, plant: true, poles: true, stance: 0.28,
    },
  },
  {
    id: 'carve',
    no: 5,
    name: '卡宾入门',
    short: '卡宾',
    tier: '高级',
    official: '通往国标 9 级',
    fit: '平行式和小弯都稳，回头看弯里全是刷痕。',
    goal: '板子自己转，雪上只留两条细线。',
    run: 'blue',
    terrain: '宽、压过雪、坡度均匀的绿道和蓝道',
    demo: {
      T: 7, v: 7, A: 56, slope: 12, skid: 0, knee: 6, sharp: 0.9, ang: 0.72, tilt: 3, sep: 0.42, out: 0.84,
      flexA: 0.3, flexT: 0.42, flexLag: 0.02, wedge: 0, tipLead: 0.13, lead: 0.015, plant: true, poles: true, stance: 0.33,
    },
  },
  {
    id: 'dynamic',
    no: 6,
    name: '动态刻滑',
    short: '动态',
    tier: '高级以上',
    official: '国标 9 级',
    fit: '能刻出干净的双轨，想要更快、更大的角度。',
    goal: '换弯时人低、弯中腿长，速度和角度一起上去。',
    run: 'black',
    terrain: '人少的蓝道、较缓的黑道',
    demo: {
      T: 6.6, v: 8.8, A: 62, slope: 15, skid: 0, knee: 7, sharp: 0.8, ang: 0.72, tilt: 4, sep: 0.45, out: 0.86,
      flexA: 0.22, flexT: 0.64, flexLag: 0, wedge: 0, tipLead: 0.17, lead: 0.02, plant: true, poles: true, stance: 0.35,
    },
  },
];

/** 半犁式：入弯推开，过了滚落线收拢。q 是半个弯的进度，0 = 换弯 */
export function stemWedge(q: number): number {
  const open = 15;
  if (q > 0.86) return open * ease((q - 0.86) / 0.14) * 0.75;
  if (q < 0.08) return open * (0.75 + 0.25 * ease(q / 0.08));
  if (q < 0.34) return open;
  if (q < 0.62) return open * (1 - ease((q - 0.34) / 0.28));
  return 0;
}
function ease(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

export const stageById = (id: string) => STAGES.find((s) => s.id === id);
