/** src/en/ 里的英文和中文对得上：一句不少、一句不多，数字、动作名字、说到的部位都没变 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { translate, wordsOf } from '../scripts/lang.mjs';
import { ALL } from '../src/content';

type Words = Record<string, string>;
const files = readdirSync('src/content', { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.ts$/.test(f))
  .map((f) => `src/content/${f.replaceAll('\\', '/')}`)
  .concat('src/session/coach.ts');
const read = (f: string): Words => (existsSync(wordsOf(f)) ? JSON.parse(readFileSync(wordsOf(f), 'utf8')) : {});
const pairs = files.flatMap((f) => Object.entries(read(f)).map(([zh, en]) => ({ f, zh, en })));

describe('中英对照', () => {
  it.each(files)('%s', (f) => {
    const words = read(f);
    const used = new Set<string>();
    const lost: string[] = [];
    translate(f, readFileSync(f, 'utf8'), true, new Proxy(words, { get: (o, k: string) => (used.add(k), o[k]) }), (why: string) => lost.push(why));
    expect(lost, '改了中文，要在 src/en/ 里补上英文').toEqual([]);
    expect(Object.keys(words).filter((k) => !used.has(k)), '中文里已经没有这几句了，英文也删掉').toEqual([]);
  });

  it('引号里的动作名字，两边是同一个', () => {
    const titles = new Map(pairs.filter((p) => /drills|more/.test(p.f) && ALL.some((d) => d.title === p.zh)).map((p) => [p.zh, p.en]));
    expect(titles.size).toBe(ALL.length);
    expect(new Set(titles.values()).size, '英文名不重复').toBe(ALL.length);
    const named = (text: string, names: Iterable<string>) => [...names].filter((n) => text.includes(`“${n}”`)).length;
    for (const { zh, en } of pairs) for (const [z, e] of titles) if (zh.includes(`“${z}”`)) expect(en, zh).toContain(`“${e}”`);
    expect(pairs.filter(({ zh, en }) => named(zh, titles.keys()) !== named(en, titles.values()))).toEqual([]);
  });

  it('数字没有写错', () => {
    const WORD: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, twice: 2, once: 1, first: 1, second: 2, third: 3, both: 2, each: 1 };
    const nums = (s: string) => new Set([...(s.match(/\d+(?:\.\d+)?/g) ?? []).map(Number), ...(s.toLowerCase().match(/[a-z]+/g) ?? []).map((w) => WORD[w])]);
    const bad = pairs.filter(({ f, zh, en }) => !/sources|guide|voice/.test(f) && [...nums(zh)].some((n) => n !== undefined && !nums(en).has(n)));
    expect(bad).toEqual([]);
  });

  it('要紧的词没有译反：内外、山上山下、左右、腕带', () => {
    /** [中文, 英文, 反过来的中文, 反过来的英文] */
    const SAME: [RegExp, RegExp, RegExp?, RegExp?][] = [
      [/外脚|外侧脚/, /outside|outer/i, /内/, /inside|inner/i],
      [/内脚|内侧脚/, /inside|inner/i, /外/, /outside|outer/i],
      [/山上脚/, /uphill|upper/i, /山下/, /downhill|lower/i],
      [/山下脚/, /downhill|lower/i, /山上|上坡/, /uphill|upper/i],
      [/左脚/, /left/i, /右/, /right (foot|ski|leg)/i],
      [/右脚/, /right/i, /左/, /left/i],
      [/内刃/, /inside|big.toe/i, /外/, /outside|little.toe/i],
      [/外刃/, /outside|little.toe/i, /内/, /inside|big.toe/i],
      [/腕带/, /strap/i],
    ];
    // 英文里常说“那只脚”“它”，不用每次都说是哪只，只要没说成另一只
    const bad = pairs.filter(({ zh, en }) => SAME.some(([z, e, z2, e2]) => z.test(zh) && !e.test(en) && (!z2 || (!z2.test(zh) && e2!.test(en)))));
    expect(bad).toEqual([]);
  });
});
