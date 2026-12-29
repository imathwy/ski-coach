// 从 CHANGELOG.md 取出某个版本的说明：node scripts/notes.mjs v1.0.0
// 标签、package.json、CHANGELOG 三处对不上就报错，不会发出说明不符的版本
import { readFileSync } from 'node:fs';

const version = (process.argv[2] ?? '').replace(/^v/, '');
const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};
const pkg = JSON.parse(readFileSync('package.json', 'utf8')).version;
if (version !== pkg) fail(`标签是 ${version || '（空）'}，package.json 里是 ${pkg}`);
const part = readFileSync('CHANGELOG.md', 'utf8')
  .split(/^## /m)
  .find((s) => s.startsWith(`[${version}]`));
if (!part) fail(`CHANGELOG.md 里没有 [${version}] 这一节`);
const body = part.slice(part.indexOf('\n')).split(/^\[[^\]]+\]: /m)[0].trim();
if (!body) fail(`CHANGELOG.md 里 [${version}] 这一节是空的`);
console.log(body);
