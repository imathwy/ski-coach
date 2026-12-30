"""每句话用谁的声音、什么口气、大概该多长，哪些要重新合成。单独运行时，算出要分几份做"""
import hashlib, json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
VOICE = json.load(open(os.path.join(HERE, 'voice.json'), encoding='utf-8'))
LINES = '.work/voice/lines.json'


def made():
    """已经做好、放在 public/voice/ 里的：{声音: {练习: [每句的指纹]}}"""
    path = os.path.join(HERE, 'made.json')
    return json.load(open(path)) if os.path.exists(path) else {who: {} for who in VOICE['voices']}


def tone(i):
    """第几句用什么口气：0 是整个动作，1 是随口提醒，往后每三句是 交代、提醒、出主意"""
    return ['ask', 'nudge'][i] if i < 2 else ['ask', 'nudge', 'help'][(i - 2) % 3]


def key(who, text, kind):
    """指纹：嗓音、口气、字，变了一样就算新的一句"""
    return hashlib.sha256('|'.join([VOICE['model'], VOICE['voices'][who]['speaker'], VOICE['tones'][kind], text]).encode()).hexdigest()[:16]


def jobs(who):
    """要合成的句子：[(指纹, 字, 口气)]，短的在前。已经做好、又没改过的不做"""
    have = {k for keys in made()[who].values() for k in keys}
    todo = {}
    for d in json.load(open(LINES, encoding='utf-8')):
        for i, text in enumerate(d['lines']):
            k = key(who, text, tone(i))
            if k not in have:
                todo[k] = (k, text, tone(i))
    return sorted(todo.values(), key=lambda j: (len(j[1]), j[0]))


def off(who, text, sec):
    """比这个声音平时的语速拖了多少、赶了多少，0 是正好。voice.json 里的 pace：一个字、一个逗号、一个句号、开头各要几秒"""
    word, comma, stop, base = VOICE['voices'][who]['pace']
    say = sum('\u4e00' <= c <= '\u9fff' for c in text)
    want = say * word + sum(map(text.count, '，、')) * comma + (sum(map(text.count, '。？')) - 1) * stop + base
    return abs(math.log(sec / want))


if __name__ == '__main__':
    parts = []
    for who in VOICE['voices']:
        of = min(10, -(-len(jobs(who)) // 30))  # 一份 30 句，最多同时用二十台机器
        parts += [{'who': who, 'part': f'{i}/{of}', 'name': f'{who}-{i}'} for i in range(of)]
    print('parts=' + json.dumps(parts))
