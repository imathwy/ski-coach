/** 教练念的话和合成好的声音：句数对得上、字没改过、文件没坏；轮着念的顺序和放不出来时的退路 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL } from '../src/content';
import { SAY, linesOf } from '../src/content/voice';
import FILES from '../src/content/voice-files.json';
import { EN, t } from '../src/lang';
import ALL_MADE from '../tools/voice/made.json';
import ALL_VOICE from '../tools/voice/voice.json';

const device = vi.hoisted(() => ({ play: vi.fn(async (_: string) => {}), speak: vi.fn((_: string) => {}), hush: vi.fn(() => {}) }));
vi.mock('../src/session/device', () => device);

/** 这种语言的声音 */
const VOICE = { model: ALL_VOICE.model, ...ALL_VOICE[t('zh', 'en')] };
const MADE = (ALL_MADE as Record<string, Record<string, Record<string, string[]>>>)[t('zh', 'en')];
const SOUND = t('public/voice', 'public/en/voice');
const WHO = ['f', 'm'] as const;
const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex');
const mp3 = (who: string, id: string) => readFileSync(`${SOUND}/${who}/${id}.mp3`);
/** 每一帧 24 毫秒，40 kbps 的声音正好 120 字节 */
const FRAME = 120;

describe('教练念的话', () => {
  it('每个练习都有，每一步三句', () => {
    expect(Object.keys(SAY).sort()).toEqual(ALL.map((d) => d.id).sort());
    for (const d of ALL) expect(SAY[d.id].steps.length, d.id).toBe(d.runs.length);
  });

  it(t('念得出来：只有汉字和停顿，一句不超过 34 个字', '念得出来：只有字母和停顿，一句不超过 130 个字母'), () => {
    for (const d of ALL)
      for (const s of linesOf(d.id)) {
        expect(s, d.id).toMatch(t(/^[一-龥][一-龥，、。？]*[。？]$/, /^[A-Z][A-Za-z ,.?']*[.?]$/));
        expect(s.length, s).toBeLessThanOrEqual(t(34, 130));
      }
  });
});

describe('合成好的声音', () => {
  // 改了字没重新合成，念的还是老话。照 tools/voice/README.md 重做
  it('每一句都是照现在的字做的', () => {
    const tone = (i: number) => (i < 2 ? (['ask', 'nudge'] as const)[i] : (['ask', 'nudge', 'help'] as const)[(i - 2) % 3]);
    for (const who of WHO)
      for (const d of ALL) {
        const want = linesOf(d.id).map((s, i) => sha([VOICE.model, VOICE.voices[who].speaker, VOICE.tones[tone(i)], s].join('|')).slice(0, 16));
        expect(MADE[who][d.id], `${who} ${d.id}`).toEqual(want);
      }
  });

  it('文件都在，没有多的，每一句都是一段完整的 MP3，念得不拖也不赶', () => {
    for (const who of WHO) {
      const [word, comma, stop, base] = VOICE.voices[who].pace!;
      const files = (FILES as Record<string, Record<string, { v: string; cut: number[] }>>)[who];
      expect(readdirSync(`${SOUND}/${who}`).sort()).toEqual(ALL.map((d) => `${d.id}.mp3`).sort());
      for (const d of ALL) {
        const bytes = mp3(who, d.id);
        const { v, cut } = files[d.id];
        const lines = linesOf(d.id);
        expect(v, d.id).toBe(sha(bytes).slice(0, 8));
        expect(cut.length, d.id).toBe(lines.length);
        expect(cut.reduce((a, b) => a + b, 0), d.id).toBe(bytes.length);
        let at = 0;
        for (const [i, n] of cut.entries()) {
          expect(n % FRAME, lines[i]).toBe(0);
          for (let k = at; k < at + n; k += FRAME) if (bytes.readUInt32BE(k) >>> 8 !== 0xfff354) throw new Error(`${who} ${d.id} 第 ${i + 1} 句坏了`);
          at += n;
          // 开头垫的四分之一秒静音不算。和这个声音平时的语速比
          const sec = (n / FRAME) * 0.024 - 0.25;
          const count = (r: RegExp) => lines[i].match(r)?.length ?? 0;
          const want = count(/[一-龥A-Za-z]/g) * word + count(/[，、,]/g) * comma + (count(/[。？.?]/g) - 1) * stop + base;
          expect(sec / want, `${who} ${lines[i]}`).toBeGreaterThan(0.6);
          // 数拍子的句子，一拍一停，本来就慢
          expect(sec / want, `${who} ${lines[i]}`).toBeLessThan(/一[，、]?二|one, two/i.test(lines[i]) ? 1.8 : 1.6);
        }
      }
    }
  });
});

it('不同的话，不会用上同一段声音', () => {
  const said = new Map<string, string>();
  for (const who of WHO)
    for (const d of ALL) {
      const bytes = mp3(who, d.id);
      let at = 0;
      FILES[who][d.id as keyof typeof FILES.f].cut.forEach((n, i) => {
        const name = `${who} ${linesOf(d.id)[i]}`;
        const sound = sha(bytes.subarray(at, (at += n)));
        // 几句字一样的，只差口气，可以不同；字不同就不能相同
        expect(said.get(sound) ?? name).toBe(name);
        said.set(sound, name);
      });
    }
});

// 轮着念的办法两种语言一样，查一次就够
describe.skipIf(EN)('滑的时候轮着念', () => {
  const blob = (n: number) => new Blob([new Uint8Array(n)]);
  const cradle = FILES.f.cradle;
  const size = cradle.cut.reduce((a, b) => a + b, 0);
  let load: ReturnType<typeof vi.fn>;
  let voice: typeof import('../src/session/voice');

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    for (const f of Object.values(device)) f.mockReset();
    device.play.mockResolvedValue();
    let n = 0;
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: () => `blob:${n++}` }));
    vi.stubGlobal('fetch', (load = vi.fn(async () => ({ ok: true, blob: async () => blob(size) }))));
    voice = await import('../src/session/voice');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const played = () => device.play.mock.calls.map(([u]) => u);
  const mute = vi.fn();

  it('热身念整个动作的两句，练某一步念那一步的三句，要紧的先念', () => {
    expect(voice.turns(null)).toEqual([0, 1]);
    expect(voice.turns(0)).toEqual([2, 3, 4]);
    expect(voice.turns(2, 1)).toEqual([9, 10, 8]);
    expect(voice.turns(2, 2)).toEqual([10, 8, 9]);
  });

  it('一出发就念，以后每 20 秒换一句，停下就不念了', async () => {
    const stop = voice.coach('f', 'cradle', voice.turns(1), mute);
    await vi.advanceTimersByTimeAsync(10);
    expect(played()).toEqual(['blob:5']);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(played()).toEqual(['blob:5', 'blob:6', 'blob:7', 'blob:5']);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0][0]).toMatch(new RegExp(`/voice/f/cradle\\.mp3\\?${cradle.v}$`));
    stop();
    expect(device.hush).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(played()).toHaveLength(4);
    expect(device.speak).not.toHaveBeenCalled();
  });

  it('没下完整、没信号：先用手机自己的声音念同一句，下到了再换回来', async () => {
    load.mockResolvedValueOnce({ ok: true, blob: async () => blob(size - 1) });
    load.mockRejectedValueOnce(new Error('没信号'));
    voice.coach('f', 'cradle', voice.turns(1), mute);
    await vi.advanceTimersByTimeAsync(10);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(device.speak.mock.calls.flat()).toEqual(linesOf('cradle').slice(5, 7));
    expect(played()).toEqual([]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(played()).toEqual(['blob:7']);
  });

  it('网慢：等 4 秒，还没到就先用手机自己的声音', async () => {
    load.mockImplementation(() => new Promise(() => {}));
    const stop = voice.coach('m', 'cradle', voice.turns(null), mute);
    await vi.advanceTimersByTimeAsync(3900);
    expect(device.speak).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(device.speak.mock.calls.flat()).toEqual(linesOf('cradle').slice(0, 1));
    // 等的时候停下来，就不念了
    await vi.advanceTimersByTimeAsync(17_000);
    stop();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(device.speak).toHaveBeenCalledTimes(1);
  });

  it('放不出来才换手机的声音；被下一句打断不算', async () => {
    device.play.mockRejectedValueOnce(Object.assign(new Error(), { name: 'AbortError' })).mockRejectedValueOnce(Object.assign(new Error(), { name: 'NotSupportedError' }));
    voice.coach('f', 'cradle', voice.turns(null), mute);
    await vi.advanceTimersByTimeAsync(10);
    expect(device.speak).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(device.speak.mock.calls.flat()).toEqual(linesOf('cradle').slice(1, 2));
  });

  it('手机不让自己出声：告诉页面，不去换手机的声音，它也一样出不来', async () => {
    device.play.mockRejectedValueOnce(Object.assign(new Error(), { name: 'NotAllowedError' }));
    mute.mockReset();
    const stop = voice.coach('f', 'cradle', voice.turns(null), mute);
    await vi.advanceTimersByTimeAsync(10);
    expect(mute).toHaveBeenCalledTimes(1);
    expect(device.speak).not.toHaveBeenCalled();
    stop();
    // 没信号，声音也没存过：手机自己的声音同样要先点一下
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false } });
    load.mockRejectedValue(new Error('没信号'));
    voice.coach('f', 'stork', voice.turns(null), mute)();
    const again = voice.coach('f', 'stork', voice.turns(null), mute);
    await vi.advanceTimersByTimeAsync(10);
    expect(mute).toHaveBeenCalledTimes(2);
    expect(device.speak).not.toHaveBeenCalled();
    again();
  });

  it('趁有信号先存：一个接一个，缺一个不耽误后面的', async () => {
    const [a, b] = [FILES.m.glide, FILES.m.stork].map((x) => x.cut.reduce((p, q) => p + q, 0));
    load.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true, blob: async () => blob(b) }).mockResolvedValueOnce({ ok: true, blob: async () => blob(a) });
    await voice.stock('m', ['glide', 'stork', 'glide', 'stork']);
    expect(load.mock.calls.map(([u]) => u.replace(/\?.*/, '').split('/').pop())).toEqual(['glide.mp3', 'stork.mp3', 'glide.mp3']);
  });
});
