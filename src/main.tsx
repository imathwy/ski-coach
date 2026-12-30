import { hydrate, render } from 'preact';
import { App } from './app';
import { startRouter } from './router';
import { keepData } from './session/device';
import { loadProgress, watchProgress } from './store/progress';
import { reuseTraces } from './ui/marks';
import './styles/index.css';

document.getElementById('waiting')?.remove();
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
