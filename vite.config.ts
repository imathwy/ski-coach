import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { lang } from './scripts/lang.mjs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
// 雪场上不少人用旧手机：Safari 15 是 three.js 需要的 WebGL2 的下限
const target = ['es2021', 'chrome90', 'safari15', 'firefox90'];
const root = process.env.BASE_PATH ?? '/ski-coach/';

/** 平常是中文版；--mode en 是英文版，放在中文版下面的 en/ 里 */
export default defineConfig(({ mode }) => {
  const en = mode === 'en';
  return {
    base: en ? `${root}en/` : root,
    // JSX 由 Vite 按 tsconfig.json 里的 jsxImportSource 编译，不需要插件
    plugins: [lang(en ? 'en' : 'zh')],
    cacheDir: `.work/vite${en ? '-en' : ''}`,
    define: { __VERSION__: JSON.stringify(version) },
    // 3D 引擎单独成块，进到有小人的页面才下载
    build: { target, cssTarget: target, assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
    // tests/e2e 由 node --test 在真实浏览器里跑。英文版只查和文字有关的
    // 不留转换过的文件：只改了 src/en/ 里的英文，它看不出来，会拿旧的去测
    test: { include: en ? ['tests/{content,voice}.test.ts'] : ['tests/*.test.ts'], fsModuleCache: false },
  };
});
