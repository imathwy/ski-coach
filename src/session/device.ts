/** 手机能力：语音、防锁屏、震动。都可能没有，没有就安静地跳过 */

import { signal } from '@preact/signals';
import { EN, t } from '../lang';

/** 念要点用的播放器。整个网站只有一个：iPhone 认的是“这一个播放器点开过没有” */
let player: HTMLAudioElement | undefined;
let opened = false;
/** 下面那段静音的地址。留着不收：收早了，播放器可能还没读完 */
let quiet = '';

/** 二十分之一秒的静音 */
function silence() {
  const n = 400;
  const v = new DataView(new ArrayBuffer(44 + n));
  const word = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  word(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  word(36, 'data');
  v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return new Blob([v], { type: 'audio/wav' });
}

/** 手机只准在手指点下去的当口开始出声。趁点按钮的时候先放一下静音，之后播放器才能每隔一会儿自己念 */
export function openPlayer() {
  if (opened || typeof Audio === 'undefined') return;
  player ??= new Audio();
  if (!player.paused) return;
  if (typeof speechSynthesis !== 'undefined') {
    // 手机自己的声音也一样：备着，没信号时要靠它
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    u.onerror = spoke;
    speechSynthesis.speak(u);
  }
  player.src = quiet ||= URL.createObjectURL(silence());
  player.play().then(
    () => (opened = true),
    // 刚点开就换上了要念的那句，也算点开了
    (e: Error) => (opened = e.name === 'AbortError'),
  );
}

/** 放一段声音。放不出来时抛错 */
export async function play(url: string) {
  hush();
  player ??= new Audio();
  player.src = url;
  await player.play();
  opened = true;
}

/**
 * 手机自己的声音，合成好的那份没下到时才用。
 * 粤语也标成 zh，不能选它；要先挑不用联网的，用得上它的时候多半没信号；同一台手机上常常有好几个，挑不那么僵硬的
 */
const own = () => {
  if (typeof speechSynthesis === 'undefined') return undefined;
  const rank = (v: SpeechSynthesisVoice) => {
    const s = `${v.name} ${v.voiceURI}`;
    return (v.localService ? 8 : 0) + (t(/premium|natural|优化|高级/i, /premium|natural/i).test(s) ? 4 : t(/enhanced|neural|增强/i, /enhanced|neural/i).test(s) ? 2 : 0) + (/CN|Hans|US/i.test(v.lang) ? 1 : 0);
  };
  const all = speechSynthesis.getVoices().filter((v) => (EN ? /^en/i.test(v.lang) : /^(zh|cmn)/i.test(v.lang) && !/yue|HK|MO/i.test(v.lang)));
  return all.sort((a, b) => rank(b) - rank(a))[0];
};

/** 试过了，念不出来：有的浏览器有这个功能，手机里却一个声音都没装 */
const dumb = signal(false);
/** 手机里有哪些声音，要过一会儿才列得出来。列出来了，再看一次 */
const listed = signal(0);
let watching = false;
/** 手机自己会不会念：会；不会，有些安卓 App 自带的浏览器就不会；还没念过，说不准 */
export function canSpeak(): boolean | undefined {
  if (typeof speechSynthesis === 'undefined' || dumb.value) return false;
  if (!watching) speechSynthesis.addEventListener?.('voiceschanged', () => void listed.value++);
  watching = true;
  return (listed.value >= 0 && speechSynthesis.getVoices().length > 0) || undefined;
}
/** 念到一半被停掉、被下一句换掉的，不算念不出来 */
const spoke = (e: SpeechSynthesisErrorEvent) => {
  const cut = e.error === 'canceled' || e.error === 'interrupted';
  if (!cut && !speechSynthesis.getVoices().length) dumb.value = true;
  return cut;
};

/** 让手机自己念一句。返回念没念出来：等它开口，三秒还没动静，就看它是不是在念 */
export function speak(text: string): Promise<boolean> {
  if (typeof speechSynthesis === 'undefined') return Promise.resolve(false);
  const u = new SpeechSynthesisUtterance(text);
  u.lang = EN ? 'en-US' : 'zh-CN';
  const v = own();
  if (v) u.voice = v;
  return new Promise((done) => {
    u.onstart = () => done(true);
    u.onerror = (e) => done(spoke(e));
    setTimeout(() => done(speechSynthesis.speaking), 3000);
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
}

export function hush() {
  player?.pause();
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

/** 屏幕：一直亮着；要手指点一下才行；没有办法，会自己熄 */
export type Lit = 'on' | 'tap' | 'off';

/** 浏览器有没有办法让屏幕一直亮着。iOS 18.4 以前，从主屏幕的图标打开的，要了没有用，也不报错 */
export const canStayLit = () => {
  const [, major, minor] = /OS (\d+)_(\d+)/.exec(navigator.userAgent) ?? [];
  return 'wakeLock' in navigator && !(inIosIcon() && Number(major) * 100 + Number(minor) < 1804);
};

/** 滑行时保持屏幕亮着：一锁屏，语音提醒就停了。要到没要到，都告诉页面 */
export function keepAwake(tell: (lit: Lit) => void): () => void {
  let lock: WakeLockSentinel | null = null;
  let off = false;
  let refused = false;
  const ask = async () => {
    if (off || document.visibilityState !== 'visible') return;
    if (!canStayLit()) return tell('off');
    // iPhone 要手指刚点过才给：页面重新打开以后，得再点一下。点过了还不给，多半是电量低，不再叫人点
    const touched = navigator.userActivation?.isActive ?? true;
    try {
      const l = await navigator.wakeLock.request('screen');
      if (off) return void l.release();
      lock = l;
      tell('on');
    } catch {
      refused ||= touched;
      if (!off) tell(refused ? 'off' : 'tap');
    }
  };
  void ask();
  document.addEventListener('visibilitychange', ask);
  return () => {
    off = true;
    document.removeEventListener('visibilitychange', ask);
    void lock?.release().catch(() => {});
  };
}

export const buzz = (ms: number | number[]) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 有的浏览器不允许 */
  }
};

/** 只有 iOS 有 navigator.standalone：true 是从主屏幕打开，false 是在浏览器里 */
const standalone = () => (navigator as { standalone?: boolean }).standalone;
export const inIosBrowser = () => standalone() === false;
export const inIosIcon = () => standalone() === true;

/** 名字里也带着 wv，其实是手机自带的浏览器 */
const BROWSER = /VivoBrowser|HeyTapBrowser|MiuiBrowser|HuaweiBrowser|HonorBrowser/i;
/**
 * 微信、小红书、Instagram 这些 App 自带的浏览器：存的东西和手机浏览器、主屏幕都不通，没信号多半也打不开。
 * 微信、QQ 和安卓的写在浏览器的名字里；iPhone 上别的 App 没写，但是它们都装不了离线脚本
 */
export const inApp = () => (/MicroMessenger|\bQQ\/|; wv\)/i.test(navigator.userAgent) && !BROWSER.test(navigator.userAgent)) || (inIosBrowser() && !('serviceWorker' in navigator));

/** 是从主屏幕上的图标打开的 */
export const fromIcon = () => matchMedia('(display-mode: standalone)').matches;

/** 从主屏幕打开时，请系统不要清理进度（其他情况不申请，免得 Firefox 弹窗） */
export function keepData() {
  if (fromIcon()) void navigator.storage?.persist?.().catch(() => {});
}
