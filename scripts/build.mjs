// 构建：裁剪字体 → 打包 → 每个地址预渲染成静态页 → 离线缓存清单
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const ORIGIN = process.env.SITE_ORIGIN ?? 'https://imathwy.github.io';
const OUT = 'dist';
const SSR = '.work/ssr';

await import('./font.mjs');
await build({ logLevel: 'warn', build: { outDir: OUT, emptyOutDir: true, manifest: '.work-manifest.json' } });
await build({ logLevel: 'warn', build: { ssr: 'src/entry-server.tsx', outDir: SSR, emptyOutDir: true, copyPublicDir: false } });

const { render, ALL_PATHS, BASE } = await import(pathToFileURL(join(SSR, 'entry-server.js')).href);
const template = await readFile(join(OUT, 'index.html'), 'utf8');
const manifest = JSON.parse(await readFile(join(OUT, '.work-manifest.json'), 'utf8'));
await rm(join(OUT, '.work-manifest.json'));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const font = (await readdir(join(OUT, 'assets'))).find((f) => f.endsWith('.woff2'));
const stage = manifest['src/engine/stage.ts'].file;

const CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

/** 所有页面共用的头部 */
const common = `
    <meta http-equiv="Content-Security-Policy" content="${CSP}" />
    <link rel="icon" href="${BASE}icon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="${BASE}apple-touch-icon.png" />
    <link rel="manifest" href="${BASE}manifest.webmanifest" />
    <link rel="preload" href="${BASE}assets/${font}" as="font" type="font/woff2" crossorigin />`;

/** 有 3D 小人的页面，提前下载引擎和第一帧 */
function hints(path) {
  const [a, id] = path.split('/');
  const poster = path === '' ? 'stage-parallel' : a === 'd' ? id : null;
  if (!poster && !(a === 'fix' && id)) return '';
  return `
    <link rel="modulepreload" href="${BASE}${stage}" />${poster ? `\n    <link rel="preload" href="${BASE}posters/${poster}.webp" as="image" />` : ''}`;
}

function page(path, { html, meta }, o = {}) {
  const url = `${ORIGIN}${BASE}${path}`;
  const head = `${common}${hints(path)}
    <meta name="description" content="${esc(meta.description)}" />
    ${o.index === false ? '<meta name="robots" content="noindex" />' : `<link rel="canonical" href="${url}" />`}
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="一趟" />
    <meta property="og:title" content="${esc(meta.title)}" />
    <meta property="og:description" content="${esc(meta.description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${ORIGIN}${BASE}share.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />`;
  // 用函数做替换值，正文里的 $ 才不会被当成占位符
  return template
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(meta.title)}</title>`)
    .replace('<!--head-->', () => head.trim())
    .replace('<!--app-->', () => html);
}

for (const path of ALL_PATHS) {
  const file = join(OUT, path, 'index.html');
  await mkdir(dirname(file), { recursive: true });
  // 上雪模式是工具页，不需要被搜索到
  await writeFile(file, page(path, render(path), { index: !path.startsWith('go/') }));
}
await writeFile(join(OUT, '404.html'), page('404', render('404/'), { index: false }));
// 离线外壳：没有预渲染内容，由脚本按地址渲染
await writeFile(join(OUT, 'shell.html'), template.replace('<!--head-->', () => common.trim()).replace('<!--app-->', ''));

const icons = [
  { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
  { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
  { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
];
await writeFile(
  join(OUT, 'manifest.webmanifest'),
  JSON.stringify({
    name: '一趟：双板滑雪分级练习',
    short_name: '一趟',
    description: '双板滑雪的线上教练，一趟只练一件事。',
    lang: 'zh-CN',
    id: BASE,
    start_url: BASE,
    scope: BASE,
    display: 'standalone',
    background_color: '#F4F8FB',
    theme_color: '#F4F8FB',
    icons,
  }),
);
await writeFile(
  join(OUT, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${ALL_PATHS.filter((p) => !p.startsWith('go/'))
    .map((p) => `<url><loc>${ORIGIN}${BASE}${p}</loc></url>`)
    .join('\n')}\n</urlset>\n`,
);
await writeFile(join(OUT, '.nojekyll'), '');
await mkdir(join(OUT, 'licenses'), { recursive: true });
for (const [pkg, name] of [['three', 'three.js'], ['preact', 'Preact'], ['@preact/signals', 'Preact-Signals']]) await cp(`node_modules/${pkg}/LICENSE`, join(OUT, 'licenses', `${name}-MIT.txt`));

/* 离线清单：外壳、脚本、样式、字体、图标。静态图在看过以后再缓存 */
async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}
const files = ['shell.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png'];
for await (const f of walk(join(OUT, 'assets'))) files.push(relative(OUT, f).replaceAll('\\', '/'));
files.sort();
const hash = createHash('sha256');
let bytes = 0;
for (const f of files) {
  const buf = await readFile(join(OUT, f));
  bytes += buf.length;
  hash.update(f).update(buf);
}
const fill = { __VERSION__: hash.digest('hex').slice(0, 12), __BASE__: BASE, __FILES__: JSON.stringify(files) };
const sw = (await readFile('scripts/sw.js', 'utf8')).replace(/__[A-Z]+__/g, (key) => {
  if (!(key in fill)) throw new Error(`sw.js 里有没定义的占位符 ${key}`);
  return fill[key];
});
new Function(sw); // 语法有错就让构建失败，不要等到上线以后才装不上
await writeFile(join(OUT, 'sw.js'), sw);

console.log(`${ALL_PATHS.length + 1} 个页面，离线包 ${files.length} 个文件、${(bytes / 1024).toFixed(0)} KB`);
