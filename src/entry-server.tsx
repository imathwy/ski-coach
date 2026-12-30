import { renderToString } from 'preact-render-to-string';
import { App } from './app';
import { ALL_PATHS, Meta, SITE, SLOGAN, metaOf } from './meta';
import { BASE, ROOT, parse, route } from './router';

export { ALL_PATHS, BASE, ROOT, SITE, SLOGAN };

/** 渲染一个地址（相对根路径），返回正文和标题摘要 */
export function render(path: string): { html: string; meta: Meta } {
  route.value = parse(BASE + path);
  return { html: renderToString(<App />), meta: metaOf(route.value) };
}
