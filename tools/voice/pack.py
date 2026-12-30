"""把一句句的声音收拾好，装成网站用的文件。

每个练习一个 MP3，里面一句接一句，每句自己就是一段完整的 MP3，网页按长度切开来放。没改过的句子原样留着。
写三样东西：public/voice/ 里的声音，src/content/voice-files.json（每句多长），tools/voice/made.json（每句的指纹）。
英文版的前两样在 public/en/voice/ 和 src/en/content/voice-files.json。
"""
import hashlib, json, os
from concurrent.futures import ProcessPoolExecutor

import lameenc
import numpy as np
import pyloudnorm
import soundfile as sf
from scipy.signal import butter, sosfilt

from lines import HERE, LANGS, VOICE, drills, key, made, tone

ROOT = os.path.dirname(os.path.dirname(HERE))
SOUND = {'zh': f'{ROOT}/public/voice', 'en': f'{ROOT}/public/en/voice'}
FILES = {'zh': f'{ROOT}/src/content/voice-files.json', 'en': f'{ROOT}/src/en/content/voice-files.json'}
RATE = 24000
STEP = RATE // 100  # 一格 10 毫秒
LEAD = 0.25  # 开头垫一点静音：蓝牙耳机刚醒过来时，会吃掉头几个字
LOUD = -15.0  # 平均响度（LUFS）。雪场上吵，比一般播客响一点
PEAK = 0.89  # 最响不超过这里（-1 dB）


def tidy(x):
    """去掉头尾的静音，把句子中间停得太久的地方收短一些：停得久了，听着一顿一顿的"""
    n = len(x) // STEP
    x = x[: n * STEP]
    db = 20 * np.log10(np.sqrt((x.reshape(n, STEP) ** 2).mean(1)) + 1e-9)
    loud = np.flatnonzero(db > max(db.max() - 38, -62))
    a, b = max(0, loud[0] - 4), min(n, loud[-1] + 11)
    out, at = [], a
    for p, q in zip(loud[:-1], loud[1:]):
        gap = q - p - 1
        want = int(30 + (gap - 30) * 0.35)
        if gap > 30 and want < gap:
            cut = p + 1 + want * 6 // 10
            out.append(x[at * STEP : cut * STEP])
            at = cut + gap - want
    out.append(x[at * STEP : b * STEP])
    y = out[0]
    for piece in out[1:]:  # 接缝处交叠 10 毫秒，免得有“嗒”的一声
        w = np.linspace(0, 1, STEP, dtype=np.float32)
        y = np.concatenate([y[:-STEP], y[-STEP:] * (1 - w) + piece[:STEP] * w, piece[STEP:]])
    fade = np.linspace(0, 1, STEP, dtype=np.float32)
    y[:STEP] *= fade
    y[-STEP:] *= fade[::-1]
    return y


def level(x):
    """调到一样响，再压住太高的尖峰"""
    x = sosfilt(butter(2, 80, 'high', fs=RATE, output='sos'), x)
    x = x * 10 ** ((LOUD - pyloudnorm.Meter(RATE).integrated_loudness(x)) / 20)
    need = np.minimum(1, PEAK / np.maximum(np.abs(x), 1e-9))
    hold = RATE // 200  # 提前 5 毫秒压下去，过 5 毫秒再松开
    pad = np.pad(need, hold, constant_values=1)
    low = np.lib.stride_tricks.sliding_window_view(pad, 2 * hold + 1).min(1)
    soft = np.convolve(np.pad(low, hold, mode='edge'), np.hanning(2 * hold + 3)[1:-1] / np.hanning(2 * hold + 3)[1:-1].sum(), 'valid')
    return np.clip(x * soft, -PEAK, PEAK)


def mp3(x):
    e = lameenc.Encoder()
    e.set_channels(1)
    e.set_in_sample_rate(RATE)
    e.set_bit_rate(40)
    e.set_quality(2)
    e.silence()
    return bytes(e.encode((np.concatenate([np.zeros(int(LEAD * RATE)), x]) * 32767).astype('<i2').tobytes()) + e.flush())


def kept():
    """已经做好的句子：{指纹: 那一段 MP3}"""
    out, keys = {}, made()
    for lang in LANGS:
        cuts = json.load(open(FILES[lang])) if os.path.exists(FILES[lang]) else {}
        for who, files in cuts.items():
            for id, d in files.items():
                if id not in keys[lang][who]:
                    continue
                with open(f'{SOUND[lang]}/{who}/{id}.mp3', 'rb') as f:
                    out.update((k, f.read(n)) for k, n in zip(keys[lang][who][id], d['cut']))
    return out


def clip(k):
    x, sr = sf.read(f'.work/voice/wav/{k}.wav', dtype='float32')
    assert sr == RATE, sr
    return mp3(level(tidy(x)))


def main():
    keys = {lang: {who: {d['id']: [key(lang, who, text, tone(i)) for i, text in enumerate(d['lines'])] for d in drills(lang)} for who in VOICE[lang]['voices']} for lang in LANGS}
    have, total = kept(), 0
    new = sorted({k for voices in keys.values() for ids in voices.values() for line in ids.values() for k in line} - have.keys())
    with ProcessPoolExecutor(min(8, len(os.sched_getaffinity(0)))) as pool:
        have.update(zip(new, pool.map(clip, new, chunksize=8)))
    for lang, voices in keys.items():
        cuts = {}
        for who, ids in voices.items():
            cuts[who] = {}
            os.makedirs(f'{SOUND[lang]}/{who}', exist_ok=True)
            for id, line in ids.items():
                whole = b''.join(have[k] for k in line)
                with open(f'{SOUND[lang]}/{who}/{id}.mp3', 'wb') as f:
                    f.write(whole)
                total += len(whole)
                cuts[who][id] = {'v': hashlib.sha256(whole).hexdigest()[:8], 'cut': [len(have[k]) for k in line]}
        with open(FILES[lang], 'w') as f:
            json.dump(cuts, f, separators=(',', ':'))
    with open(f'{HERE}/made.json', 'w') as f:
        f.write(json.dumps(keys, indent=1).replace('\n    ', ' ').replace('\n   ]', ' ]') + '\n')
    print(f'新做 {len(new)} 句，一共 {total / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
