/** 站外链接还打不打得开：先构建，再运行 node tools/links.mjs。视频问 YouTube 的 oEmbed，下架或设成私享的会报出来 */
import { globSync, readFileSync } from 'node:fs';

const html = globSync('dist/**/*.html').map((f) => readFileSync(f, 'utf8')).join('\n');
const urls = [...new Set([...html.matchAll(/<a\b[^>]*?href="(https?:[^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&')))];
const bad = [];
let next = 0;
const check = async () => {
  while (next < urls.length) {
    const url = urls[next++];
    const at = /youtube\.com\/watch/.test(url) ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}` : url;
    try {
      const res = await fetch(at, { signal: AbortSignal.timeout(20_000) });
      await res.body?.cancel();
      if (!res.ok) bad.push(`${res.status} ${url}`);
    } catch (e) {
      bad.push(`${e.cause?.code ?? e.name} ${url}`);
    }
  }
};
await Promise.all(Array.from({ length: 8 }, check));
console.log(`${urls.length} 个链接，${urls.length - bad.length} 个能打开`);
for (const b of bad) console.log(`✖ ${b}`);
process.exitCode = bad.length ? 1 : 0;
