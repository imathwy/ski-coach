// 按站内实际用到的字裁剪标题字体。改了文案后重新构建就会更新
import { readFile, readdir, mkdir, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import subsetFont from 'subset-font';

const OUT = 'src/generated/yitang-display.woff2';
const SRC = 'assets/fonts/YitangDisplay.woff2';

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'generated') yield* walk(p);
    } else if (/\.tsx?$/.test(e.name) && p !== join('src', 'content', 'voice.ts')) yield p; // 那里面是念的话，屏幕上不显示
  }
}
const LATIN = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ .,:;!?()/%×½¼“”‘’…|–-+&°';
const chars = new Set(LATIN + '、，。：；？！（）「」｜');
for await (const f of walk('src')) for (const c of await readFile(f, 'utf8')) if (c > '\u007e') chars.add(c);

await mkdir('src/generated', { recursive: true });
const whole = await readFile(SRC);
// 英文版只要拉丁字母，小得多
for (const [name, set] of [['中文', chars], ['英文', new Set(LATIN)]]) {
  const file = name === '中文' ? OUT : OUT.replace('.woff2', '-en.woff2');
  const font = await subsetFont(whole, [...set].sort().join(''), { targetFormat: 'woff2' });
  const old = await stat(file).catch(() => null);
  if (!old || old.size !== font.length || !(await readFile(file)).equals(font)) await writeFile(file, font);
  console.log(`标题字体（${name}）：${set.size} 个字，${(font.length / 1024).toFixed(0)} KB`);
}
