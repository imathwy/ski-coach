"""每句话用谁的声音、什么口气、大概该多长，哪些要重新合成。单独运行时，算出要分几份做"""
import hashlib, json, math, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
VOICE = json.load(open(os.path.join(HERE, 'voice.json'), encoding='utf-8'))
LANGS = ['zh', 'en']


def drills(lang):
    """export.ts 导出来的：[{id, lines}]"""
    return json.load(open(f'.work/voice/lines-{lang}.json', encoding='utf-8'))


def made():
    """已经做好的：{语言: {声音: {练习: [每句的指纹]}}}"""
    path = os.path.join(HERE, 'made.json')
    have = json.load(open(path)) if os.path.exists(path) else {}
    return {lang: {who: have.get(lang, {}).get(who, {}) for who in VOICE[lang]['voices']} for lang in LANGS}


def tone(i):
    """第几句用什么口气：0 是整个动作，1 是随口提醒，往后每三句是 交代、提醒、出主意"""
    return ['ask', 'nudge'][i] if i < 2 else ['ask', 'nudge', 'help'][(i - 2) % 3]


def key(lang, who, text, kind):
    """指纹：嗓音、口气、字，变了一样就算新的一句"""
    v = VOICE[lang]
    return hashlib.sha256('|'.join([VOICE['model'], v['voices'][who]['speaker'], v['tones'][kind], text]).encode()).hexdigest()[:16]


def jobs(lang, who):
    """要合成的句子：[(指纹, 字, 口气)]，短的在前。已经做好、又没改过的不做"""
    have = {k for keys in made()[lang][who].values() for k in keys}
    todo = {}
    for d in drills(lang):
        for i, text in enumerate(d['lines']):
            k = key(lang, who, text, tone(i))
            if k not in have:
                todo[k] = (k, text, tone(i))
    return sorted(todo.values(), key=lambda j: (len(j[1]), j[0]))


def off(lang, who, text, sec):
    """比这个声音平时的语速拖了多少、赶了多少，0 是正好。
    voice.json 里的 pace：一个汉字或者一个英文字母、一个逗号、一个句号、开头各要几秒。没写就不管快慢"""
    pace = VOICE[lang]['voices'][who]['pace']
    if not pace:
        return 0
    word, comma, stop, base = pace
    say = len(re.findall('[\u4e00-\u9fffA-Za-z]', text))
    want = say * word + len(re.findall('[，、,]', text)) * comma + (len(re.findall('[。？.?]', text)) - 1) * stop + base
    return abs(math.log(sec / want))


if __name__ == '__main__':
    parts = []
    for lang in LANGS:
        for who in VOICE[lang]['voices']:
            of = min(10, -(-len(jobs(lang, who)) // 30))  # 一份 30 句，一个声音最多用十台机器
            parts += [{'lang': lang, 'who': who, 'part': f'{i}/{of}', 'name': f'{lang}-{who}-{i}'} for i in range(of)]
    print('parts=' + json.dumps(parts))
