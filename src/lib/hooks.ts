'use client';

import { useEffect, useRef, useState } from 'react';
import { databaseReady } from './serverStorage';
import { useStore } from './store';

export type LoadStatus = 'loading' | 'ready' | 'error';

/** Loads the app state from the local database once on the client. */
export function useHydrated(): LoadStatus {
  const [status, setStatus] = useState<LoadStatus>('loading');
  useEffect(() => {
    Promise.resolve(useStore.persist.rehydrate()).then(() =>
      // rehydrate() swallows load errors, so ask the storage layer whether the read worked.
      setStatus(databaseReady() ? 'ready' : 'error'),
    );
  }, []);
  return status;
}

/**
 * Countdown based on timestamps, not tick counting, so background-tab throttling
 * cannot make the timer drift.
 */
export function useCountdown(totalSeconds: number, onDone: () => void) {
  const [remaining, setRemaining] = useState(totalSeconds);
  const [running, setRunning] = useState(true);
  const endAt = useRef(Date.now() + totalSeconds * 1000);
  const left = useRef(totalSeconds * 1000);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const finished = useRef(false);

  useEffect(() => {
    if (!running) return;
    endAt.current = Date.now() + left.current;
    const id = setInterval(() => {
      const ms = Math.max(endAt.current - Date.now(), 0);
      left.current = ms;
      setRemaining(Math.ceil(ms / 1000));
      if (ms <= 0 && !finished.current) {
        finished.current = true;
        clearInterval(id);
        doneRef.current();
      }
    }, 250);
    return () => clearInterval(id);
  }, [running]);

  return {
    remaining,
    running,
    pause: () => {
      left.current = Math.max(endAt.current - Date.now(), 0);
      setRunning(false);
    },
    resume: () => setRunning(true),
    toggle: () => {
      if (running) {
        left.current = Math.max(endAt.current - Date.now(), 0);
        setRunning(false);
      } else setRunning(true);
    },
    elapsedSeconds: totalSeconds - remaining,
  };
}

/** One soft two-note chime. Uses WebAudio so there is no asset to ship. */
export function playChime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [523.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + i * 0.22;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 1.5);
    });
  } catch {
    /* audio blocked; the visual end state still shows */
  }
}
