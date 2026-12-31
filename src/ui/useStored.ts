import { useEffect } from 'preact/hooks';
import { progress } from '../store/progress';

/** 读存在手机里的东西。别的标签页可能改过，或者隔了一会儿才回到这一页，都再读一遍 */
export function useStored(read: () => void, also?: unknown) {
  useEffect(() => {
    read();
    window.addEventListener('storage', read);
    document.addEventListener('visibilitychange', read);
    return () => {
      window.removeEventListener('storage', read);
      document.removeEventListener('visibilitychange', read);
    };
  }, [progress.value, also]);
}
