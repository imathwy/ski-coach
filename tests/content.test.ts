import { describe, expect, it } from 'vitest';
import { DRILLS, STAGES, beatAt, beatsOf, doneWhen, drillById, drillMotion, drillsOf, mistakeMotion, nextOf, prevOf, runMotion, rungsOf } from '../src/content';
import { FAULTS } from '../src/content/faults';
import { RULES, TERMS } from '../src/content/guide';
import { SOURCES, sourceById } from '../src/content/sources';

const width = (s: string) => [...s].length;

describe('路线', () => {
  it('七级按顺序排列，每一级都有练习；鹤弯自成一级，排在平行式后面', () => {
    expect(STAGES.map((s) => s.no)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(STAGES.map((s) => s.id).slice(2, 4)).toEqual(['parallel', 'stork']);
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

describe.each(STAGES)('$name 这一级', (s) => {
  it('每一步按练习的先后排成一条，一步不漏', () => {
    expect(rungsOf(s.id).map((r) => r.drill.runs[r.run])).toEqual(drillsOf(s.id).flatMap((d) => d.runs));
  });
  it('怎样算过关写得出来，数得清', () => {
    expect(s.exam.how).not.toBe('');
    expect(s.exam.items.length).toBeGreaterThanOrEqual(3);
  });
  it('走不下去的每一种情况，都退回这一级里真有的一步', () => {
    expect(s.stuck.length).toBeGreaterThanOrEqual(3);
    for (const k of s.stuck) {
      expect(k.why).not.toBe('');
      expect(drillsOf(s.id).find((d) => d.id === k.go)?.runs[k.run], k.see).toBeDefined();
    }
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
      for (const text of [m.looks, m.why, m.fix]) expect(text).toMatch(/。$/);
      const o = d.motion.kind === 'turns' ? m.turn : m.clip;
      expect(Object.keys(o ?? {}).length, m.name).toBeGreaterThan(0);
    }
  });
  it('每一组只有一个自查问题', () => {
    for (const r of d.runs) {
      expect(r.check.endsWith('？'), r.check).toBe(true);
      expect(r.check.match(/？/g)).toHaveLength(1);
      expect(r.dose).toMatch(/\d/);
      expect(doneWhen(r.check)).not.toMatch(/[？。]$/);
    }
  });
  it('每一组没做到，都说得出问题在哪、马上怎么改', () => {
    for (const r of d.runs) {
      expect(r.stuck.why, r.focus).toMatch(/。$/);
      expect(r.stuck.fix, r.focus).toMatch(/。$/);
      if (r.stuck.see !== undefined) expect(d.mistakes[r.stuck.see], r.focus).toBeDefined();
    }
  });
  it('做不到时退回去的练习，排在它前面', () => {
    if (!d.back) return expect(d).toBe(DRILLS[0]);
    expect(DRILLS.indexOf(drillById(d.back)!)).toBeGreaterThanOrEqual(0);
    expect(DRILLS.indexOf(drillById(d.back)!)).toBeLessThan(DRILLS.indexOf(d));
  });
  it('有单独示范的步子，动作和完整动作不一样；没有的就是同一个', () => {
    d.runs.forEach((r, i) => {
      if (r.demo?.clip || r.demo?.turn) expect(runMotion(d, i)).not.toBe(drillMotion(d));
      else expect(runMotion(d, i)).toBe(drillMotion(d));
      expect(runMotion(d, i)).toBe(runMotion(d, i));
    });
    d.mistakes.forEach((_, i) => expect(mistakeMotion(d, i)).toBe(mistakeMotion(d, i)));
  });
  it('口令按时间排好，随时都有一句', () => {
    for (const run of [null, ...d.runs.keys()]) {
      const b = beatsOf(d, run);
      const at = b.map(([p]) => p);
      expect(at).toEqual([...at].sort((x, y) => x - y));
      expect(at[0]).toBeGreaterThanOrEqual(0);
      expect(at[at.length - 1]).toBeLessThan(1);
      for (let p = 0; p < 1; p += 0.05) expect(beatAt(b, p)).not.toBe('');
    }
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
