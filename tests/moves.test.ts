/** 单个动作有没有演对。通用的检查（骨长、脚不滑、两块板不叠）在 engine.test.ts */
import { describe, expect, it } from 'vitest';
import { ALL, beatsOf, drillById, drillMotion, mistakeMotion, runMotion } from '../src/content';
import type { Mistake } from '../src/content/types';
import { SKI } from '../src/engine/body';
import { DEG, dist } from '../src/engine/math';
import { Motion, sampleMotion } from '../src/engine/motion';
import { Channels, SkiPose, footOf, lowerOf, solvePose } from '../src/engine/pose';
import { Hill } from '../src/engine/scene';
import { VIEWS, azOf } from '../src/engine/stage';

const full = (id: string) => drillMotion(drillById(id)!);
const step = (id: string, n: number) => runMotion(drillById(id)!, n - 1);
const pose = (m: Motion, p: number) => solvePose(sampleMotion(m, p));
/** 两块板的中线朝哪，度 */
const facing = (c: Channels) => (c.yawL + c.yawR) / 2 / DEG;
/** 从 a 到 b 取 n+1 个时刻 */
const span = (a: number, b: number, n = 40) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

describe('内脚先倾，第 1 步', () => {
  const m = step('phantom', 1);
  it.each([['L', 0.24, 0.33], ['R', 0.74, 0.83]] as const)('%s 脚：倾的是脚踝，膝盖不动，脚往另一只靴子收', (s, a, b) => {
    const [before, tipped] = [pose(m, a - 0.14), pose(m, (a + b) / 2)];
    const edge = Math.abs(tipped.ski[s].edge) / DEG;
    expect(edge).toBeGreaterThan(8);
    expect(edge).toBeLessThan(12);
    for (const p of span(a - 0.14, b)) expect(Math.abs(pose(m, p).leg[s].knee[0] - before.leg[s].knee[0])).toBeLessThan(0.01);
    const boots = (q: typeof before) => dist(q.leg.L.ankle, q.leg.R.ankle);
    expect(boots(tipped)).toBeLessThan(boots(before) - 0.05);
  });
});

describe('内脚先倾，转弯的时候', () => {
  /** 往左弯里，内侧小腿比外侧多倾多少度 */
  const ahead = (m: Motion, p: number) => (pose(m, p).ski.L.edge - pose(m, p).ski.R.edge) / DEG;
  it.each([['连着滑', full('phantom'), 0.05, 12, 0.25], ['第 2 步', step('phantom', 2), 0.2, 5, 0.44]] as const)('%s：起弯时内侧先倾，到弯中外侧跟上，两条小腿差不多一样斜', (_, m, start, lead, mid) => {
    expect(ahead(m, start)).toBeGreaterThan(lead);
    for (const p of span(mid, mid + 0.15)) {
      expect(ahead(m, p)).toBeGreaterThan(0);
      expect(ahead(m, p)).toBeLessThan(10);
    }
  });
});

describe('鹤弯', () => {
  it.each([['鹤弯', full('stork')], ['抱杖鹤弯', full('stork-bar')], ['抬板头', step('lift-ways', 3)]])('%s：重量先到外脚，再抬内脚；抬起来以后两只靴子收近', (_, m) => {
    // 左弯，外脚是右脚
    const off = span(0, 0.25).find((p) => sampleMotion(m, p).liftL > 0.005)!;
    expect(sampleMotion(m, off).loadR).toBeGreaterThan(0.78);
    expect(sampleMotion(m, 0).liftL).toBe(0);
    const mid = sampleMotion(m, 0.25);
    expect(mid.loadR).toBe(1);
    expect(mid.stance).toBeLessThan(sampleMotion(m, 0).stance - 0.08);
  });
  it.each(['one-foot', 'stork', 'inside-foot', 'stork-bar', 'early-switch', 'one-j'])('%s：板尾只抬一拳多高，板头还点着雪', (id) => {
    const high = (s: SkiPose, along: number) => s.origin[1] + s.frame.fwd[1] * along;
    const top = span(0, 1, 200).flatMap((p) => Object.values(pose(full(id), p).ski)).reduce((a, b) => (high(b, -SKI.back) > high(a, -SKI.back) ? b : a));
    expect(high(top, -SKI.back)).toBeGreaterThan(0.14);
    expect(high(top, -SKI.back)).toBeLessThan(0.18);
    expect(high(top, 0.6)).toBeLessThan(0.03);
  });
  it.each(['stork', 'stork-bar'])('%s 的三步：过了正下方再抬，正对山下时抬，一进弯就抬', (id) => {
    // 左弯前半段板头在右边，角度是负的；到正下方是 0
    const lift = (n: number) => {
      const m = step(id, n);
      const top = Math.max(...span(0, 0.5, 200).map((p) => sampleMotion(m, p).liftL));
      const when = (k: number) => sampleMotion(m, span(0, 0.5, 200).find((p) => sampleMotion(m, p).liftL > top * k)!).yawL / DEG;
      return { off: when(0.05), up: when(0.98) };
    };
    expect(lift(1).off).toBeGreaterThan(5);
    expect(Math.abs((lift(2).off + lift(2).up) / 2)).toBeLessThan(6);
    expect(lift(3).up).toBeLessThan(-15);
  });
  it('错误动作里，内脚抬一下就掉回来', () => {
    const m = mistakeMotion(drillById('stork')!, 0);
    const up = span(0, 0.25).filter((p) => sampleMotion(m, p).liftL > 0.05);
    expect(up.length).toBeGreaterThan(3);
    for (const p of span(0.2, 0.5)) expect(sampleMotion(m, p).liftL).toBeLessThan(0.005);
  });
  it('抱杖鹤弯，胸口和杖一直对着山下', () => {
    for (const m of [full('stork-bar'), ...[1, 2, 3].map((n) => step('stork-bar', n))])
      for (const p of span(0, 1)) expect(Math.abs(sampleMotion(m, p).torsoYaw) / DEG).toBeLessThan(12);
  });
});

describe('内脚点雪', () => {
  /** 左弯弯里，内脚（左脚）每次落在雪上，最多踩了多少重量 */
  const landings = (m: Motion) => {
    const out: number[][] = [];
    let down = false;
    for (const p of span(0.1, 0.4, 300)) {
      const c = sampleMotion(m, p);
      const now = c.liftL < 0.005;
      if (now && !down) out.push([]);
      if (now) out[out.length - 1].push(1 - c.loadR);
      if (c.liftL > 0.03) expect(1 - c.loadR).toBeLessThan(0.02);
      down = now;
    }
    return out.map((x) => Math.max(...x));
  };
  it('做对的时候，落到雪上也不踩', () => {
    for (const x of landings(full('tap'))) expect(x).toBeLessThan(0.02);
  });
  it('点一下，踩一下：每次落地，一半的重量跟过去', () => {
    const x = landings(mistakeMotion(drillById('tap')!, 0));
    expect(x).toHaveLength(2);
    for (const w of x) expect(w).toBeGreaterThan(0.5);
  });
});

describe('标枪弯', () => {
  it.each([['完整动作', full('javelin')], ['第 2 步', step('javelin', 2)]])('%s：板头交叉着的时候，胯和胸口一直比外侧板更朝弯外', (_, m) => {
    // 左弯，外脚是右脚，弯外在右边（负）
    const crossed = span(0, 0.5, 100).filter((p) => sampleMotion(m, p).yawL - sampleMotion(m, p).yawR < -12 * DEG);
    expect(crossed.length).toBeGreaterThan(30);
    for (const p of crossed) {
      const q = pose(m, p);
      for (const f of [q.pelvisFrame.fwd, q.chestFrame.fwd]) expect((Math.atan2(f[0], f[2]) - q.ch.yawR) / DEG).toBeLessThan(-5);
    }
  });
});

describe('一只脚滑', () => {
  it('单脚刻滑：还没换刃，内脚已经整块提起来，重量全在外脚', () => {
    const m = full('one-ski');
    for (const [a, out, inn] of [[0, 'R', 'liftL'], [0.5, 'L', 'liftR']] as const) {
      const over = span(a, a + 0.2, 200).find((p) => (out === 'R' ? 1 : -1) * pose(m, p).ski[out].edge > 0)!;
      expect(sampleMotion(m, over)[inn]).toBeGreaterThan(0.1);
      expect(sampleMotion(m, over).loadR).toBe(out === 'R' ? 1 : 0);
    }
  });
  it('只穿一只板：没穿板的脚一直收在另一条腿旁边', () => {
    for (const m of [full('one-ski-only'), step('one-ski-only', 2)])
      for (const p of span(0, 1)) expect(dist(pose(m, p).leg.L.knee, pose(m, p).leg.R.knee)).toBeLessThan(0.33);
  });
});

describe('跳转：落地就咬住', () => {
  it.each([['完整动作', full('hop-turn')], ['第 2 步', step('hop-turn', 2)], ['第 3 步', step('hop-turn', 3)]])('%s', (_, m) => {
    const ps = span(0, 1, 400);
    const air = ps.map((p) => sampleMotion(m, p).air > 0.001);
    const landings = ps.filter((_, i) => i > 0 && air[i - 1] && !air[i]);
    expect(landings).toHaveLength(2);
    for (const land of landings) {
      // 十分之一秒里停住，下一次起跳前十分之一秒都不溜
      for (const p of span(land + 0.12 / m.T, land + 0.5 - 0.7 / m.T)) {
        const c = sampleMotion(m, p);
        expect(c.speed).toBeLessThan(0.02);
        expect(Math.abs(c.edgeR) / DEG).toBeGreaterThan(18);
        expect(Math.abs(c.edgeR) / DEG).toBeLessThan(26);
      }
    }
  });
});

describe('J 弯，第 3 步', () => {
  const m = step('j-turn', 3);
  it('立刃一直加到快停下，弧线越收越紧', () => {
    const edge = span(0.16, 0.68).map((p) => sampleMotion(m, p).edgeR / DEG);
    edge.slice(1).forEach((e, i) => expect(e).toBeGreaterThanOrEqual(edge[i] - 0.05));
    expect(edge[edge.length - 1]).toBeGreaterThan(28);
    const at = (dir: number) => span(0, 0.9, 300).find((p) => sampleMotion(m, p).dir / DEG > dir)!;
    const radius = (p: number) => {
      const [a, b] = [sampleMotion(m, p - 0.01), sampleMotion(m, p + 0.01)];
      return (sampleMotion(m, p).speed * 0.02 * m.T) / (b.dir - a.dir);
    };
    const r = [12, 30, 50, 70, 90].map((d) => radius(at(d)));
    r.slice(1).forEach((x, i) => expect(x).toBeLessThan(r[i]));
  });
});

/** 每一句字幕，和它管的那一段：[动作，字幕，动画，从，到] */
const captions = (want: (say: string) => boolean) =>
  ALL.flatMap((d) =>
    [null, ...d.runs.flatMap((r, i) => (r.demo ? [i] : []))].flatMap((run) => {
      const beats = beatsOf(d, run);
      const m = run === null ? drillMotion(d) : runMotion(d, run);
      return beats.flatMap(([at, say], i) => (want(say) ? [[`${d.title}${run === null ? '' : `第 ${run + 1} 步`}`, say, m, at, beats[i + 1]?.[0] ?? 1] as const] : []));
    }),
  );

describe('字幕说停，人就真的停', () => {
  // “别停”“中间不停”不算
  it.each(captions((say) => /停/.test(say) && !/别[^，]*停|不停/.test(say)))('%s：%s', (_, _say, m, from, to) => {
    const v = span(from, to - 0.001).map((p) => sampleMotion(m, p).speed);
    const still = v.findIndex((x) => x < 0.05);
    expect(still).toBeGreaterThanOrEqual(0);
    for (const x of v.slice(still)) expect(x).toBeLessThan(0.05);
  });
});

describe('字幕说快说慢，速度就真的变', () => {
  const change = (m: Motion, from: number, to: number) => sampleMotion(m, to - 0.001).speed - sampleMotion(m, from).speed;
  it.each(captions((say) => /慢下来|越来越慢/.test(say)))('%s：%s', (_, _say, m, from, to) => expect(change(m, from, to)).toBeLessThan(-0.15));
  it.each(captions((say) => /让它快|起速/.test(say)))('%s：%s', (_, _say, m, from, to) => expect(change(m, from, to)).toBeGreaterThan(0.15));
});

describe('字幕说过了一根杆，人就正好在雪道边的标志杆旁边', () => {
  it.each(captions((say) => /过了杆|又一根/.test(say)))('%s：%s', (_, _say, m, from) => {
    const nth = sampleMotion(m, from).z / Hill['STAKE_GAP'];
    expect(Math.abs(nth - Math.round(nth))).toBeLessThan(0.02);
  });
});

describe('字幕说踩住山下脚，力就真的在山下脚', () => {
  it.each(captions((say) => /[踩站][^，]*山下脚/.test(say)))('%s：%s', (_, _say, m, from, to) => {
    // 话刚说出来，重量可以还在路上
    for (const c of span(from + (to - from) / 4, to - 0.001).map((p) => sampleMotion(m, p))) {
      // 板头朝左横着，山下的是右脚
      expect(Math.sin(c.yawL) > 0 ? c.loadR : 1 - c.loadR).toBeGreaterThan(0.65);
    }
  });
});

describe('字幕说弯下去、弯腿吃力，人正好最低', () => {
  it.each([['点杖小弯', 'short-turn', null], ['点杖小弯第 1 步', 'short-turn', 0], ['横滑接小弯第 3 步', 'slip-turn', 2], ['跳换弯', 'leapers', null], ['跳换弯第 3 步', 'leapers', 2]] as const)('%s', (_, id, run) => {
    const d = drillById(id)!;
    const m = run === null ? drillMotion(d) : runMotion(d, run);
    const ps = span(0, 0.5, 200);
    const heights = ps.map((p) => pose(m, p).head[1]);
    const low = ps[heights.indexOf(Math.min(...heights))];
    const now = beatsOf(d, run).filter(([at]) => at <= low);
    expect(now[now.length - 1][1]).toMatch(/弯腿吃力|弯下去/);
  });
});

describe('错只出在文字说的那几个弯', () => {
  const most = (m: Motion, a: number, b: number, f: (c: ReturnType<typeof sampleMotion>) => number) => Math.max(...span(a, b, 80).map((p) => Math.abs(f(sampleMotion(m, p))) / DEG));
  const skid = (m: Motion, a: number, b: number) => most(m, a, b, (c) => (c.yawL + c.yawR) / 2 - c.dir);
  const twist = (m: Motion, a: number, b: number) => most(m, a, b, (c) => c.torsoYaw);
  it('沙漏弯：大弯还是圆的，收小以后才甩板尾', () => {
    const m = mistakeMotion(drillById('hourglass')!, 0);
    expect(skid(m, 0, 0.3)).toBeLessThan(18);
    expect(skid(m, 0.6, 0.7)).toBeGreaterThan(38);
  });
  it('换道弯：前一条道里好好的，换过去才甩板尾', () => {
    const m = mistakeMotion(drillById('lane-change')!, 1);
    expect(skid(m, 0.12, 0.4)).toBeLessThan(24);
    expect(skid(m, 0.62, 0.9)).toBeGreaterThan(38);
  });
  it('换道弯：斜着换道的时候，肩膀先转过去；小弯里胸口还朝着山下', () => {
    const m = mistakeMotion(drillById('lane-change')!, 0);
    for (const a of [0, 0.5]) expect(twist(m, a + 0.02, a + 0.08)).toBeGreaterThan(40);
    for (const a of [0.25, 0.75]) expect(twist(m, a, a + 0.1)).toBeLessThan(12);
  });
});

describe('错误动作的下场，和文字说的一样', () => {
  const bad = (id: string, n: number) => mistakeMotion(drillById(id)!, n - 1);
  const v = (m: Motion, p: number) => sampleMotion(m, p).speed;
  it('坐着刹车：八字推开了，一直没慢下来', () => {
    const m = bad('wedge-stop', 1);
    expect(v(m, 0.99)).toBeGreaterThan(v(m, 0));
  });
  it.each([['犁式转弯，往弯里倒', 'wedge-turn'], ['飞机手犁式弯，翅膀往弯里倾', 'airplane'], ['手扶膝转弯，按错了边', 'wedge-knees']])('%s：人歪进弯里，板子还是朝着山下', (_, id) => {
    const m = bad(id, 1);
    for (const p of span(0, 1)) expect(Math.abs(sampleMotion(m, p).dir) / DEG).toBeLessThan(12);
    // 往左转的时候，重量在左脚
    expect(sampleMotion(m, 0.25).loadR).toBeLessThan(0.3);
  });
  it('犁式转弯后坐：两只脚照样轮流踩，板子几乎不拐', () => {
    const cs = span(0, 1, 100).map((p) => sampleMotion(bad('wedge-turn', 3), p));
    expect(Math.max(...cs.map((c) => c.loadR))).toBeGreaterThan(0.75);
    expect(Math.min(...cs.map((c) => c.loadR))).toBeLessThan(0.25);
    for (const c of cs) expect(Math.abs(c.dir) / DEG).toBeLessThan(20);
  });
  it('按错了边：手按着里侧的膝盖，外侧的手悬着', () => {
    const q = pose(bad('wedge-knees', 1), 0.25);
    expect(dist(q.arm.L.hand, q.leg.L.knee) + 0.1).toBeLessThan(dist(q.arm.R.hand, q.leg.R.knee));
  });
  it('八字越推越大：板尾越开越大，走着走着就刹住了', () => {
    const m = bad('wedge-wiggle', 2);
    const open = (p: number) => (sampleMotion(m, p).yawR - sampleMotion(m, p).yawL) / 2 / DEG;
    const slow = span(0, 1, 200).reduce((a, b) => (v(m, b) < v(m, a) ? b : a));
    expect(v(m, slow)).toBeLessThan(0.4);
    expect(v(m, slow)).toBeLessThan(v(m, 0.1) / 6);
    expect(open(slow)).toBeGreaterThan(open(0.05) * 2);
  });
  it('平行式中弯后坐：从弯中到弯尾，越滑越快', () => {
    const m = bad('parallel', 3);
    for (const a of [0.25, 0.75]) expect(v(m, a + 0.15)).toBeGreaterThan(v(m, a) + 1);
  });
  it.each([['屈腿换弯', 'retraction', 1], ['小弯刻滑', 'short-carve', 2]])('%s，站起来换弯：每次换弯，板子都飘离雪面几厘米，再落回来', (_, id, n) => {
    const m = bad(id, n);
    const air = (from: number, to: number) => Math.max(...span(from, to, 100).map((p) => sampleMotion(m, p).air));
    for (const a of [0, 0.5]) {
      expect(air(a - 0.05, a + 0.1)).toBeGreaterThan(0.05);
      expect(air(a - 0.05, a + 0.1)).toBeLessThan(0.1);
      expect(air(a + 0.1, a + 0.4)).toBe(0);
    }
  });
  it('变向横滑降，上身跟着转：板头转到一半，停在半路大半秒，才拧过去', () => {
    const stuck = (m: Motion) => (span(0, 0.5, 200).filter((p) => Math.abs(facing(sampleMotion(m, p))) < 60 && Math.abs(facing(sampleMotion(m, p + 0.0025)) - facing(sampleMotion(m, p))) < 0.7).length * m.T) / 400;
    expect(stuck(bad('pivot-slip', 1))).toBeGreaterThan(0.6);
    expect(stuck(full('pivot-slip'))).toBeLessThan(0.2);
  });
  it('犁式花环，硬拽山上脚：指着的一直是山上脚', () => {
    // 往左横穿，山上脚是左脚
    const { part } = drillById('garland')!.mistakes[0];
    for (const p of span(0, 0.999)) expect(footOf(pose(bad('garland', 1), p), part!)).toBe('L');
  });
  it('腿绷着：两只脚几乎搓不开', () => {
    const apart = (m: Motion) => Math.max(...span(0, 1, 200).map((p) => Math.abs(sampleMotion(m, p).leadL - sampleMotion(m, p).leadR)));
    expect(apart(bad('shuffle', 2))).toBeLessThan(apart(full('shuffle')) * 0.4);
  });
});

describe('“看起来”写了什么下场，小人就演出什么下场', () => {
  /** 这样写的错误动作：[写的话, 对的, 错的] */
  const says = (re: RegExp, words: (k: Mistake) => string = (k) => k.looks) =>
    ALL.flatMap((d) => d.mistakes.flatMap((k, i) => (re.test(words(k)) ? [[`${d.title}：${words(k)}`, drillMotion(d), mistakeMotion(d, i)] as const] : [])));
  const all = (m: Motion) => span(0, 0.999, 400).map((p) => sampleMotion(m, p));
  const reach = (m: Motion, f: (c: Channels) => number) => Math.max(...all(m).map(f)) - Math.min(...all(m).map(f));
  const top = (m: Motion) => Math.max(...all(m).map((c) => c.speed));
  /** 滑起来以后第几秒停住，一直没停就是无穷 */
  const halt = (m: Motion) => {
    const cs = all(m);
    const going = cs.findIndex((c) => c.speed > 1);
    const i = cs.findIndex((c, k) => k > going && c.speed < 0.4);
    return i < 0 ? Infinity : (i / 400) * m.T;
  };
  it.each(says(/横着刹住|就刹住|就停了/))('%s｜停得比对的早', (_, right, wrong) => expect(halt(wrong)).toBeLessThan(halt(right) - 0.5));
  it.each(says(/慢不下来|一路往下溜|滑过了头/))('%s｜对的停住了，它还在滑', (_, right, wrong) => {
    expect(sampleMotion(right, 0.99).speed).toBeLessThan(0.05);
    expect(sampleMotion(wrong, 0.99).speed).toBeGreaterThan(1);
  });
  it.each(says(/每个弯都是一次急停/))('%s｜左右两个弯，速度都掉一大半', (_, _right, wrong) => {
    for (const a of [0, 0.5]) expect(Math.min(...span(a, a + 0.5).map((p) => sampleMotion(wrong, p).speed))).toBeLessThan(top(wrong) / 2);
  });
  it.each(says(/越滑越快/))('%s｜比对的快得多', (_, right, wrong) => expect(top(wrong)).toBeGreaterThan(top(right) + 1));
  it.each(says(/都不转|不肯转|直着走|转到一半就停/))('%s｜板头转过的角度，不到对的一半', (_, right, wrong) => expect(reach(wrong, facing)).toBeLessThan(reach(right, facing) / 2));
  it.each(says(/变成直滑/))('%s｜板头几乎指着正下方', (_, right, wrong) => {
    const low = (m: Motion) => Math.min(...all(m).map((c) => Math.abs(facing(c))));
    expect(low(wrong)).toBeLessThan(20);
    expect(low(right)).toBeGreaterThan(60);
  });
  it.each(says(/弯越滑越大|弯越拉越长/))('%s｜弯又宽又长', (_, right, wrong) => {
    for (const f of [(c: Channels) => c.x, (c: Channels) => c.z]) expect(reach(wrong, f)).toBeGreaterThan(reach(right, f) * 1.2);
  });
  it.each(says(/往[前后下](滑走|溜)|滑开了/))('%s｜走的路和对的不一样', (_, right, wrong) => {
    // 一直往前算十秒：原地踏步的，一圈只差一点
    const at = (m: Motion) => sampleMotion(m, m.loop === 'cycle' ? 10 / m.T : 0.999);
    expect(Math.hypot(at(wrong).x - at(right).x, at(wrong).z - at(right).z)).toBeGreaterThan(1);
  });
  // 倾得最厉害的那一刻，内脚是弯里的那只
  it.each([...says(/重量[^，。]*内脚|内脚反而踩实/), ...says(/重心没有在外脚上|重心落在两脚中间/, (k) => k.why)])('%s｜弯中内脚过半', (_, _right, wrong) => {
    const mid = all(wrong).reduce((a, b) => (Math.abs(b.lean) > Math.abs(a.lean) ? b : a));
    expect(mid.lean > 0 ? 1 - mid.loadR : mid.loadR).toBeGreaterThan(0.5);
  });
  it.each(says(/重量[^，。]*山上脚|山下那块板没有重量/))('%s｜后半段山上脚过半', (_, _right, wrong) => {
    for (const p of span(0.5, 0.95)) expect(lowerOf(pose(wrong, p)) === 'R' ? 1 - sampleMotion(wrong, p).loadR : sampleMotion(wrong, p).loadR).toBeGreaterThan(0.5);
  });
  it.each(says(/踩平|放平了|平贴/, (k) => `${k.name}，${k.looks}`))('%s｜后半段踩着的那块板真的是平的', (_, right, wrong) => {
    const edge = (m: Motion) => Math.max(...span(0.5, 0.95).map((p) => pose(m, p)).map((q) => Math.abs(q.ski[q.ch.loadR > 0.5 ? 'R' : 'L'].edge) / DEG));
    expect(edge(wrong)).toBeLessThan(5);
    expect(edge(right)).toBeGreaterThan(10);
  });
  // 顺着板子看，人往哪边倒一眼就看出来；从板子旁边看，倒的方向正好顺着镜头，等于没倒
  it.each(ALL.flatMap((d) => d.mistakes.flatMap((k, i) => (/往山上[靠倒歪躲]|靠山|山里|贴着山|靠在山上/.test(k.name + k.looks) ? [[`${d.title}：${k.name}`, k, drillMotion(d), mistakeMotion(d, i)] as const] : []))))('%s｜镜头看得出人往山上倒', (_, k, right, wrong) => {
    const { face } = k.reroute ? wrong : right;
    const most = Math.max(...all(wrong).map((c) => Math.abs(c.torsoLean)));
    const seen = all(wrong).filter((c) => Math.abs(c.torsoLean) > most * 0.9).map((c) => Math.abs(Math.cos((facing(c) - azOf(VIEWS[k.view], face, c.dir)) * DEG)));
    expect(seen.reduce((a, b) => a + b) / seen.length).toBeGreaterThan(0.75);
  });
});

describe('放着不管，播多久都还在雪道上', () => {
  const cycles = ALL.flatMap((d) => [
    [d.title, drillMotion(d)] as const,
    ...d.runs.map((_, i) => [`${d.title}第 ${i + 1} 步`, runMotion(d, i)] as const),
    ...d.mistakes.map((k, i) => [`${d.title}，${k.name}`, mistakeMotion(d, i)] as const),
  ]).filter(([, m]) => m.loop === 'cycle');
  // 左右弯不一样大的，每圈往旁边偏一点，雪道跟着斜过去就行。横着滑个不停的，树和标志杆跟不上，要改成滑一段再重来
  it.each(cycles)('%s：每一圈往旁边偏的，不到往山下滑的四分之一', (_, m) => {
    expect(Math.abs(m.drift[0])).toBeLessThan(Math.max(0.25, Math.abs(m.drift[1]) / 4));
  });
  it('沙漏弯滑十圈，离雪道中线还是第一圈那么远', () => {
    const m = step('hourglass', 1);
    const off = (u: number) => sampleMotion(m, u).x - Hill.laneOf(m) * sampleMotion(m, u).z;
    expect(Math.abs(m.drift[0])).toBeGreaterThan(3);
    for (const p of span(0, 0.999)) expect(off(p + 9)).toBeCloseTo(off(p), 5);
  });
  it('点杖换弯第 1 步：一趟点三下，杖尖每一下都点在雪上', () => {
    const m = step('pole-plant', 1);
    const down = span(0, 1, 660).map((p) => pose(m, p).arm.L.poleTip[1] < 0.005);
    expect(down.filter((x, i) => x && !down[i - 1]).length).toBe(3);
  });
});

describe('斜滑降里踏步', () => {
  it.each([['斜滑降踏步', full('traverse-step')], ['斜滑降踏步第 1 步', step('traverse-step', 1)], ['跨步进弯第 2 步', step('skate-arc', 2)]])('%s：踏之前、踏完以后，人都踩在山下脚上', (_, m) => {
    // 往左横穿，山下脚是右脚
    for (const p of [...span(0, 0.04, 4), ...span(0.86, 1, 10)]) {
      expect(sampleMotion(m, p).loadR).toBeGreaterThan(0.7);
      expect(sampleMotion(m, p).bias).toBeGreaterThan(0.6);
    }
  });
});

it('千步弯第 2 步：一个弯正好踏六步，两只脚轮流，步子不大', () => {
  const m = step('thousand-steps', 2);
  const up = span(0, 0.5, 400).map((p) => sampleMotion(m, p));
  const feet = up.map((c) => (c.liftL > 0.03 ? 'L' : c.liftR > 0.03 ? 'R' : ''));
  expect(feet.filter((f, i) => f && f !== feet[i - 1]).join('')).toBe('LRLRLR');
  expect(Math.max(...up.map((c) => Math.max(c.liftL, c.liftR)))).toBeLessThan(0.15);
});

describe('急停的头两步', () => {
  const [slow, hold] = [0, 1].map((i) => runMotion(drillById('hockey-stop')!, i));
  const stop = (m: Motion) => span(0, 1, 200).find((p) => p > 0.4 && sampleMotion(m, p).speed < 0.01)!;
  it('第 1 步慢得多，板子横过来以后先溜一小段，再立刃', () => {
    expect(Math.max(...span(0, 1, 100).map((p) => sampleMotion(slow, p).speed))).toBeLessThan(2.6);
    const across = span(0, 1, 200).find((p) => sampleMotion(slow, p).yawR > 70 * DEG)!;
    for (const p of span(across, across + 0.1)) expect(sampleMotion(slow, p).edgeR / DEG).toBeLessThan(8);
    expect(sampleMotion(slow, across + 0.1).speed).toBeGreaterThan(1.8);
  });
  it('第 2 步停住以后站满三秒，低头看，胸口还朝着山下', () => {
    expect((1 - stop(hold)) * hold.T).toBeGreaterThan(3);
    const q = sampleMotion(hold, 0.8);
    expect(q.nod / DEG).toBeGreaterThan(30);
    expect(q.torsoYaw / DEG).toBeLessThan(20);
  });
});

describe('板子打开多大', () => {
  it('葫芦步最宽跟肩差不多', () => {
    for (const m of [full('swizzle'), step('swizzle', 1)]) {
      const wide = Math.max(...span(0, 1).map((p) => dist(pose(m, p).leg.L.ankle, pose(m, p).leg.R.ankle)));
      expect(wide).toBeGreaterThan(0.42);
      expect(wide).toBeLessThan(0.58);
    }
  });
  it('螃蟹步：站实的那块板朝哪，人就往哪走', () => {
    for (const [m, p] of [[full('crab'), 0.2], [full('crab'), 0.7], [step('crab', 1), 0.5], [step('crab', 3), 0.16]] as const) {
      const c = sampleMotion(m, p);
      expect(Math.abs((c.loadR > 0.5 ? c.yawR : c.yawL) - c.dir) / DEG).toBeLessThan(2);
    }
  });
});
