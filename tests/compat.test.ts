/** 旧一点的手机浏览器（Chrome 90、Safari 15）不认的写法。构建只转换语法，缺的函数和样式单位不会补 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (ext: RegExp) =>
  readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => ext.test(f))
    .map((f) => ({ f, text: readFileSync(`src/${f}`, 'utf8') }));

describe('旧浏览器', () => {
  it('屏幕高度都走 --vh：直接写 svh，不认得的浏览器会丢掉整条高度', () => {
    const bad = read(/\.css$/).filter(({ f, text }) => !f.endsWith('tokens.css') && /\d[sdl]v[hw]\b/.test(text));
    expect(bad.map((x) => x.f)).toEqual([]);
    expect(readFileSync('src/styles/tokens.css', 'utf8')).toMatch(/--vh: 0\.9vh;[\s\S]*@supports \(height: 1svh\)/);
  });

  it('用到 :has() 的样式，要给不认得的浏览器留一条后路', () => {
    for (const { f, text } of read(/\.css$/)) {
      const used = text.replace(/@supports[^{]*\{/g, '').includes(':has(');
      expect(!used || text.includes('@supports not selector(:has(a))'), f).toBe(true);
    }
  });

  it('脚本不用它们没有的函数', () => {
    const late = /\.at\(-|structuredClone|Object\.hasOwn|\.findLast|\.toSorted\(|\.toReversed\(|\.toSpliced\(|Promise\.withResolvers|\.groupBy\(/;
    const bad = [...read(/\.tsx?$/), { f: 'sw.js', text: readFileSync('scripts/sw.js', 'utf8') }].filter((x) => late.test(x.text));
    expect(bad.map((x) => x.f)).toEqual([]);
  });
});
