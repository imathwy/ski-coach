import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AIMS, ALL, DRILLS, EXTRAS, STAGES, beatAt, beatsOf, doneWhen, drillById, drillIn, drillMotion, drillsOf, easierThan, extrasOf, mistakeMotion, nextOf, prevOf, runDef, runMotion, rungsOf, stageOf } from '../src/content';
import type { Drill } from '../src/content';
import { FAULTS } from '../src/content/faults';
import { RULES, TERMS } from '../src/content/guide';
import { SOURCES, sourceById } from '../src/content/sources';
import { VIDEOS } from '../src/content/videos';
import { EN, t } from '../src/lang';

const width = (s: string) => [...s].length;
/** 一句完整的话 */
const SENTENCE = t(/。$/, /[.?]”?$/);
/** 从缓到陡 */
const RUNS = ['flat', 'green', 'blue', 'black'];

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
    expect(new Set(ALL.map((d) => d.id)).size).toBe(ALL.length);
    expect(new Set(ALL.map((d) => d.title)).size).toBe(ALL.length);
    let d = DRILLS[0];
    let n = 1;
    while (nextOf(d)) {
      expect(prevOf(nextOf(d)!)).toBe(d);
      d = nextOf(d)!;
      n++;
    }
    expect(n).toBe(DRILLS.length);
  });
  it('更多动作：每一级都有一堆可以挑，只在自己这一级里前后翻', () => {
    expect(ALL).toHaveLength(DRILLS.length + EXTRAS.length);
    for (const s of STAGES) {
      const list = extrasOf(s.id);
      expect(list.length, s.name).toBeGreaterThanOrEqual(6);
      expect(list.length + drillsOf(s.id).length, s.name).toBeGreaterThanOrEqual(10);
      expect(list.map(nextOf)).toEqual([...list.slice(1), undefined]);
      expect(list.map(prevOf)).toEqual([undefined, ...list.slice(0, -1)]);
    }
    expect(DRILLS.some((d) => d.extra)).toBe(false);
    expect(EXTRAS.every((d) => d.extra)).toBe(true);
  });
  it('想练哪一样，都挑得出好几个动作', () => {
    for (const a of AIMS) expect(ALL.filter((d) => d.aim === a.id).length, a.name).toBeGreaterThanOrEqual(5);
    for (const d of ALL) expect(AIMS.map((a) => a.id), d.id).toContain(d.aim);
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
      if (k.more) expect(extrasOf(s.id).map((d) => d.id), k.see).toContain(k.more);
    }
  });
});

describe('点哪一步，小人就演哪一步', () => {
  /** 这一步演的是什么：动作参数、从哪看、字幕 */
  const shown = (d: Drill, i: number) => [runDef(d, i), d.runs[i].demo?.view ?? d.view, beatsOf(d, i)];
  it.each(ALL.map((d) => [d.title, d] as const))('%s：挨着的两步，不能演得一模一样', (_, d) => {
    for (let i = 1; i < d.runs.length; i++) expect(shown(d, i)).not.toEqual(shown(d, i - 1));
  });
});

describe.each(ALL)('$title', (d) => {
  it('教练要说的都有：步骤、要领、错误、分组、过关标准', () => {
    expect(d.steps.length).toBeGreaterThanOrEqual(3);
    expect(d.cues.length).toBeGreaterThanOrEqual(2);
    expect(d.mistakes.length).toBeGreaterThanOrEqual(2);
    expect(d.runs.length).toBeGreaterThanOrEqual(2);
    expect(d.pass.length).toBeGreaterThanOrEqual(2);
    expect(d.trace).not.toBe('');
  });
  it('同一个动作里，没有两句一样的话', () => {
    for (const list of [d.steps, d.pass, d.cues.map((c) => c.say), d.mistakes.map((m) => m.name), d.runs.map((r) => r.focus)]) expect(new Set(list).size).toBe(list.length);
  });
  it('要领短到滑的时候记得住', () => {
    for (const c of d.cues) expect(width(c.say), c.say).toBeLessThanOrEqual(t(9, 24));
  });
  it('每个错误都说清楚怎么改，并且小人真的会演示', () => {
    for (const m of d.mistakes) {
      for (const text of [m.looks, m.why, m.fix]) expect(text).toMatch(SENTENCE);
      const o = d.motion.kind === 'clip' ? [m.clip] : [m.turn, ...(m.legs ?? [])];
      expect(o.flatMap((x) => Object.keys(x ?? {})).length, m.name).toBeGreaterThan(0);
      if (m.legs) expect(d.motion.kind === 'line' ? m.legs.length === d.motion.seq.length : d.motion.kind === 'turns' && m.legs.length % 2 === 0, `${m.name}：一个弯一项，左右成双`).toBe(true);
    }
  });
  it('每一组只有一个自查问题', () => {
    for (const r of d.runs) {
      expect(r.check.endsWith(t('？', '?')), r.check).toBe(true);
      expect(r.check.match(/[？?]/g)).toHaveLength(1);
      expect(r.dose).toMatch(/\d/);
      expect(doneWhen(r.check)).not.toMatch(/[？。?.]$/);
    }
  });
  it('每一组没做到，都说得出问题在哪、马上怎么改', () => {
    for (const r of d.runs) {
      expect(r.stuck.why, r.focus).toMatch(SENTENCE);
      expect(r.stuck.fix, r.focus).toMatch(SENTENCE);
      if (r.stuck.see !== undefined) expect(d.mistakes[r.stuck.see], r.focus).toBeDefined();
    }
  });
  it('做不到时退回去的练习，排在它前面', () => {
    if (!d.back) return expect(d).toBe(DRILLS[0]);
    expect(ALL.indexOf(drillById(d.back)!)).toBeGreaterThanOrEqual(0);
    expect(ALL.indexOf(drillById(d.back)!)).toBeLessThan(ALL.indexOf(d));
    // 第 1 步做不到，退到的那一步也得更早，坡不能比这一级平时滑的更难；平地上做不到的，不叫人上坡去找
    const to = easierThan(d);
    const flat = ({ focus, how }: { focus: string; how: string }) => !EN && /平地[上站把]|在平地|滑板车|原地转/.test(focus + how);
    // 没有可退的，第 1 步自己就得在平地上
    if (!to) return expect(EN || flat(d.runs[0]), d.title).toBe(true);
    expect(to.run === undefined || !!to.drill.runs[to.run]).toBe(true);
    expect(ALL.indexOf(to.drill)).toBeLessThan(ALL.indexOf(d));
    expect(RUNS.indexOf(to.drill.terrain.run)).toBeLessThanOrEqual(Math.max(RUNS.indexOf(d.terrain.run), RUNS.indexOf(stageOf(d).run)));
    if (to.run !== undefined && flat(d.runs[0])) expect(flat(to.drill.runs[to.run]), `${d.title} → ${to.name}`).toBe(true);
  });
  it('一路往回退，不会又退到刚才做不到的那个动作', () => {
    const met = new Set<unknown>();
    for (let at: { drill: Drill; run?: number } | null = { drill: d }; at; at = easierThan(at.drill)) {
      const clip = at.drill.runs[at.run ?? 0].demo?.clip;
      expect(clip && met.has(clip), at.drill.title).toBeFalsy();
      met.add(clip);
    }
  });
  it('有单独示范的步子，动作和完整动作不一样；没有的就是同一个', () => {
    d.runs.forEach((r, i) => {
      if (r.demo?.clip || r.demo?.turn || r.demo?.move) expect(runMotion(d, i)).not.toBe(drillMotion(d));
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

describe.skipIf(EN)('安全', () => {
  // 套着腕带横端雪杖，摔倒时两只手甩不开
  it.each(ALL.filter((d) => /横端|端着杖|端平杖/.test(JSON.stringify([d.act, d.steps, d.mistakes, d.runs]))))('$title：双手端杖，先让手退出腕带', (d) => {
    expect(JSON.stringify(d)).toContain('退出腕带');
  });
});

describe('改法里提到别的动作', () => {
  /** 上雪时，改法叫人先去练另一个动作，底下要有去那里的按钮。名字加了引号才认得出来 */
  const fixes = ALL.flatMap((d) => [...d.runs.map((r) => ({ d, fix: r.stuck.fix })), ...d.mistakes.map((m) => ({ d, fix: m.fix }))]);
  it('名字都加了引号，而且不会叫人去练正在练的这一个', () => {
    for (const { d, fix } of fixes) {
      // 英文的名字常常就是普通的词，句子里用到不一定是在说那个动作
      const plain = ALL.filter((x) => !EN && x !== d && x.title.length > 2 && fix.includes(x.title) && !fix.includes(`“${x.title}”`));
      expect(plain.map((x) => `${d.id}：${x.title}`)).toEqual([]);
      expect(drillIn(fix)?.id, fix).not.toBe(d.id);
    }
    expect(fixes.filter((x) => drillIn(x.fix)).length).toBeGreaterThan(3);
  });
});

describe('查毛病', () => {
  it.each(FAULTS)('$symptom', (f) => {
    const show = drillById(f.show.drill)!;
    expect(show).toBeDefined();
    expect(show.mistakes[f.show.mistake]).toBeDefined();
    expect(f.drills.length).toBeGreaterThanOrEqual(2);
    expect(f.drills.length).toBeLessThanOrEqual(5);
    expect(new Set(f.drills).size).toBe(f.drills.length);
    for (const id of f.drills) expect(drillById(id), id).toBeDefined();
  });
  it('id 不重复', () => expect(new Set(FAULTS.map((f) => f.id)).size).toBe(FAULTS.length));
  it.each(FAULTS)('“$symptom”从低级别的练习排到高级别的', (f) => {
    const no = f.drills.map((id) => STAGES.findIndex((s) => s.id === drillById(id)!.stage));
    expect(no).toEqual([...no].sort((a, b) => a - b));
  });
});

describe('真人示范', () => {
  it.each(Object.entries(VIDEOS))('%s', (id, list) => {
    expect(drillById(id), id).toBeDefined();
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(3);
    expect(new Set(list.map((v) => v.id)).size).toBe(list.length);
    for (const v of list) {
      expect(v.id).toMatch(/^[\w-]{11}$/);
      expect(v.by).not.toBe('');
    }
  });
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

describe('写在文档里的数字', () => {
  const steps = DRILLS.reduce((n, d) => n + d.runs.length, 0);
  it.each([
    ['README.md', `${STAGES.length} 级，主线 ${DRILLS.length} 个练习，拆成 ${steps} 步`],
    ['README.md', `把 ${ALL.length} 个动作从易到难排在一起`],
    ['README.md', `${Object.keys(VIDEOS).length} 个动作附上 YouTube 上的真人示范`],
    ['README.md', `有中文的 ${Object.values(VIDEOS).filter((v) => v.some((x) => x.lang === t('中文', 'Chinese'))).length} 个动作`],
    ['README.md', `从 ${FAULTS.length} 种感觉反查原因`],
    ['PRODUCT.md', `全站 ${ALL.length} 个动作`],
    ['DESIGN.md', `把 ${ALL.length} 个动作按级别从易到难排成一列`],
    ['README.en.md', `${STAGES.length} levels, ${DRILLS.length} main drills, ${steps} steps`],
    ['README.en.md', `all ${ALL.length} drills from easy to hard`],
    ['README.en.md', `${Object.keys(VIDEOS).length} drills link to real skiers on YouTube`],
    ['README.en.md', `one of ${FAULTS.length} things that feel wrong`],
  ])('%s：%s', (file, text) => expect(readFileSync(file, 'utf8')).toContain(text));
});

/** 屏幕上会出现的全部教学文字 */
const texts = JSON.stringify({ ALL, STAGES, FAULTS, RULES, TERMS, SOURCES }, (_, v) => (typeof v === 'function' ? undefined : v)).match(/"(?:[^"\\]|\\.)*"/g)!.map((s) => JSON.parse(s) as string);

describe.skipIf(EN)('中文排版', () => {
  it('汉字之间不用半角标点', () => {
    const bad = texts.filter((s) => /[\u4e00-\u9fff][,;:!?][\u4e00-\u9fff]/.test(s));
    expect(bad).toEqual([]);
  });
  it('不用破折号拼句子', () => expect(texts.filter((s) => s.includes('——'))).toEqual([]));
});

describe.runIf(EN)('英文排版', () => {
  it('没有剩下的中文，也没有全角标点', () => expect(texts.filter((s) => /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/.test(s))).toEqual([]));
  it('引号用弯的；不用破折号、分号、感叹号；不多打空格', () => {
    const prose = texts.filter((s) => s.includes(' ') && !s.startsWith('http'));
    expect(prose.length).toBeGreaterThan(3000);
    expect(prose.filter((s) => /["'—;!]| {2}|^ | $| [,.?]/.test(s))).toEqual([]);
  });
  it('大字和标题都短，小屏上放得下', () => {
    for (const d of ALL) {
      expect(width(d.title), d.title).toBeLessThanOrEqual(26);
      for (const m of d.mistakes) expect(width(m.name), m.name).toBeLessThanOrEqual(30);
      for (const r of d.runs) {
        expect(width(r.focus), r.focus).toBeLessThanOrEqual(30);
        expect(width(r.dose), r.dose).toBeLessThanOrEqual(28);
        expect(width(r.check), r.check).toBeLessThanOrEqual(80);
      }
      for (const b of [...d.beats, ...d.runs.flatMap((r) => r.demo?.beats ?? [])]) expect(width(b[1]), b[1]).toBeLessThanOrEqual(30);
    }
  });
  it('去掉问号，自查的问题还是一句通顺的话：不用 Did、Is 这些开头', () => {
    for (const d of ALL) for (const r of d.runs) expect(r.check).not.toMatch(/^(Did|Do|Does|Is|Are|Was|Were|Can|Could|Has|Have|Had|Will) /);
  });
});
