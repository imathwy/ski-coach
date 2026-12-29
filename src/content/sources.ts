import type { SourceId } from './types';

export interface Source {
  id: SourceId;
  /** 练习页里用的短名 */
  short: string;
  title: string;
  org: string;
  /** 这份资料在本站用来做什么 */
  used: string;
  urls: { label: string; href: string }[];
}

export const SOURCES: Source[] = [
  {
    id: 'cn2019',
    short: '国标 2019',
    title: '双板滑雪大众技术等级标准',
    org: '国家体育总局冬季运动管理中心，2019 年 6 月',
    used: '六级路线怎么分，各级对应国标几级。',
    urls: [{ label: '标准全文', href: 'https://www.sport.gov.cn/dyzx/n5169/c946674/part/592588.pdf' }],
  },
  {
    id: 'psia',
    short: '美国职业滑雪教练协会 PSIA',
    title: 'National Alpine Activities List / Alpine Ski Performance Guide',
    org: 'PSIA-AASI',
    used: '练习的标准做法和考核时看什么。',
    urls: [
      { label: '练习清单', href: 'https://thesnowpros.org/wp-content/uploads/2026/10/PSIA-AASI_National_Alpine_Activities_List_v1.2a.pdf' },
      { label: '表现指南', href: 'https://thesnowpros.org/wp-content/uploads/2025/01/alpine-ski-performance_guide-jan24.pdf' },
    ],
  },
  {
    id: 'psianw',
    short: 'PSIA 西北分会',
    title: 'Exercises / Skiing Fundamentals',
    org: 'PSIA Northwest',
    used: '双手抱杖、连环横滑、抬内脚等练习的细节。',
    urls: [
      { label: '练习手册', href: 'https://www.psia-nw.org/wp-content/uploads/Exercises-2016.pdf' },
      { label: '滑雪基本功', href: 'https://www.psia-nw.org/wp-content/uploads/2018/11/Skiing-Fundamentals.pdf' },
    ],
  },
  {
    id: 'canada',
    short: '加拿大高山滑雪协会',
    title: 'Drills & Exercises Handbook',
    org: 'Alpine Canada',
    used: '横杖、双杖框、飞机弯、外侧手摸靴等练习。',
    urls: [{ label: '练习手册', href: 'https://ltad.alpinecanada.org/uploads/documents/Drills_Exercises_Handbook_en.pdf' }],
  },
  {
    id: 'youth',
    short: 'CYSL 青少年技术考核',
    title: 'CYSL Skills Tasks 2024–25',
    org: '青少年高山滑雪队的技术考核说明',
    used: '刀片横滑、外脚单板弯的要求。',
    urls: [{ label: '考核说明', href: 'https://adminskiracing.com/sites/default/files/race_info_docs/2025-02/24-25CYSLSkillsTasks.pdf' }],
  },
  {
    id: 'common',
    short: '教练常用练习',
    title: '教练常用练习',
    org: '上面几份公开资料里没有单独条目',
    used: '拖杖弯和屈腿换弯按常见教法整理，没有直接出处。',
    urls: [],
  },
];

export const sourceById = (id: SourceId) => SOURCES.find((s) => s.id === id)!;

export interface Credit {
  name: string;
  license: string;
  href: string;
  how: string;
}

/** 参考和使用的开源项目 */
export const CREDITS: Credit[] = [
  { name: 'three.js', license: 'MIT', href: 'https://github.com/mrdoob/three.js', how: '3D 画面' },
  { name: 'Preact', license: 'MIT', href: 'https://github.com/preactjs/preact', how: '界面' },
  { name: '得意黑', license: 'OFL-1.1', href: 'https://github.com/atelier-anchor/smiley-sans', how: '标题字体，按许可证裁剪并改名为 Yitang Display' },
  { name: 'workout-cool', license: 'MIT', href: 'https://github.com/Snouzy/workout-cool', how: '参考了“动作、训练、进度”的组织方式' },
  { name: 'free-exercise-db', license: 'Unlicense', href: 'https://github.com/yuhonas/free-exercise-db', how: '参考了动作数据的结构' },
  { name: 'mannequin.js', license: 'GPL-3.0', href: 'https://github.com/boytchev/mannequin.js', how: '只参考了“用关节摆姿势”的思路，没有使用代码' },
  { name: 'digitizdat/ski', license: 'GPL-3.0', href: 'https://github.com/digitizdat/ski', how: '只参考了雪面和雪板的表现思路，没有使用代码' },
];
