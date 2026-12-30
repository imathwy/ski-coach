import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { link } from '../router';
import { inChatApp } from '../session/device';
import { half } from '../session/session';
import { backupUrl, merge, unpack } from '../store/backup';
import { STAGES } from '../content';
import { EMPTY, Progress, canSave, passedStage, progress, saveProgress } from '../store/progress';

type Mode = 'idle' | 'copied' | 'by-hand' | 'paste' | 'incoming' | 'done' | 'clear';

const count = (p: Progress) => {
  const list = Object.values(p.drills);
  const passed = list.filter((l) => l.passed).length;
  const levels = STAGES.filter((s) => passedStage(p, s.id)).length;
  const all = [list.length > 0 && `练过 ${list.length} 个`, passed > 0 && `过关 ${passed} 个`, levels > 0 && `过了 ${levels} 级`].filter(Boolean);
  return all.join('，') || '勾了几条过关标准';
};

/** 你的进度：带到别的手机、清除 */
export function Keep() {
  const mode = useSignal<Mode>('idle');
  const incoming = useSignal<ReturnType<typeof unpack>>(null);
  const text = useSignal('');
  const bad = useSignal(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const has = Object.keys(progress.value.drills).length > 0 || !!progress.value.exams;

  /** 打开的是带进度的链接：先问一句，再并进来。回答以前，链接留在地址栏里，中途刷新、更新、换个浏览器打开都还在 */
  useEffect(() => {
    const read = () => {
      if (!location.hash.startsWith('#p=')) return;
      incoming.value = unpack(location.hash);
      bad.value = !incoming.value;
      mode.value = incoming.value ? 'incoming' : 'paste';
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
    if (location.hash.startsWith('#p=')) history.replaceState(history.state, '', `${location.pathname}#data`);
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
      取消
    </button>
  );

  return (
    <section aria-labelledby="data">
      <h2 id="data">你的进度</h2>
      <p>进度只存在这台设备的浏览器里，不上传，也没有统计代码。换手机、清除浏览器数据以前，先复制一份带走。</p>

      <div class="keep" role="status">
        {mode.value === 'copied' && <p>复制好了，是一条链接。发给自己，在另一台手机上打开，进度就能并过去。</p>}
        {mode.value === 'done' && (
          <p>
            {canSave.value ? '并好了' : '并进来了，但是浏览器不让这个网站保存，关掉页面就没了'}。现在{count(progress.value)}。<a href={`${link.home()}#route`}>去看路线</a>
          </p>
        )}
        {mode.value === 'incoming' && incoming.value && (
          <>
            {incoming.value.whole === false ? (
              <p class="bad">这条链接少了一截，只认出：{count(incoming.value.from)}。最好回到原来的手机，重新复制一次。</p>
            ) : (
              <p>链接里有一份进度：{count(incoming.value.from)}。</p>
            )}
            {incoming.value.whole === null && <p>这条是旧版本复制的，少了一截也看不出来，先对一下数目。</p>}
            {inChatApp() && <p>现在是在聊天软件里打开的，并进来也只存在它自己的浏览器里。先点右上角的菜单，选“在浏览器打开”，再并进来。</p>}
            <p>并进这台设备吗？同一个练习取最近一次，过关记录和勾过的标准不会丢。</p>
          </>
        )}
        {mode.value === 'clear' && <p>全部进度都会清掉，找不回来。</p>}
      </div>

      {mode.value === 'by-hand' && (
        <label class="keep-field">
          这个浏览器不让自动复制。长按下面这段，自己复制：
          <textarea ref={field} readOnly rows={4} value={backupUrl(progress.value)} />
        </label>
      )}
      {mode.value === 'paste' && (
        <label class="keep-field">
          把复制的链接贴在这里：
          <textarea ref={field} rows={4} value={text.value} aria-invalid={bad.value} aria-describedby="keep-bad" onInput={(e) => (text.value = e.currentTarget.value)} />
          <span id="keep-bad" class="bad" role="alert">
            {bad.value && '这段文字里没有认得的进度，看看是不是没复制全。'}
          </span>
        </label>
      )}

      <div class="keep-act">
        {mode.value === 'incoming' ? (
          <>
            <button type="button" class="btn" onClick={() => incoming.value && take(incoming.value.from)}>
              并进来
            </button>
            {cancel}
          </>
        ) : mode.value === 'paste' ? (
          <>
            <button type="button" class="btn" onClick={paste}>
              并进来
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
                leave('idle');
              }}
            >
              清掉
            </button>
            {cancel}
          </>
        ) : (
          <>
            {has && (
              <button type="button" class="btn-line" onClick={() => void copy()}>
                复制进度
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
              粘贴进度
            </button>
            {has && (
              <button type="button" class="btn-line" onClick={() => (mode.value = 'clear')}>
                清除进度
              </button>
            )}
          </>
        )}
      </div>

      <h3 id="install">放到手机主屏幕</h3>
      <p>没信号也能打开，还能全屏显示。</p>
      <ul class="install">
        <li>
          <b>iPhone、iPad</b>用 Safari 打开，点分享按钮，选“添加到主屏幕”。一周没打开过的网站，Safari 会清掉它存的数据，从主屏幕打开就不受影响。两边的数据是分开的：已经在 Safari 里练过，就先复制进度，再到主屏幕的“一趟”里粘贴。
        </li>
        <li>
          <b>安卓</b>在 Chrome 菜单里选“添加到主屏幕”。
        </li>
      </ul>
    </section>
  );
}
