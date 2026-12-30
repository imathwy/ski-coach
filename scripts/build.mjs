// 构建：裁剪字体 → 打包 → 每个地址预渲染成静态页 → 离线缓存清单。中文版在 dist/，英文版在 dist/en/
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const ORIGIN = process.env.SITE_ORIGIN ?? 'https://imathwy.github.io';
const DIST = 'dist';

await import('./font.mjs');
/** 打包出来的一种语言：放在哪、网页模板、怎么渲染一页 */
async function bundle(lang) {
  const en = lang === 'en';
  const out = en ? join(DIST, 'en') : DIST;
  const ssr = `.work/ssr${en ? '-en' : ''}`;
  await build({ mode: lang, logLevel: 'warn', build: { outDir: out, emptyOutDir: !en, copyPublicDir: !en } });
  await build({ mode: lang, logLevel: 'warn', build: { ssr: 'src/entry-server.tsx', outDir: ssr, emptyOutDir: true, copyPublicDir: false } });
  const server = await import(pathToFileURL(join(ssr, 'entry-server.js')).href);
  return { en, out, template: await readFile(join(out, 'index.html'), 'utf8'), ...server };
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const CSP = [
  "default-src 'self'",
  "connect-src 'self' https:", // 换了域名以后，要读得到新地址上的离线脚本（src/offline.ts）
  "img-src 'self' data:",
  "media-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

/** 有 3D 小人的页面，提前下载第一帧。不提前下载引擎：网慢时它会和主脚本抢，按钮要晚好几秒才能点 */
function hints(html) {
  const poster = /<div class="viewer[^>]*><img src="([^"]+)"/.exec(html)?.[1];
  return poster ? `\n    <link rel="preload" href="${poster}" as="image" />` : '';
}

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}

/** 一种语言的全部网页、桌面图标的说明、离线包 */
async function site({ en, out, template, render, ALL_PATHS, BASE, ROOT, SITE, SLOGAN }) {
  const font = (await readdir(join(out, 'assets'))).find((f) => f.endsWith('.woff2'));
  /** 所有页面共用的头部 */
  const common = `
    <meta http-equiv="Content-Security-Policy" content="${CSP}" />
    <link rel="icon" href="${ROOT}icon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="${ROOT}apple-touch-icon.png" />
    <link rel="manifest" href="${BASE}manifest.webmanifest" />
    <link rel="preload" href="${BASE}assets/${font}" as="font" type="font/woff2" crossorigin />`;

  function page(path, { html, meta }, o = {}) {
    const url = `${ORIGIN}${BASE}${path}`;
    const find =
      o.index === false
        ? '<meta name="robots" content="noindex" />'
        : `<link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="zh-Hans" href="${ORIGIN}${ROOT}${path}" />
    <link rel="alternate" hreflang="en" href="${ORIGIN}${ROOT}en/${path}" />
    <link rel="alternate" hreflang="x-default" href="${ORIGIN}${ROOT}en/${path}" />`;
    const head = `${common}${hints(html)}
    <meta name="description" content="${esc(meta.description)}" />
    ${find}
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${esc(SITE)}" />
    <meta property="og:locale" content="${en ? 'en_US' : 'zh_CN'}" />
    <meta property="og:title" content="${esc(meta.title)}" />
    <meta property="og:description" content="${esc(meta.description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${ORIGIN}${ROOT}${en ? 'share-en.jpg' : 'share.jpg'}" />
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
    const file = join(out, path, 'index.html');
    await mkdir(dirname(file), { recursive: true });
    // 上雪模式是工具页，不需要被搜索到
    await writeFile(file, page(path, render(path), { index: !path.startsWith('go/') }));
  }
  await writeFile(join(out, '404.html'), page('404', render('404/'), { index: false }));
  // 离线外壳：没有预渲染内容，由脚本按地址渲染。文件名跟着内容变：刚发版时 CDN 可能还给旧文件，新的离线脚本要是装进旧外壳，就再也打不开了
  const shell = template.replace('<!--head-->', () => common.trim()).replace('<!--app-->', '');
  const shellFile = `shell-${createHash('sha256').update(shell).digest('hex').slice(0, 8)}.html`;
  await writeFile(join(out, shellFile), shell);

  await writeFile(
    join(out, 'manifest.webmanifest'),
    JSON.stringify({
      name: en ? `${SITE}: ski drills, level by level` : `${SITE}：双板滑雪分级练习`,
      short_name: SITE,
      description: en ? `${SLOGAN} An online ski coach: one thing per run.` : `${SLOGAN}双板滑雪的线上教练，一趟只练一件事。`,
      lang: en ? 'en' : 'zh-CN',
      id: BASE,
      start_url: BASE,
      scope: ROOT, // 两种语言之间换来换去，不跳出去
      display: 'standalone',
      background_color: '#F4F8FB',
      theme_color: '#F4F8FB',
      icons: [
        { src: `${ROOT}icon-192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${ROOT}icon-512.png`, sizes: '512x512', type: 'image/png' },
        { src: `${ROOT}icon-maskable.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    }),
  );

  /* 离线清单：外壳、脚本、样式、字体、图标。静态图在看过以后再缓存 */
  const files = [shellFile, 'manifest.webmanifest', ...(en ? [] : ['icon.svg', 'icon-192.png'])];
  for await (const f of walk(join(out, 'assets'))) files.push(relative(out, f).replaceAll('\\', '/'));
  files.sort();
  const hash = createHash('sha256');
  let bytes = 0;
  for (const f of files) {
    const buf = await readFile(join(out, f));
    bytes += buf.length;
    hash.update(f).update(buf);
  }
  // 已经装在大家手机上的中文版，缓存叫 yitang-…，会清掉所有这样开头的。英文版要另取一个名字
  const fill = { __VERSION__: hash.digest('hex').slice(0, 12), __NAME__: en ? 'turns' : 'yitang', __BASE__: BASE, __ROOT__: ROOT, __OTHER__: en ? '' : `${ROOT}en/`, __SHELL__: shellFile, __FILES__: JSON.stringify(files) };
  const sw = (await readFile('scripts/sw.js', 'utf8')).replace(/__[A-Z]+__/g, (key) => {
    if (!(key in fill)) throw new Error(`sw.js 里有没定义的占位符 ${key}`);
    return fill[key];
  });
  new Function(sw); // 语法有错就让构建失败，不要等到上线以后才装不上
  await writeFile(join(out, 'sw.js'), sw);
  console.log(`${en ? '英文' : '中文'}：${ALL_PATHS.length + 1} 个页面，离线包 ${files.length} 个文件、${(bytes / 1024).toFixed(0)} KB`);
}

const zh = await bundle('zh'); // 先做中文版：它会清空 dist，再把 public/ 里的文件放进去
const en = await bundle('en');
await Promise.all([site(zh), site(en)]);

const { ALL_PATHS, ROOT } = zh;
const pages = ALL_PATHS.filter((p) => !p.startsWith('go/'));
await writeFile(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', 'en/']
    .flatMap((lang) => pages.map((p) => `<url><loc>${ORIGIN}${ROOT}${lang}${p}</loc></url>`))
    .join('\n')}\n</urlset>\n`,
);
await writeFile(join(DIST, '.nojekyll'), '');
await mkdir(join(DIST, 'licenses'), { recursive: true });
for (const [pkg, name] of [['three', 'three.js'], ['preact', 'Preact'], ['@preact/signals', 'Preact-Signals']]) await cp(`node_modules/${pkg}/LICENSE`, join(DIST, 'licenses', `${name}-MIT.txt`));
