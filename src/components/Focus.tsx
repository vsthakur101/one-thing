'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playChime, useCountdown } from '@/lib/hooks';
import { dailyPlan, ladderMinutes, toDateStr } from '@/lib/logic';
import { useStore } from '@/lib/store';
import Ring from './Ring';

interface Props {
  onExit: () => void;
}

type Phase = 'running' | 'confirm-stop' | 'checkin';

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export default function Focus({ onExit }: Props) {
  const active = useStore((s) => s.courses.find((c) => c.status === 'active'));
  const ladder = useStore((s) => s.ladder);
  const park = useStore((s) => s.park);
  const recordSession = useStore((s) => s.recordSession);

  // Snapshot at mount so the ladder moving after a save cannot change this session.
  const [planned] = useState(() => ladderMinutes(ladder));
  const [chapter] = useState(() => (active ? dailyPlan(active, toDateStr()).chapter : null));
  const total = planned * 60;

  const [phase, setPhase] = useState<Phase>('running');
  const [feeling, setFeeling] = useState<number | null>(null);
  const [markDone, setMarkDone] = useState(false);
  const [toast, setToast] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const onDone = useCallback(() => {
    playChime();
    setPhase('checkin');
  }, []);
  const timer = useCountdown(total, onDone);

  const save = (completed: boolean) => {
    if (!active) return onExit();
    recordSession({
      courseId: active.id,
      chapterId: chapter?.id ?? null,
      plannedMinutes: planned,
      actualMinutes: completed ? planned : Math.floor(timer.elapsedSeconds / 60),
      completed,
      feeling: completed ? feeling : null,
      markChapterDone: completed && markDone,
    });
    onExit();
  };

  const submitPark = () => {
    if (!draft.trim()) return;
    park(draft);
    setDraft('');
    setToast(true);
    inputRef.current?.blur();
    setTimeout(() => setToast(false), 1400);
  };

  // Keyboard first: Space pauses, P parks a thought, Esc ends the session.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = document.activeElement === inputRef.current;
      if (e.key === 'Escape') {
        if (typing) inputRef.current?.blur();
        else if (phase === 'running') {
          timer.pause();
          setPhase('confirm-stop');
        } else if (phase === 'confirm-stop') {
          setPhase('running');
          timer.resume();
        }
        return;
      }
      if (typing || phase !== 'running') return;
      if (e.code === 'Space') {
        e.preventDefault();
        timer.toggle();
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const progress = 1 - timer.remaining / total;
  const lastTen = phase === 'running' && timer.running && timer.remaining <= 10 && timer.remaining > 0;

  return (
    <motion.div
      className="fixed inset-0 z-30 flex flex-col items-center justify-between bg-bg px-6 py-10"
      initial={{ opacity: 0, scale: 1.02 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.99 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="text-center">
        <p className="eyebrow">{active?.title}</p>
        <h1 className="mt-2 max-w-md text-xl font-medium tracking-tight text-ink/90">
          {chapter?.title ?? 'Free study'}
        </h1>
      </div>

      <div className="flex flex-col items-center">
        <Ring progress={progress}>
          <span className={`tabular text-[76px] font-light leading-none tracking-tight sm:text-[88px] ${lastTen ? 'pulse-soft' : ''}`}>
            {fmt(timer.remaining)}
          </span>
          <span className="mt-3 text-xs text-muted">{timer.running ? 'Focus' : phase === 'running' ? 'Paused' : ''}</span>
        </Ring>
        {phase === 'running' && (
          <div className="mt-8 flex items-center gap-3">
            <button className="btn-ghost px-5 py-2 text-sm" onClick={timer.toggle}>
              {timer.running ? 'Pause' : 'Resume'}
            </button>
            {active?.url && (
              <a
                className="btn-ghost px-5 py-2 text-sm"
                href={active.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open lesson ↗
              </a>
            )}
          </div>
        )}
      </div>

      <div className="w-full max-w-md">
        <div className="relative">
          <input
            ref={inputRef}
            className="field text-center text-sm"
            placeholder="Park a thought (P), then Enter"
            value={draft}
            maxLength={80}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitPark()}
          />
          <div className="pointer-events-none absolute inset-x-0 -top-9 flex justify-center">
            <AnimatePresence>
              {toast && (
                <motion.span
                  className="rounded-full bg-amber-soft px-3 py-1 text-xs text-amber"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  Parked. Back to it.
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-muted">
          <kbd className="font-sans">Space</kbd> pause · <kbd className="font-sans">P</kbd> park a thought ·{' '}
          <kbd className="font-sans">Esc</kbd> end
        </p>
      </div>

      <AnimatePresence>
        {phase === 'confirm-stop' && (
          <Overlay key="stop">
            <h2 className="text-2xl font-semibold tracking-tight">Stop this session?</h2>
            <p className="mt-2 text-sm text-muted">
              It will count as abandoned. That is fine. Two in a row only lowers the next session by one step.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                className="btn-primary flex-1 py-3"
                onClick={() => {
                  setPhase('running');
                  timer.resume();
                }}
              >
                Keep going
              </button>
              <button className="btn-ghost flex-1 py-3" onClick={() => save(false)}>
                Stop
              </button>
            </div>
          </Overlay>
        )}
        {phase === 'checkin' && (
          <Overlay key="checkin">
            <p className="eyebrow">{planned} minutes done</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">How did that feel?</h2>
            <div className="mt-5 flex justify-between gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => setFeeling(n)}
                  className={`h-12 flex-1 rounded-xl border text-sm transition ${
                    feeling === n
                      ? 'border-amber bg-amber-soft text-amber'
                      : 'border-white/10 text-muted hover:border-white/25'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-muted">
              <span>Rough</span>
              <span>Smooth</span>
            </div>
            {chapter && (
              <label className="mt-5 flex cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#F2B35E]"
                  checked={markDone}
                  onChange={(e) => setMarkDone(e.target.checked)}
                />
                I finished &ldquo;{chapter.title}&rdquo;
              </label>
            )}
            <button className="btn-primary mt-6 w-full py-3.5" onClick={() => save(true)}>
              Save and finish
            </button>
          </Overlay>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      className="absolute inset-0 z-10 flex items-center justify-center bg-bg/80 p-6 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="card w-full max-w-sm bg-[#10131a] p-6"
        initial={{ y: 16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 16, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
