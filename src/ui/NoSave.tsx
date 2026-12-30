import { useSignal } from '@preact/signals';
import { t } from '../lang';
import { canSave } from '../store/progress';

/** 浏览器不让存，或者存满了：第一次没存进去时说一声 */
export function NoSave() {
  const told = useSignal(false);
  if (canSave.value || told.value) return null;
  return (
    <p class="update" role="status">
      <span>{t('浏览器不让保存，关掉页面进度就没了', 'This browser won’t save. Close the page and your progress is gone')}</span>
      <button type="button" onClick={() => (told.value = true)}>
        {t('知道了', 'Got it')}
      </button>
    </p>
  );
}
