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
    used: '各级怎么分，对应国标几级。6、7 级要考的正滑倒滑互相转换，在“平板 360”的第 2 步。7 级的大弯滑行和 9 级的蘑菇道，这里还没有。',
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
    used: '双手抱杖弯、连环急停、抬内脚、跳换弯、宽站弯等练习的细节。',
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
    used: '双手抱杖弯、取景框小弯、飞机弯、手摸外靴、空手滑、宽站窄站等练习。',
    urls: [{ label: '练习手册', href: 'https://ltad.alpinecanada.org/uploads/documents/Drills_Exercises_Handbook_en.pdf' }],
  },
  {
    id: 'usst',
    short: '美国滑雪协会',
    title: 'SkillsQuest Drills / Angulation',
    org: 'U.S. Ski & Snowboard，美国滑雪队由它管理',
    used: '年轻队员的基本功测试怎么做、做到什么程度。跳过雪杖、横滑急刹、提前换脚、换道弯、沙漏弯、跳转、推胯举手弯都用到了它。',
    urls: [
      { label: '基本功测试说明', href: 'https://dev.usskiandsnowboard.org/sites/default/files/files-resources/files/2017-11/Descriptions%20SkillsQuest%20Drills%202017.pdf' },
      { label: '反弓练习课', href: 'https://my.usskiandsnowboard.org/sites/default/files/documents/athletics/education/2012-13/documents/Angulation.pdf' },
    ],
  },
  {
    id: 'youth',
    short: 'CYSL 青少年技术考核',
    title: 'CYSL Skills Tasks 2024–25',
    org: '青少年高山滑雪队的技术考核说明',
    used: '变向横滑降、单脚刻滑的要求。',
    urls: [{ label: '考核说明', href: 'https://adminskiracing.com/sites/default/files/race_info_docs/2025-02/24-25CYSLSkillsTasks.pdf' }],
  },
  {
    id: 'club',
    short: 'Thetford 滑雪练习单',
    title: 'Games and Drills',
    org: '美国佛蒙特州 Thetford 镇的社区活动网站',
    used: '定点停、一弯一停、内脚点雪、搓步弯怎么做。',
    urls: [{ label: '练习单', href: 'https://thetfordvt.myrec.com/documents/games_and_drills.pdf' }],
  },
  {
    id: 'skitalk',
    short: 'SkiTalk 论坛',
    title: 'SkiTalk 论坛的五条讨论',
    org: '滑手和教练聊天的论坛，说的是个人经验，不是标准',
    used: '看大家平时真的在练什么，用来挑动作。斜滑降踏步只有这里讲到，落叶飘和平板 360 也参考了它。',
    urls: [
      { label: '每天出发先练什么', href: 'https://www.skitalk.com/threads/ski-drills-to-start-the-day.12223/' },
      { label: '雪季刚开始练什么', href: 'https://www.skitalk.com/threads/favorite-drills-for-early-season.21545/' },
      { label: '哪些练习没有用', href: 'https://www.skitalk.com/threads/useless-or-pointless-drills-or-exercises.25425/' },
      { label: '前后重心怎么练', href: 'https://www.skitalk.com/threads/favorite-drills-progressions-for-fore-aft.17811/' },
      { label: '孩子怎样从八字到平行', href: 'https://www.skitalk.com/threads/transitioning-kids-from-wedge-to-parallel.25749/' },
    ],
  },
  {
    id: 'common',
    short: '教练常用练习',
    title: '教练常用练习',
    org: '上面几份公开资料里没有单独条目',
    used: '拖杖弯、屈腿换弯、抱杖鹤弯等十几个动作，按常见教法整理，没有直接出处。练习页底部会写明。',
    urls: [],
  },
];

/** 练习页里“真人示范”的说明，和一份可以自己逛的视频列表 */
export const FILMS = {
  note: '练习页里的“YouTube 真人示范”要能打开 YouTube 才看得到，中国大陆的网络一般打不开；不看也不影响练习。视频按标题、频道和截图挑选，没有从头看完。和这里讲的不一样时，听现场教练的。',
  list: { label: '新西兰滑雪教练协会 NZSIA 的练习视频', href: 'https://www.youtube.com/playlist?list=PL0qpyQfzv5uti10VMsJJmDgim4CYQUQTK' },
};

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
  { name: 'Qwen3-TTS', license: 'Apache-2.0', href: 'https://github.com/QwenLM/Qwen3-TTS', how: '合成教练的声音，不是真人录音' },
  { name: 'workout-cool', license: 'MIT', href: 'https://github.com/Snouzy/workout-cool', how: '参考了“动作、训练、进度”的组织方式' },
  { name: 'free-exercise-db', license: 'Unlicense', href: 'https://github.com/yuhonas/free-exercise-db', how: '参考了动作数据的结构' },
  { name: 'mannequin.js', license: 'GPL-3.0', href: 'https://github.com/boytchev/mannequin.js', how: '只参考了“用关节摆姿势”的思路，没有使用代码' },
  { name: 'digitizdat/ski', license: 'GPL-3.0', href: 'https://github.com/digitizdat/ski', how: '只参考了雪面和雪板的表现思路，没有使用代码' },
];
