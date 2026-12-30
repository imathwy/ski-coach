// 把 src/content/voice.ts 里的话导成清单，给 make.py 合成用。中文、英文各跑一次：node tools/run-ts.mjs tools/voice/export.ts [en]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ALL } from '../../src/content/index';
import { linesOf } from '../../src/content/voice';
import { t } from '../../src/lang';

const out = `.work/voice/lines-${t('zh', 'en')}.json`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(ALL.map((d) => ({ id: d.id, lines: linesOf(d.id) })), null, 1));
console.log(`${ALL.length} 个练习，写到 ${out}`);
