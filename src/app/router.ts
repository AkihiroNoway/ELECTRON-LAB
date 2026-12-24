import { useSyncExternalStore } from 'react';

/** ファイルを直接開いた場合も動くよう、URLのハッシュで画面を切り替える。 */
function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

const current = (): string => window.location.hash.replace(/^#\/?/, '');

export function useRoute(): string[] {
  const path = useSyncExternalStore(subscribe, current);
  return path.split('/').filter(Boolean).map(decodeURIComponent);
}

export const href = (...parts: string[]): string => `#/${parts.map(encodeURIComponent).join('/')}`;

export const navigate = (...parts: string[]): void => {
  window.location.hash = href(...parts).slice(1);
};
