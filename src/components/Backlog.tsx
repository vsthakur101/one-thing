'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useRef, useState } from 'react';
import { courseProgress } from '@/lib/logic';
import { useStore } from '@/lib/store';
import CourseForm from './CourseForm';

const MIN_REASON = 8;

export default function Backlog() {
  const courses = useStore((s) => s.courses);
  const thoughts = useStore((s) => s.thoughts);
  const removeThought = useStore((s) => s.removeThought);
  const swapActive = useStore((s) => s.swapActive);
  const removeCourse = useStore((s) => s.removeCourse);
  const exportJson = useStore((s) => s.exportJson);
  const importJson = useStore((s) => s.importJson);

  const [formTitle, setFormTitle] = useState<string | null>(null);
  const [fromThought, setFromThought] = useState<string | null>(null);
  const [swapFor, setSwapFor] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const active = courses.find((c) => c.status === 'active');
  const queued = courses.filter((c) => c.status === 'queued');
  const done = courses.filter((c) => c.status === 'done');

  const download = () => {
    const blob = new Blob([exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `one-thing-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    const ok = importJson(await file.text());
    setImportMsg(ok ? 'Imported.' : 'That file is not a One Thing export.');
  };

  return (
    <div className="mx-auto max-w-xl space-y-10">
      <section>
        <p className="eyebrow">Active</p>
        {active ? (
          <div className="card mt-3 p-5">
            <p className="text-lg font-medium">{active.title}</p>
            <p className="mt-1 text-sm text-muted">
              {Math.round(courseProgress(active) * 100)}% done · the only course you work on right now
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">Nothing active. Go to Today to add one.</p>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between">
          <p className="eyebrow">Queued · locked</p>
          <button className="text-sm text-amber transition hover:brightness-110" onClick={() => { setFromThought(null); setFormTitle(''); }}>
            Add course
          </button>
        </div>
        {queued.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Empty. New ideas wait here until the active course is finished.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {queued.map((c) => (
              <li key={c.id} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <LockIcon />
                    <div>
                      <p className="font-medium">{c.title}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {c.chapters.length} chapters · locked until{' '}
                        {active ? `“${active.title}” is done` : 'you start it'}
                      </p>
                    </div>
                  </div>
                  <button className="text-xs text-muted transition hover:text-ink" onClick={() => removeCourse(c.id)}>
                    Remove
                  </button>
                </div>
                {active && (
                  <>
                    {swapFor === c.id ? (
                      <form
                        className="mt-4 space-y-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (reason.trim().length < MIN_REASON) return;
                          swapActive(c.id, reason);
                          setSwapFor(null);
                          setReason('');
                        }}
                      >
                        <input
                          autoFocus
                          className="field text-sm"
                          placeholder={`Why switch now? (at least ${MIN_REASON} characters)`}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                        <div className="flex gap-2">
                          <button type="submit" className="btn-primary px-4 py-2 text-sm" disabled={reason.trim().length < MIN_REASON}>
                            Confirm swap
                          </button>
                          <button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => { setSwapFor(null); setReason(''); }}>
                            Never mind
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button className="mt-3 text-xs text-muted underline-offset-4 transition hover:text-ink hover:underline" onClick={() => setSwapFor(c.id)}>
                        Swap in (needs a reason)
                      </button>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <p className="eyebrow">Parking Lot</p>
        {thoughts.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            Empty. During a session, press P to park a stray thought instead of acting on it.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            <AnimatePresence initial={false}>
              {thoughts.map((t) => (
                <motion.li
                  key={t.id}
                  layout
                  exit={{ opacity: 0, height: 0 }}
                  className="card flex items-center justify-between gap-3 px-4 py-3"
                >
                  <span className="text-sm">{t.text}</span>
                  <span className="flex shrink-0 gap-3 text-xs">
                    <button className="text-amber transition hover:brightness-110" onClick={() => { setFromThought(t.id); setFormTitle(t.text); }}>
                      Make it a course
                    </button>
                    <button className="text-muted transition hover:text-ink" onClick={() => removeThought(t.id)}>
                      Dismiss
                    </button>
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>

      {done.length > 0 && (
        <section>
          <p className="eyebrow">Finished</p>
          <ul className="mt-3 space-y-1.5 text-sm text-muted">
            {done.map((c) => (
              <li key={c.id}>{c.title}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="border-t border-white/[0.06] pt-6">
        <p className="eyebrow">Your data</p>
        <p className="mt-2 text-sm text-muted">Everything lives in this browser. Export a copy now and then.</p>
        <div className="mt-3 flex gap-3">
          <button className="btn-ghost px-4 py-2 text-sm" onClick={download}>
            Export JSON
          </button>
          <button className="btn-ghost px-4 py-2 text-sm" onClick={() => fileRef.current?.click()}>
            Import
          </button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
        </div>
        {importMsg && <p className="mt-2 text-xs text-muted">{importMsg}</p>}
      </section>

      <AnimatePresence>
        {formTitle !== null && (
          <CourseForm
            initialTitle={formTitle}
            onClose={() => setFormTitle(null)}
            onSaved={() => {
              if (fromThought) removeThought(fromThought);
              setFromThought(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="mt-1 shrink-0 text-muted">
      <rect x="3" y="7" width="10" height="7" rx="2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
