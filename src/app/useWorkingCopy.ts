import { useEffect } from 'react';

interface WorkingCopy {
  /** 保存済みの内容を読み込んで、編集を始められるようにする。 */
  open: (cancelled: () => boolean) => Promise<void>;
  /** 内容が変わるたびにchangedを呼ぶ。戻り値で購読をやめる。 */
  subscribe: (changed: () => void) => () => void;
  save: () => void;
}

const DELAY = 400;

/** 編集中の内容を読み込み、変更が落ち着いたら自動で保存する。keyが変わると開き直す。 */
export function useWorkingCopy(key: string, { open, subscribe, save }: WorkingCopy): void {
  useEffect(() => {
    let cancelled = false;
    let ready = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      timer = undefined;
      save();
    };
    void open(() => cancelled).then(() => {
      ready = !cancelled;
    });
    const unsubscribe = subscribe(() => {
      if (!ready) return;
      clearTimeout(timer);
      timer = setTimeout(flush, DELAY);
    });
    return () => {
      cancelled = true;
      unsubscribe();
      if (timer !== undefined) {
        clearTimeout(timer);
        flush();
      }
    };
    // 開く対象はkeyだけで決まる。
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
