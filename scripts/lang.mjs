// 一份源码，打包成中文和英文两个网站。
// 界面上的字写成 t('中文', 'English')，打包时只留一种。
// src/content/ 里的教学文字只写中文，英文在 src/en/ 里同名的 JSON 中，一句中文对一句英文；打包英文版时换过去，少一句就停下来报错。
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { parseSync } from 'vite';

const SRC = resolve('src');
/** 汉字、假名、全角标点 */
const HAN = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/;

/** 走一遍语法树。visit 返回 false 就不往里走 */
function walk(node, visit) {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, visit));
  if (!node || typeof node !== 'object' || (typeof node.type === 'string' && visit(node) === false)) return;
  for (const key in node) if (key !== 'type' && typeof node[key] === 'object') walk(node[key], visit);
}

/** 换成一种语言。words：这个文件的英文；fail：缺了英文、漏了翻译时怎么报错 */
export function translate(file, code, en, words, fail) {
  const { program, errors } = parseSync(file, code);
  if (errors.length) return code; // 语法错误留给打包器去报，它说得更清楚
  const edits = [];
  const missing = (n, text) => fail(`${relative('.', file)}:${code.slice(0, n.start).split('\n').length} 没有英文：${text.trim()}`);
  walk(program.body, (n) => {
    if (n.type.startsWith('TS') && !n.expression) return false; // 类型，不会留到网页里
    if (n.type === 'CallExpression' && n.callee.name === 't') {
      if (n.arguments.length !== 2) fail(`${relative('.', file)}：t() 要中文、英文各一份`);
      const kept = n.arguments[en ? 1 : 0];
      edits.push([n.start, n.end, `(${inner(kept)})`]);
      return false;
    }
    if (!en) return;
    if (n.type === 'Literal' && typeof n.value === 'string' && HAN.test(n.value)) {
      const text = words?.[n.value];
      if (!text) missing(n, n.value);
      edits.push([n.start, n.end, JSON.stringify(text)]);
    } else if ((n.type === 'JSXText' && HAN.test(n.value)) || (n.type === 'TemplateElement' && HAN.test(n.value.cooked))) missing(n, code.slice(n.start, n.end));
  });
  /** t() 留下的那一份里，可能还有 t() */
  function inner(node) {
    const part = [];
    walk(node, (n) => {
      if (n.type !== 'CallExpression' || n.callee.name !== 't') return;
      part.push([n.start, n.end, `(${inner(n.arguments[en ? 1 : 0])})`]);
      return false;
    });
    return splice(code, part, node.start, node.end);
  }
  return splice(code, edits, 0, code.length);
}
function splice(code, edits, from, to) {
  let out = '';
  for (const [a, b, text] of edits.sort((x, y) => x[0] - y[0])) {
    out += code.slice(from, a) + text;
    from = b;
  }
  return out + code.slice(from, to);
}

/** src/content/x.ts 的英文在 src/en/content/x.json */
export const wordsOf = (file) => resolve(SRC, 'en', relative(SRC, file).replace(/\.ts$/, '.json'));

export function lang(name) {
  const en = name === 'en';
  return {
    name: 'lang',
    enforce: 'pre',
    config: () => ({
      define: { __LANG__: JSON.stringify(name) },
      // 英文版的标题字体只有拉丁字母，小得多
      resolve: { alias: en ? [{ find: /^.*\/yitang-display\.woff2$/, replacement: resolve(SRC, 'generated/yitang-display-en.woff2') }] : [] },
    }),
    resolveId(id, from) {
      if (!en || !from || !id.endsWith('.json')) return;
      const file = resolve(SRC, 'en', relative(SRC, resolve(dirname(from), id)));
      if (existsSync(file)) return file;
    },
    transform(code, id) {
      const file = id.split('?')[0];
      if (!file.startsWith(SRC) || !/\.tsx?$/.test(file) || file === resolve(SRC, 'lang.ts')) return;
      const list = wordsOf(file);
      const words = en && existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : null;
      if (words) this.addWatchFile(list);
      return { code: translate(file, code, en, words, (why) => this.error(why)), map: null };
    },
    /** 只开英文版的开发服务器时，共用的图和英文的声音不在它的目录下，转过去 */
    configureServer({ config, middlewares }) {
      const root = config.base.replace(/en\/$/, '');
      if (en)
        middlewares.use((req, _, next) => {
          if (/^(posters|licenses|icon|apple)/.test(req.url.slice(root.length))) req.url = config.base + req.url.slice(root.length);
          else if (req.url.startsWith(`${config.base}voice/`)) req.url = `${config.base}en/${req.url.slice(config.base.length)}`;
          next();
        });
    },
    /** index.html 里写成 {{中文|English}} */
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/\{\{([^|}]*)\|([^}]*)\}\}/g, en ? '$2' : '$1') },
  };
}
