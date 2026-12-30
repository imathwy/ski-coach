/** 手机能力：语音、防锁屏、震动。都可能没有，没有就安静地跳过 */

/** 先找普通话。粤语也标成 zh，排在前面时不能选它 */
const zh = () => {
  if (typeof speechSynthesis === 'undefined') return undefined;
  const all = speechSynthesis.getVoices().filter((v) => /^(zh|cmn)/i.test(v.lang) && !/yue|HK|MO/i.test(v.lang));
  return all.find((v) => /CN|Hans/i.test(v.lang)) ?? all[0];
};

/** 等语音列表加载好，再判断有没有中文语音 */
export function hasVoice(): Promise<boolean> {
  if (typeof speechSynthesis === 'undefined') return Promise.resolve(false);
  if (zh()) return Promise.resolve(true);
  return new Promise((done) => {
    const finish = () => {
      clearTimeout(timer);
      speechSynthesis.removeEventListener('voiceschanged', finish);
      done(!!zh());
    };
    const timer = setTimeout(finish, 1500);
    speechSynthesis.addEventListener('voiceschanged', finish);
  });
}

export function speak(text: string) {
  if (typeof speechSynthesis === 'undefined') return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  u.rate = 0.95;
  const v = zh();
  if (v) u.voice = v;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

export function hush() {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

/** 滑行时保持屏幕亮着：一锁屏，语音提醒就停了 */
export function keepAwake(): () => void {
  let lock: WakeLockSentinel | null = null;
  let off = false;
  const ask = async () => {
    if (off || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
    try {
      const l = await navigator.wakeLock.request('screen');
      if (off) void l.release();
      else lock = l;
    } catch {
      /* 电量低时系统会拒绝，不影响使用 */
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

/** 聊天软件自带的浏览器：存的东西和手机浏览器、主屏幕都不通 */
export const inChatApp = () => /MicroMessenger|\bQQ\//i.test(navigator.userAgent);

/** 只有 iOS 有 navigator.standalone：true 是从主屏幕打开，false 是在浏览器里 */
export const inIosBrowser = () => (navigator as { standalone?: boolean }).standalone === false;

/** 从主屏幕打开时，请系统不要清理进度（其他情况不申请，免得 Firefox 弹窗） */
export function keepData() {
  if (matchMedia('(display-mode: standalone)').matches) void navigator.storage?.persist?.().catch(() => {});
}
