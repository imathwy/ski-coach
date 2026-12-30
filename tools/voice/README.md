# 教练的声音

上雪时教练说的话，中文写在 `src/content/voice.ts`，英文写在 `src/en/content/voice.json`，一句中文对一句英文。声音事先合成好，`f` 是女声，`m` 是男声，每个练习一个文件。网页自己不合成，下载过一次，断网也能念。

| | 中文 | 英文 |
|---|---|---|
| 要念的话 | `src/content/voice.ts` | `src/en/content/voice.json` |
| 声音 | `public/voice/` | `public/en/voice/` |
| 每句多长 | `src/content/voice-files.json` | `src/en/content/voice-files.json` |
| 女声 `f` | `serena` | `serena` |
| 男声 `m` | `uncle_fu` | `aiden`，美国口音 |

合成用的是开源模型 [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS)（Apache-2.0）和它自带的声音。用哪几个声音、三种口气怎么描述，都在这个目录的 `voice.json` 里，中文、英文各一份。它和上面那个写英文的 `voice.json` 只是同名。

## 改了哪句，就重做哪句

1. 改 `src/content/voice.ts`，再到 `src/en/content/voice.json` 找到原来那句，左边换成新的中文，右边换成新的英文。只改英文，就只动右边。这时 `npm test` 会报错，说声音和字对不上。
2. 把改动提交，推到 `make-voice` 分支。GitHub 上的 Voice 流程只合成改过的句子。一种语言全部重做要用二十台机器，改几句只用两台，女声男声各一台。两种语言都改了，就各算各的。有哪一份失败了，在运行页面上点 Re-run failed jobs，只重做那一份。
3. 流程跑完，把做好的文件拿回来，一起提交：

   ```bash
   gh run download <运行编号> -n voice -D .
   npm test
   ```

不想用 GitHub，也可以在自己的电脑上做。模型有 4 GB 多，没有显卡也能跑，就是慢：

```bash
pip install -r tools/voice/requirements.txt && pip install --no-deps qwen-tts==0.1.1
hf download Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice --local-dir .work/voice/model
node tools/run-ts.mjs tools/voice/export.ts                              # 导出要念的中文
node tools/run-ts.mjs tools/voice/export.ts en                           # 导出要念的英文
python tools/voice/make.py --model .work/voice/model --lang zh --who f   # 合成中文女声
python tools/voice/pack.py                                               # 收拾好，装成网站用的文件
```

英文是 `--lang en`，男声是 `--who m`，改到了哪几种就各跑一次。没改过的句子会自动跳过。`pack.py` 一次装好两种语言，所以两份都要先导出。

## 词怎么写，念出来才自然

两种语言都一样：

- 当面怎么说就怎么写。一句只管一件事，听一遍就知道脚该怎么动。
- 每一步三句：先说做什么，再提醒该有什么感觉，最后说做不到怎么改。
- 教练看不见人，别说得像看见了一样。用问句：“小腿还贴着鞋舌吗？”

中文：

- 只用汉字和“，。？、”，不超过 34 个字。英文、数字、括号都可能念错。
- 主语后面别急着加逗号。断得太碎，听着一顿一顿的。
- 避开听着像别的词的字：“倾”像“轻”，“板长”像“班长”，“先倾好”像“先清好”。
- 避开容易断错、念错的：“稳稳地下去”会断出“地下”，“压着重量”会断出“着重”；单个的“刹”“背”“长”有两个读音，换成“刹住”“后背”“迈大”。

英文：

- 只用字母、空格、逗号、句号、问号和直的撇号 `'`，不超过 130 个字符，最好在 40 到 90 之间。数字写成单词，例如 three or four times。不用连字符、引号、冒号和缩写，单独一个字母 J 可以。
- 一到三个短句。照美国教练嘴上说的写，you're、don't 照样连着写，不跟着中文的句式走。
- 中文不同的两句，英文也写成不同的，免得老听见同一句。
- 数拍子用最简单的：one, two, one, two。

## 换个声音

改 `voice.json` 里的 `speaker`，那个声音就会全部重做。

`pace` 是这个声音平时的语速，用来挑出念得拖沓或太赶的句子。四个数是一个汉字（英文是一个字母）、一个逗号、一个句号、开头各要几秒。换了声音：

1. 把 `pace` 写成 `null` 做一遍。这时不挑快慢，只在日志里打印每句念了几秒。
2. 按这些长短算出四个数，填进去。
3. 再做一遍。在自己电脑上做的，先删掉 `.work/voice/wav/`，不然做过的句子会跳过。

模型自带的中文声音有 `serena`、`vivian`、`uncle_fu`、`dylan`（北京口音）、`eric`（四川口音），介绍见[模型页](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice)。

## 没有做的

念得拖沓或太赶的句子会自动重来，留最匀的一遍。但是没有人逐句听过，可能有字念错。听到了，就把那句话换个写法，再照上面重做一遍。
