"""把教练的话合成声音。用法见同目录的 README.md。

可以同时开几份，各做各的：python make.py --lang zh --who f --part 0/4
每句存成 .work/voice/wav/<这句话的指纹>.wav，已经有的跳过，所以断了能接着来。
同一句话每次念出来快慢都不一样，拖沓的、赶的听着就僵：不匀就再念一遍，最多五遍，留最匀的。
"""
import argparse, os, time

import soundfile as sf
import torch

from lines import LANGS, VOICE, jobs, off

# 比平时快两成、慢两成半以内，就算匀
EVEN = 0.22


class Packed(torch.nn.Module):
    """权重先排成处理器喜欢的格式再乘。结果一样，快几倍"""

    def __init__(self, lin, batch):
        super().__init__()
        self.w, self.bias = torch.ops.mkldnn._reorder_linear_weight(lin.weight.data, batch), lin.bias
        self.weight = torch.nn.Parameter(torch.empty(0, dtype=lin.weight.dtype), requires_grad=False)  # 原来那份不留，省一半内存

    def forward(self, x):
        return torch.ops.mkldnn._linear_pointwise(x, self.w, self.bias, 'none', [], '')


def pack(root, batch):
    for m in list(root.modules()):
        for name, c in list(m.named_children()):
            if type(c) is torch.nn.Linear:
                setattr(m, name, Packed(c, batch))


def few(codec, n=3):
    """一次只把三句变成声音。十二句一起变，不会算半精度的机器要 18 GB 内存，GitHub 的机器只有 16 GB"""
    whole = codec.decode

    def decode(codes):
        done = [whole(codes[i : i + n]) for i in range(0, len(codes), n)]
        return [w for wavs, _ in done for w in wavs], done[0][1]

    codec.decode = decode


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--model', required=True, help='模型所在的目录')
    a.add_argument('--lang', choices=LANGS, required=True)
    a.add_argument('--who', choices=['f', 'm'], required=True)
    a.add_argument('--part', default='0/1')
    a.add_argument('--threads', type=int, default=len(os.sched_getaffinity(0)))
    a.add_argument('--batch', type=int, default=12)
    a = a.parse_args()
    torch.set_num_threads(a.threads)
    torch.set_grad_enabled(False)

    out = '.work/voice/wav'
    os.makedirs(out, exist_ok=True)
    no, of = map(int, a.part.split('/'))
    v = VOICE[a.lang]
    todo = [j for j in jobs(a.lang, a.who) if not os.path.exists(f'{out}/{j[0]}.wav')]
    groups = [todo[i : i + a.batch] for i in range(0, len(todo), a.batch)][no::of]
    print(f'第 {no + 1} 份：{sum(map(len, groups))} 句，{len(groups)} 批', flush=True)
    if not groups:
        return
    from qwen_tts import Qwen3TTSModel

    # 不是每种处理器都会算半精度的数，不会的用它反而慢
    half = any(f in open('/proc/cpuinfo').read() for f in ('avx512_bf16', 'amx_bf16'))
    model = Qwen3TTSModel.from_pretrained(a.model, device_map='cpu', dtype=torch.bfloat16 if half else torch.float32, attn_implementation='sdpa')
    pack(model.model.talker, a.batch)
    few(model.model.speech_tokenizer)
    print('模型装好，' + ('半精度' if half else '单精度'), f'{a.threads} 个线程', flush=True)
    for n, group in enumerate(groups):
        left, best, start = list(group), {}, time.time()
        for turn in range(5):
            torch.manual_seed(1000 * turn + 7)
            wavs, sr = model.generate_custom_voice(
                text=[t for _, t, _ in left], speaker=[v['voices'][a.who]['speaker']] * len(left), language=[v['language']] * len(left),
                instruct=[v['tones'][k] for _, _, k in left], max_new_tokens=(12 if a.lang == 'zh' else 3) * max(4, max(len(t) for _, t, _ in left)))
            for (k, text, _), w in zip(left, wavs):
                far = off(a.lang, a.who, text, len(w) / sr)
                if k not in best or far < best[k][0]:
                    best[k] = far, w
            left = [j for j in left if best[j[0]][0] > EVEN]
            if not left:
                break
        for k, text, _ in group:
            far, w = best[k]
            sf.write(f'{out}/{k}.tmp.wav', w, sr)
            os.replace(f'{out}/{k}.tmp.wav', f'{out}/{k}.wav')
            if not v['voices'][a.who]['pace']:  # 还没量过这个声音的语速：记下来，好算出 pace
                print(f'{len(w) / sr:.2f}　{text}', flush=True)
            elif far > EVEN:
                print(f'念了五遍还是不匀：{len(w) / sr:.1f} 秒　{text}', flush=True)
        print(f'{n + 1}/{len(groups)} 批，{turn + 1} 遍，{time.time() - start:.0f} 秒合成 {sum(len(w) for _, w in best.values()) / sr:.0f} 秒声音', flush=True)


if __name__ == '__main__':
    main()
