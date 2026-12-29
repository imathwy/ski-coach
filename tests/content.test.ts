import { describe, expect, it } from 'vitest';
import { DRILLS, STAGES, beatAt, beatsOf, drillById, drillsOf, nextOf, prevOf } from '../src/content';
import { FAULTS } from '../src/content/faults';
import { RULES, TERMS } from '../src/content/guide';
import { SOURCES, sourceById } from '../src/content/sources';

const width = (s: string) => [...s].length;

describe('路线', () => {
  it('六级按顺序排列，每一级都有练习', () => {
    expect(STAGES.map((s) => s.no)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const s of STAGES) expect(drillsOf(s.id).length).toBeGreaterThanOrEqual(4);
  });
  it('练习按级别递进，不会往回跳', () => {
    const no = DRILLS.map((d) => STAGES.find((s) => s.id === d.stage)!.no);
    expect(no).toEqual([...no].sort((a, b) => a - b));
  });
  it('每一级都有不重名的 id，前后可以一路走到底', () => {
    expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length);
    let d = DRILLS[0];
    let n = 1;
    while (nextOf(d)) {
      expect(prevOf(nextOf(d)!)).toBe(d);
      d = nextOf(d)!;
      n++;
    }
    expect(n).toBe(DRILLS.length);
  });
});

describe.each(DRILLS)('$title', (d) => {
  it('教练要说的都有：步骤、要领、错误、分组、过关标准', () => {
    expect(d.steps.length).toBeGreaterThanOrEqual(3);
    expect(d.cues.length).toBeGreaterThanOrEqual(2);
    expect(d.mistakes.length).toBeGreaterThanOrEqual(2);
    expect(d.runs.length).toBeGreaterThanOrEqual(2);
    expect(d.pass.length).toBeGreaterThanOrEqual(2);
    expect(d.trace).not.toBe('');
  });
  it('要领短到滑的时候记得住', () => {
    for (const c of d.cues) expect(width(c.say), c.say).toBeLessThanOrEqual(9);
  });
  it('每个错误都说清楚怎么改，并且小人真的会演示', () => {
    for (const m of d.mistakes) {
      expect(m.looks).not.toBe('');
      expect(m.fix).not.toBe('');
      const o = d.motion.kind === 'turns' ? m.turn : m.clip;
      expect(Object.keys(o ?? {}).length, m.name).toBeGreaterThan(0);
    }
  });
  it('每一组只有一个自查问题', () => {
    for (const r of d.runs) {
      expect(r.check.endsWith('？'), r.check).toBe(true);
      expect(r.check.match(/？/g)).toHaveLength(1);
      expect(r.dose).toMatch(/\d/);
    }
  });
  it('口令按时间排好，随时都有一句', () => {
    const at = beatsOf(d).map(([p]) => p);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[0]).toBeGreaterThanOrEqual(0);
    expect(at[at.length - 1]).toBeLessThan(1);
    for (let p = 0; p < 1; p += 0.05) expect(beatAt(d, p)).not.toBe('');
  });
  it('有出处；没有直接出处的单独标明', () => {
    expect(d.sources.length).toBeGreaterThan(0);
    for (const s of d.sources) expect(sourceById(s)).toBeDefined();
    if (d.sources.includes('common')) expect(d.sources).toEqual(['common']);
  });
});

describe('查毛病', () => {
  it.each(FAULTS)('$symptom', (f) => {
    const show = drillById(f.show.drill)!;
    expect(show).toBeDefined();
    expect(show.mistakes[f.show.mistake]).toBeDefined();
    expect(f.drills.length).toBeGreaterThanOrEqual(2);
    for (const id of f.drills) expect(drillById(id), id).toBeDefined();
  });
  it('id 不重复', () => expect(new Set(FAULTS.map((f) => f.id)).size).toBe(FAULTS.length));
});

describe('说明页', () => {
  it('名词指向存在的练习', () => {
    for (const t of TERMS) if (t.drill) expect(drillById(t.drill), t.term).toBeDefined();
  });
  it('十条守则', () => expect(RULES).toHaveLength(10));
  it('除了“教练常用”，每份资料都有链接', () => {
    for (const s of SOURCES) if (s.id !== 'common') expect(s.urls.every((u) => u.href.startsWith('https://'))).toBe(true);
  });
});

describe('中文排版', () => {
  const texts = JSON.stringify({ DRILLS, STAGES, FAULTS, RULES, TERMS, SOURCES }, (_, v) => (typeof v === 'function' ? undefined : v)).match(/"(?:[^"\\]|\\.)*"/g)!;
  it('汉字之间不用半角标点', () => {
    const bad = texts.filter((t) => /[\u4e00-\u9fff][,;:!?][\u4e00-\u9fff]/.test(t));
    expect(bad).toEqual([]);
  });
  it('不用破折号拼句子', () => expect(texts.filter((t) => t.includes('——'))).toEqual([]));
});
