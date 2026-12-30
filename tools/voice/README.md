# 教练的声音

上雪时教练说的话写在 `src/content/voice.ts`。声音事先合成好，放在 `public/voice/`：`f` 是女声，`m` 是男声，每个练习一个文件。网页自己不合成，下载过一次，断网也能念。

合成用的是开源模型 [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS)（Apache-2.0）和它自带的两个声音。用哪两个声音、三种口气怎么描述，都在 `voice.json` 里。

## 改了哪句，就重做哪句

1. 改 `src/content/voice.ts`。这时 `npm test` 会报错，说声音和字对不上。
2. 把改动提交，推到 `make-voice` 分支。GitHub 上的 Voice 流程只合成改过的句子，全部重做要用二十台机器，改几句只用两台，女声男声各一台。有哪一份失败了，在运行页面上点 Re-run failed jobs，只重做那一份。
3. 流程跑完，把做好的文件拿回来，一起提交：

   ```bash
   gh run download <运行编号> -n voice -D .
   npm test
   ```

不想用 GitHub，也可以在自己的电脑上做。模型有 4 GB 多，没有显卡也能跑，就是慢：

```bash
pip install -r tools/voice/requirements.txt && pip install --no-deps qwen-tts==0.1.1
hf download Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice --local-dir .work/voice/model
node tools/run-ts.mjs tools/voice/export.ts                            # 导出要念的话
python tools/voice/make.py --model .work/voice/model --who f           # 合成女声，男声是 m
python tools/voice/pack.py                                             # 收拾好，装成网站用的文件
```

## 词怎么写，念出来才自然

- 当面怎么说就怎么写。一句只管一件事，听一遍就知道脚该怎么动。
- 每一步三句：先说做什么，再提醒该有什么感觉，最后说做不到怎么改。
- 只用汉字和“，。？、”，不超过 34 个字。英文、数字、括号都可能念错。
- 主语后面别急着加逗号。断得太碎，听着一顿一顿的。
- 避开听着像别的词的字：“倾”像“轻”，“板长”像“班长”，“先倾好”像“先清好”。
- 避开容易断错、念错的：“稳稳地下去”会断出“地下”，“压着重量”会断出“着重”；单个的“刹”“背”“长”有两个读音，换成“刹住”“后背”“迈大”。
- 教练看不见人，别说得像看见了一样。用问句：“小腿还贴着鞋舌吗？”

## 换个声音

改 `voice.json` 里的 `speaker`，那个声音就会全部重做。`pace` 是这个声音平时的语速，用来挑出念得拖沓或太赶的句子；换了声音，先照旧做一遍，再按做出来的长短改它。模型自带的中文声音有 `serena`、`vivian`、`uncle_fu`、`dylan`（北京口音）、`eric`（四川口音），介绍见[模型页](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice)。

## 没有做的

念得拖沓或太赶的句子会自动重来，留最匀的一遍。但是没有人逐句听过，可能有字念错。听到了，就把那句话换个写法，再照上面重做一遍。
