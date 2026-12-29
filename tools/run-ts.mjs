// 用 Vite 自带的打包器把 TS 工具脚本编成一个文件再跑
import { build } from 'vite';
import { pathToFileURL } from 'node:url';
const [entry] = process.argv.slice(2);
await build({ configFile: false, logLevel: 'error', build: { ssr: entry, outDir: '.work/tools', emptyOutDir: false, minify: false, rollupOptions: { output: { entryFileNames: '[name].mjs' } } } });
await import(pathToFileURL(`.work/tools/${entry.split('/').pop().replace(/\.ts$/, '')}.mjs`).href);
