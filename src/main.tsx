import { hydrate, render } from 'preact';
import { App } from './app';
import { startRouter } from './router';
import { keepData } from './session/device';
import { loadProgress, watchProgress } from './store/progress';
import { reuseTraces } from './ui/marks';
import './styles/index.css';

document.getElementById('waiting')?.remove();
// 重新打开的页面，地址带着 ?again：新版本替旧页面打开的（scripts/sw.js），或者脚本迟迟没到，用户自己点的（index.html）。
// 前一种只知道标签页最初的地址，后一种会丢掉 # 后面的。原来的地址是历史里的上一条；浏览器不让看历史，就留在这一页
if (location.search === '?again') {
  const nav = window.navigation;
  const was = nav?.entries()[nav.currentEntry!.index - 1]?.url;
  history.replaceState(null, '', was ?? location.pathname);
}
const root = document.getElementById('app')!;
startRouter();
if (root.firstElementChild) {
  reuseTraces(root);
  hydrate(<App />, root);
} else render(<App />, root);

// 先和预渲染的内容对上，再读本地进度
loadProgress();
watchProgress();
keepData();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void import('./offline').then((m) => m.register()));
}
