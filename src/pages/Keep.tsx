import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { t } from '../lang';
import { link } from '../router';
import { inApp } from '../session/device';
import { half } from '../session/session';
import { backupUrl, merge, unpack } from '../store/backup';
import { STAGES } from '../content';
import { EMPTY, Progress, canSave, passedStage, progress, saveProgress } from '../store/progress';

type Mode = 'idle' | 'copied' | 'by-hand' | 'paste' | 'incoming' | 'done' | 'clear' | 'cleared';

const count = (p: Progress) => {
  const list = Object.values(p.drills);
  const passed = list.filter((l) => l.passed).length;
  const levels = STAGES.filter((s) => passedStage(p, s.id)).length;
  const all = [
    list.length > 0 && t(`练过 ${list.length} 个`, `${list.length} ${list.length === 1 ? 'drill' : 'drills'} practiced`),
    passed > 0 && t(`过关 ${passed} 个`, `${passed} passed`),
    levels > 0 && t(`过了 ${levels} 级`, `${levels} ${levels === 1 ? 'level' : 'levels'} passed`),
  ].filter(Boolean);
  return all.join(t('，', ', ')) || t('勾了几条过关标准', 'a few checklist items checked');
};

/** 你的进度：带到别的手机、清除 */
export function Keep() {
  const mode = useSignal<Mode>('idle');
  const incoming = useSignal<ReturnType<typeof unpack>>(null);
  const text = useSignal('');
  const bad = useSignal(false);
  const field = useRef<HTMLTextAreaElement>(null);
  /** 离线要用的都存好了 */
  const stored = useSignal(false);
  useEffect(() => void navigator.serviceWorker?.ready.then(() => (stored.value = true)), []);
  const has = Object.keys(progress.value.drills).length > 0 || !!progress.value.exams;

  /** 打开的是带进度的链接：先问一句，再并进来。回答以前，链接留在地址栏里，中途刷新、更新、换个浏览器打开都还在 */
  useEffect(() => {
    const read = () => {
      if (!location.hash.startsWith('#p=')) return;
      const got = unpack(location.hash);
      // 从旧地址搬过来的（src/offline.ts），是自己的进度，不用再问一次
      if (got?.whole && location.search === '?moved') take(got.from);
      else {
        incoming.value = got;
        bad.value = !got;
        mode.value = got ? 'incoming' : 'paste';
      }
      document.getElementById('data')?.scrollIntoView();
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  useEffect(() => {
    if (mode.value === 'by-hand') field.current?.select();
    if (mode.value === 'paste') field.current?.focus({ preventScroll: true });
  }, [mode.value]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(backupUrl(progress.peek()));
      mode.value = 'copied';
    } catch {
      mode.value = 'by-hand';
    }
  };
  const leave = (to: Mode) => {
    // 在别的 App 里并进来的，链接留着：再选“在浏览器打开”，进度还能跟过去
    if (location.hash.startsWith('#p=')) history.replaceState(history.state, '', location.pathname + (to === 'done' && inApp() ? location.hash : '#data'));
    mode.value = to;
  };
  const take = (p: Progress) => {
    saveProgress(merge(progress.peek(), p));
    incoming.value = null;
    text.value = '';
    leave('done');
  };
  const paste = () => {
    const got = unpack(text.value);
    bad.value = !got;
    // 少了一截的、看不出全不全的，先说清楚再问
    if (got?.whole) take(got.from);
    else if (got) [incoming.value, mode.value] = [got, 'incoming'];
  };
  const cancel = (
    <button type="button" class="btn-line" onClick={() => leave('idle')}>
      {t('取消', 'Cancel')}
    </button>
  );

  return (
    <section aria-labelledby="data">
      <h2 id="data">{t('你的进度', 'Your progress')}</h2>
      <p>
        {t(
          '进度只存在这台设备的浏览器里，不上传，也没有统计代码。换手机、清除浏览器数据以前，先复制一份带走。',
          'Your progress stays in this device’s browser. Nothing is uploaded, and there’s no tracking code. Before you switch phones or clear your browser data, copy it and take it with you.',
        )}
      </p>

      <div class="keep" role="status">
        {mode.value === 'copied' && <p>{t('复制好了，是一条链接。发给自己，在另一台手机上打开，进度就能并过去。', 'Link copied. Send it to yourself and open it on your other phone to merge your progress there.')}</p>}
        {mode.value === 'done' && (
          <p>
            {canSave.value ? t('并好了。', 'Merged. ') : t('并进来了，但是浏览器不让这个网站保存，关掉页面就没了。', 'Merged, but this browser won’t let the site save, so it’s gone when you close the page. ')}
            {t(`现在${count(progress.value)}。`, `Now on this device: ${count(progress.value)}. `)}
            <a href={`${link.home()}#route`}>{t('去看路线', 'See the levels')}</a>
          </p>
        )}
        {mode.value === 'incoming' && incoming.value && (
          <>
            {incoming.value.whole === false ? (
              <p class="bad">
                {t(
                  `这条链接少了一截，只认出：${count(incoming.value.from)}。最好回到原来的手机，重新复制一次。`,
                  `This link is cut short. All we could read: ${count(incoming.value.from)}. If you can, go back to your old phone and copy it again.`,
                )}
              </p>
            ) : (
              <p>{t(`链接里有一份进度：${count(incoming.value.from)}。`, `This link holds saved progress: ${count(incoming.value.from)}.`)}</p>
            )}
            {incoming.value.whole === null && <p>{t('这条是旧版本复制的，少了一截也看不出来，先对一下数目。', 'It was copied from an older version, so we can’t tell if part of it is missing. Check the numbers first.')}</p>}
            {inApp() && (
              <p>
                {t(
                  '现在是在 App 里打开的，并进来也只留在这个 App 里。先点右上角的菜单，选“在浏览器打开”，再并进来。',
                  'You opened this inside an app, and progress merged here stays in that app. Open the menu and choose “Open in browser” before you merge.',
                )}
              </p>
            )}
            <p>{t('并进这台设备吗？同一个练习取最近一次，过关记录和勾过的标准不会丢。', 'Merge it into this device? For each drill we keep the most recent session. Passes and checked items are never lost.')}</p>
          </>
        )}
        {mode.value === 'clear' && <p>{t('全部进度都会清掉，找不回来。', 'This clears all your progress. You can’t get it back.')}</p>}
        {mode.value === 'cleared' && <p>{t('进度清掉了。', 'Progress cleared.')}</p>}
      </div>

      {mode.value === 'by-hand' && (
        <label class="keep-field">
          {t('这个浏览器不让自动复制。长按下面这段，自己复制：', 'This browser won’t copy for you. Press and hold the text below and copy it yourself:')}
          <textarea ref={field} readOnly rows={4} value={backupUrl(progress.value)} />
        </label>
      )}
      {mode.value === 'paste' && (
        <label class="keep-field">
          {t('把复制的链接贴在这里：', 'Paste the copied link here:')}
          <textarea ref={field} rows={4} value={text.value} aria-invalid={bad.value} aria-describedby="keep-bad" onInput={(e) => (text.value = e.currentTarget.value)} />
          <span id="keep-bad" class="bad" role="alert">
            {bad.value && t('这段文字里没有认得的进度，看看是不是没复制全。', 'We can’t find any progress in this text. Check that you copied all of it.')}
          </span>
        </label>
      )}

      <div class="keep-act">
        {mode.value === 'incoming' ? (
          <>
            <button type="button" class="btn" onClick={() => incoming.value && take(incoming.value.from)}>
              {t('并进来', 'Merge')}
            </button>
            {cancel}
          </>
        ) : mode.value === 'paste' ? (
          <>
            <button type="button" class="btn" onClick={paste}>
              {t('并进来', 'Merge')}
            </button>
            {cancel}
          </>
        ) : mode.value === 'clear' ? (
          <>
            <button
              type="button"
              class="btn-line danger"
              onClick={() => {
                saveProgress(EMPTY);
                half.set(null);
                leave('cleared');
              }}
            >
              {t('清掉', 'Clear it all')}
            </button>
            {cancel}
          </>
        ) : (
          <>
            {has && (
              <button type="button" class="btn-line" onClick={() => void copy()}>
                {t('复制进度', 'Copy progress')}
              </button>
            )}
            <button
              type="button"
              class="btn-line"
              onClick={() => {
                bad.value = false;
                mode.value = 'paste';
              }}
            >
              {t('粘贴进度', 'Paste progress')}
            </button>
            {has && (
              <button type="button" class="btn-line" onClick={() => (mode.value = 'clear')}>
                {t('清除进度', 'Clear progress')}
              </button>
            )}
          </>
        )}
      </div>

      <h3 id="install">{t('放到手机主屏幕', 'Add it to your home screen')}</h3>
      <p>
        {t('没信号也能打开，还能全屏显示。', 'It opens with no signal, and in full screen. ')}
        {stored.value && <b class="stored">{t('离线要用的，已经存好了。', 'Saved for offline use.')}</b>}
      </p>
      <ul class="install">
        <li>
          <b>{t('iPhone、iPad', 'iPhone, iPad')}</b>
          {t(
            '用 Safari 打开，点“共享”按钮，选“添加到主屏幕”。没看到“共享”，先点网址旁边的菜单按钮。列表里没有“添加到主屏幕”，就点“查看更多”。加好以后，趁有网从图标打开，翻到这里，等上面写着“已经存好了”，以后没信号也能开。',
            'Open this page in Safari, tap the Share button and choose “Add to Home Screen.” If you don’t see Share, tap the menu button next to the address first. If “Add to Home Screen” isn’t in the list, tap “View More.” Then open the new icon while you’re online, come back here and wait until it says “Saved for offline use” above. After that, it opens with no signal.',
          )}
        </li>
        <li>
          <b>{t('在 Safari 里练过的', 'If you’ve practiced in Safari')}</b>
          {t(
            '从图标打开的和 Safari 里的，各存各的。先在 Safari 里复制进度，再从图标打开，粘贴进去，教练的声音也要重新打开。以后都从图标进：一周没打开过的网站，Safari 会清掉它存的数据，从图标打开的不受影响。',
            'What you open from the icon and what you open in Safari keep separate data. Copy your progress in Safari, then open the icon, paste it there and turn the coach’s voice back on. From then on, use the icon. Safari clears the saved data of sites you haven’t opened for a week, but not if you open them from the icon.',
          )}
        </li>
        <li>
          <b>{t('安卓', 'Android')}</b>
          {t('在 Chrome 菜单里选“添加到主屏幕”。', 'In the Chrome menu, choose “Add to Home screen.”')}
        </li>
      </ul>
    </section>
  );
}
