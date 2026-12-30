declare const __LANG__: 'zh' | 'en';

/** 这一份网站是哪种语言。中文、英文各打包一份，打包时就定了（scripts/lang.mjs） */
export const EN = __LANG__ === 'en';

/** 界面上的字，两种语言写在一起。打包时只留下一种，另一种不进网页 */
export const t = <A, B>(zh: A, en: B): A | B => (EN ? en : zh);
