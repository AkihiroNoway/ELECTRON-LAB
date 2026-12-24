import { useEffect } from 'react';
import { newId } from '../engine/circuit/build';
import { db } from '../storage/db';

const TICK_SECONDS = 15;
const IDLE_LIMIT_MS = 2 * 60 * 1000;

/** 画面が表示され、直近2分以内に操作があった時間だけを学習時間として数える。 */
export function useStudyTimer(context: string): void {
  useEffect(() => {
    const session = { id: newId('s'), at: Date.now(), context, seconds: 0 };
    let lastInput = Date.now();
    const touch = () => (lastInput = Date.now());
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
    events.forEach((name) => window.addEventListener(name, touch, { passive: true }));
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible' || Date.now() - lastInput > IDLE_LIMIT_MS) return;
      session.seconds += TICK_SECONDS;
      void db.sessions.put({ ...session });
    }, TICK_SECONDS * 1000);
    return () => {
      clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, touch));
    };
  }, [context]);
}
