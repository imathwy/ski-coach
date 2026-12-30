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
const chars = new Set('0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ .,:;!?()/%×½¼“”‘’…、，。：；？！（）「」｜–-+');
for await (const f of walk('src')) for (const c of await readFile(f, 'utf8')) if (c > '\u007e') chars.add(c);
const text = [...chars].sort().join('');

const font = await subsetFont(await readFile(SRC), text, { targetFormat: 'woff2' });
await mkdir('src/generated', { recursive: true });
const old = await stat(OUT).catch(() => null);
if (!old || old.size !== font.length || !(await readFile(OUT)).equals(font)) await writeFile(OUT, font);
console.log(`标题字体：${chars.size} 个字，${(font.length / 1024).toFixed(0)} KB`);
