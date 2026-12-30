import { useSignal } from '@preact/signals';
import { canSave } from '../store/progress';

/** 浏览器不让存，或者存满了：第一次没存进去时说一声 */
export function NoSave() {
  const told = useSignal(false);
  if (canSave.value || told.value) return null;
  return (
    <p class="update" role="status">
      <span>浏览器不让保存，关掉页面进度就没了</span>
      <button type="button" onClick={() => (told.value = true)}>
        知道了
      </button>
    </p>
  );
}
