import type { Video } from './types';

/**
 * 真人示范，按练习的 id 查。只放链接，不嵌播放器：打开本站时不向 YouTube 发请求。
 * 标题里写明、或者截图里看得出是这个动作的才放，一个动作最多三个，中文的排最前。
 * 编号、标题、频道都核对过，每个看过 YouTube 自带的三张截图，没有从头看完。
 */
export const VIDEOS: Record<string, Video[]> = {
  /* 1 犁式 */
  glide: [{ id: 'mKNEyGY6PcY', by: 'Deb Armstrong' }],
  straight: [{ id: 'G4G_5MpN8lg', by: 'iSKI滑雪俱樂部', lang: '中文' }],
  'wedge-stop': [
    { id: 'mZbz3e0wgho', by: 'Maison Sport' },
    { id: 'NMQv21PFLk8', by: 'New Generation' },
  ],
  'wedge-turn': [
    { id: 'P8IydC8kxCk', by: 'Maison Sport' },
    { id: '-GVkguiI6sQ', by: 'Sommet Et Neige' },
  ],
  airplane: [{ id: 'FvNGD5bASeE', by: 'Brenda Buglione' }],
  'side-step': [{ id: '7GEXNN07CUM', by: 'SkiTipsApps' }],
  herringbone: [{ id: 'Pj-tKs0fUB4', by: 'SkiTipsApps' }],
  'wedge-lift': [{ id: 'vT1uswQkTVQ', by: 'Section 8' }],
  backward: [
    { id: 'eYu8DWjJdxo', by: 'The Snow Centre' },
    { id: 'DKw5gI1yIYQ', by: 'Jack’s Ski Club' },
  ],

  /* 2 半犁式 */
  traverse: [
    { id: 'OakP-6bgYN4', by: 'SkiTipsApps' },
    { id: 'uKbEosfEe70', by: '札幌市公式チャンネル', lang: '日文' },
  ],
  sideslip: [
    { id: 'S0aU4OOU2gA', by: 'Kim小梅', lang: '中文' },
    { id: 'TeB3pC4Qc2Y', by: 'Robert Gagnon' },
  ],
  'stem-turn': [
    { id: '3kY1NHkTAr8', by: 'C6 Moneypit' },
    { id: 'wB-fVTBMQQU', by: 'SKI JAPAN' },
  ],
  'falling-leaf': [{ id: 'CqW2AnC01kc', by: 'Deb Armstrong' }],
  'slip-set': [{ id: 'N92LzWUFwJA', by: 'Section 8' }],
  'thin-wedge': [
    { id: 'uw07I17D2tU', by: 'Snow Camps Europe' },
    { id: 'KL0XBGoKnn8', by: 'M’s Ski Salon', lang: '日文' },
  ],

  /* 3 平行式 */
  parallel: [
    { id: 'Sqj7sDrev_0', by: '楚格山里人', lang: '中文' },
    { id: 'tyB7Wu_aCq8', by: 'Stomp It Tutorials' },
    { id: 'PfJe653v24I', by: 'REI' },
  ],
  cradle: [
    { id: 'ssc0gDpUNYY', by: 'AOA Skills and Drills' },
    { id: '42G_kiYXt3g', by: 'Mountain Maxing' },
  ],
  'thousand-steps': [
    { id: 'YWwfI52HCBM', by: 'Robert Gagnon' },
    { id: 'e-zBNdpbS5g', by: 'Dan Egan' },
  ],
  'hockey-stop': [
    { id: 'rvEZm8nP3Rw', by: '楚格山里人', lang: '中文' },
    { id: 'JCXnitjaxSc', by: 'InTheSnow' },
    { id: '73C4Tub_eX8', by: 'aztecterp' },
  ],
  'parallel-garland': [
    { id: 'Bk8dLPs0bho', by: 'Jill Adler' },
    { id: '4r7jTzGZfb0', by: 'Deer Valley Resort' },
    { id: 'MmOgErx4pho', by: 'PEAK Snowsports' },
  ],
  'hands-free': [{ id: 'pSRTEiMZ_Fk', by: 'Dan Egan' }],
  'wide-narrow': [{ id: 'C3Z7ga4i9uA', by: 'Reilly McGlashan' }],
  'pole-behind': [{ id: 'oJNIlngq_kY', by: 'Dan Egan' }],
  shuffle: [{ id: 'KL_EROKfmu0', by: 'PSIA-AASI' }],

  /* 4 鹤弯 */
  'one-foot': [{ id: '3-oBJWhLhvo', by: 'SkiCoachingOnline' }],
  stork: [
    { id: 'RSfK6s74mjk', by: 'NZSIA' },
    { id: 'pzOs0BK2i4w', by: 'Jonathan Ballou' },
    { id: 'JOCB78HF_Fc', by: 'InTheSnow' },
  ],
  'inside-foot': [{ id: 'NFZJ8OgPsHw', by: 'Deb Armstrong' }],
  javelin: [
    { id: 'rvEZm8nP3Rw', by: '楚格山里人', lang: '中文' },
    { id: 'tlf52ScupXk', by: 'NZSIA' },
    { id: 'AqY3njpOnmw', by: 'Deb Armstrong' },
  ],
  skate: [{ id: 'C8PlxQQ-e90', by: 'We Guide You Sport', lang: '法文' }],
  'one-j': [{ id: 'OlvED-0gtm4', by: 'Reilly McGlashan' }],
  tap: [{ id: 'rMzT6ov46Tw', by: 'Christopher Comstock' }],
  'early-switch': [{ id: 'Bt37qu1bFrQ', by: 'SkiTipsApps' }],
  phantom: [{ id: 'rJwrd4ys6Zs', by: 'Harald Harb' }],
  'one-ski-only': [
    { id: 'GPjmLk8b5U4', by: '楚格山里人', lang: '中文' },
    { id: 'BdlIrJaq4gA', by: 'NZSIA' },
    { id: 'MTwo0Ij3GSs', by: 'Deb Armstrong' },
  ],

  /* 5 换弯与小弯 */
  'pivot-slip': [{ id: 'ZO6Urzoqc48', by: 'NZSIA' }],
  'pole-plant': [
    { id: 'G9r_Guoe5XE', by: '楚格山里人', lang: '中文' },
    { id: 'Ut-jaUT7dpE', by: 'Maison Sport' },
  ],
  window: [{ id: 't9Qstcofhx8', by: 'Effective Skier' }],
  'short-turn': [
    { id: 'KqZHxRNAxDc', by: 'SkiCoachingOnline' },
    { id: 'JzH8MW0Olco', by: 'Stomp It Tutorials' },
  ],
  spin: [{ id: 'uaNuMFg8tLQ', by: 'Robert Gagnon' }],
  'hockey-link': [{ id: 'pCyCi-q4MqY', by: 'Alltracks Academy' }],
  'slip-turn': [{ id: 'k1UaOzz5BRQ', by: 'Tom Gellie' }],
  'hop-turn': [
    { id: 'EFvekYzoDdo', by: 'NZSIA' },
    { id: 'USIV0U_52wI', by: 'PSIA-AASI' },
    { id: 'vREBYOCUCj0', by: 'Section 8' },
  ],

  /* 6 卡宾入门 */
  railroad: [
    { id: 'rhDChWfnWoU', by: 'NZSIA' },
    { id: 'JgzGDxkRg4w', by: 'Altitude Ski School' },
  ],
  'pole-drag': [
    { id: 'LB_xgISl6q4', by: 'Effective Skier' },
    { id: 'WW9-N51dG5E', by: 'Jack’s Ski Club' },
  ],
  'boot-touch': [{ id: '1HkLOABkT2k', by: 'Tom Gellie' }],
  carve: [{ id: 'LrmCNarCzIY', by: 'Stomp It Tutorials' }],
  crab: [{ id: 'Icx2WiHg6kk', by: 'Jonathan Ballou' }],
  'knee-push': [{ id: '4KzsL3yRvJ4', by: 'dougiecleland' }],
  tuck: [{ id: 'OH9drajyekg', by: 'Effective Skier' }],

  /* 7 动态刻滑 */
  'one-ski': [{ id: 'pzOs0BK2i4w', by: 'Jonathan Ballou' }],
  retraction: [
    { id: 'hQAePluhRSc', by: 'Tom Gellie' },
    { id: 'UVSSbF2AB2E', by: 'NZSIA' },
  ],
  'white-pass': [
    { id: 'E4UULEZ9DqM', by: 'NZSIA' },
    { id: 'Ra051Hez6PI', by: 'European Snowsport' },
  ],
  'gs-carve': [{ id: 'copZoFMLW50', by: 'SYNC Performance' }],
  schlopy: [
    { id: 'n3BQpcXGFCQ', by: 'Effective Skier' },
    { id: 'AGHcmDCmdNI', by: 'Derek Tate' },
  ],
  outrigger: [{ id: 'mdLKN4U2Aig', by: 'Fit Lab Sports' }],
  'skate-arc': [{ id: 'JaK_u3xNjaI', by: 'Tom Gellie' }],
  'edge-jump': [
    { id: 'XFDL-JGuoWI', by: 'Jonathan Ballou' },
    { id: 'EFvekYzoDdo', by: 'NZSIA' },
  ],
  'short-carve': [
    { id: 'MVEj-U650UY', by: 'MountVacation' },
    { id: 'rTO-fthV2qE', by: 'SNOHOLI', lang: '日文' },
  ],
};
