'use client';

import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { daysBetween, normalizeUrl, suggestDeadline, toDateStr } from '@/lib/logic';
import { useStore } from '@/lib/store';

interface Props {
  initialTitle?: string;
  onClose: () => void;
  onSaved?: () => void;
}

export default function CourseForm({ initialTitle = '', onClose, onSaved }: Props) {
  const addCourse = useStore((s) => s.addCourse);
  const hasActive = useStore((s) => s.courses.some((c) => c.status === 'active'));
  const today = toDateStr();

  const [title, setTitle] = useState(initialTitle);
  const [raw, setRaw] = useState('');
  const [link, setLink] = useState('');
  const [deadlineTouched, setDeadlineTouched] = useState(false);
  const [deadline, setDeadline] = useState(suggestDeadline(10, today));

  const chapters = useMemo(
    () => raw.split('\n').map((l) => l.trim()).filter(Boolean),
    [raw],
  );

  // Until the user picks a date, keep suggesting one based on chapter count.
  const effectiveDeadline = deadlineTouched ? deadline : suggestDeadline(chapters.length || 10, today);
  const days = Math.max(daysBetween(today, effectiveDeadline) + 1, 1);
  const perDay = chapters.length ? Math.ceil(chapters.length / days) : 0;
  const linkOk = normalizeUrl(link) !== null;
  const valid = title.trim().length > 0 && chapters.length > 0 && effectiveDeadline >= today && linkOk;

  const submit = () => {
    if (!valid) return;
    addCourse({ title, chapters, deadline: effectiveDeadline, url: link });
    onSaved?.();
    onClose();
  };

  return (
    <motion.div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        className="card w-full max-w-lg bg-[#10131a] p-6"
        initial={{ y: 24, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      >
        <p className="eyebrow">{hasActive ? 'Add to backlog' : 'Your one thing'}</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">
          {hasActive ? 'Queue a course' : 'What are you studying?'}
        </h2>

        <div className="mt-5 space-y-4">
          <input
            autoFocus
            className="field"
            placeholder="Course name, e.g. Python for Everybody"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div>
            <textarea
              className="field min-h-[150px] resize-y font-mono text-sm"
              placeholder={'One chapter per line\n1. Variables\n2. Loops\n3. Functions'}
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
            />
            <p className="mt-1.5 text-xs text-muted">
              {chapters.length} chapter{chapters.length === 1 ? '' : 's'}
            </p>
          </div>
          <div>
            <input
              className="field text-sm"
              placeholder="Lesson link (optional): Start opens it for you"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              inputMode="url"
              aria-invalid={!linkOk}
            />
            {!linkOk && <p className="mt-1.5 text-xs text-amber">Use a normal web address that starts with http or https.</p>}
          </div>
          <div className="flex items-center gap-3">
            <label className="text-sm text-muted" htmlFor="deadline">
              Finish by
            </label>
            <input
              id="deadline"
              type="date"
              min={today}
              className="field !w-auto"
              value={effectiveDeadline}
              onChange={(e) => {
                setDeadlineTouched(true);
                setDeadline(e.target.value);
              }}
            />
          </div>
          {perDay > 0 && (
            <p className="text-sm text-muted">
              That is about <span className="text-ink">{perDay}</span> chapter{perDay === 1 ? '' : 's'} a day for{' '}
              {days} day{days === 1 ? '' : 's'}.
            </p>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button className="btn-ghost px-4 py-2.5 text-sm" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary px-6 py-2.5 text-sm" disabled={!valid} onClick={submit}>
            {hasActive ? 'Add to backlog' : 'Make it my one thing'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
