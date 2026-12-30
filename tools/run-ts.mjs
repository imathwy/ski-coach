// 用 Vite 自带的打包器把 TS 工具脚本编成一个文件再跑。最后加一个 en，读到的就是英文内容
import { build } from 'vite';
import { pathToFileURL } from 'node:url';
import { lang } from '../scripts/lang.mjs';
const entry = process.argv[2];
const en = process.argv[process.argv.length - 1] === 'en';
if (en) process.argv.pop();
const outDir = `.work/tools${en ? '-en' : ''}`;
await build({ configFile: false, plugins: [lang(en ? 'en' : 'zh')], logLevel: 'error', build: { ssr: entry, outDir, emptyOutDir: false, minify: false, rollupOptions: { output: { entryFileNames: '[name].mjs' } } } });
await import(pathToFileURL(`${outDir}/${entry.split('/').pop().replace(/\.ts$/, '')}.mjs`).href);
