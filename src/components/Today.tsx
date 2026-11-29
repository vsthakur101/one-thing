'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import {
  LADDER_STEPS,
  behindBy,
  courseProgress,
  dailyPlan,
  ladderMinutes,
  minutesToday,
  streak,
  toDateStr,
} from '@/lib/logic';
import { useStore } from '@/lib/store';
import CourseForm from './CourseForm';

interface Props {
  onStart: () => void;
}

export default function Today({ onStart }: Props) {
  const courses = useStore((s) => s.courses);
  const sessions = useStore((s) => s.sessions);
  const ladder = useStore((s) => s.ladder);
  const cue = useStore((s) => s.settings.ifThenCue);
  const setCue = useStore((s) => s.setIfThenCue);
  // `?? ''` covers data saved before this field existed.
  const reason = useStore((s) => s.settings.reason ?? '');
  const setReason = useStore((s) => s.setReason);
  const toggleChapter = useStore((s) => s.toggleChapter);
  const setCourseUrl = useStore((s) => s.setCourseUrl);

  const [showForm, setShowForm] = useState(false);
  const [showChapters, setShowChapters] = useState(false);
  const [editingCue, setEditingCue] = useState(false);
  const [cueDraft, setCueDraft] = useState(cue);
  const [editingReason, setEditingReason] = useState(false);
  const [reasonDraft, setReasonDraft] = useState(reason);
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [urlError, setUrlError] = useState(false);

  const today = toDateStr();
  const active = courses.find((c) => c.status === 'active');
  const minutes = ladderMinutes(ladder);
  const dayStreak = streak(sessions, today);
  const doneToday = minutesToday(sessions, today);
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  // Empty state: one sentence, one button.
  if (!active) {
    const finished = courses.some((c) => c.status === 'done');
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center text-center">
        <p className="eyebrow">{dateLabel}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
          {finished ? 'That one is done.' : 'Pick the one thing.'}
        </h1>
        <p className="mt-4 max-w-sm text-muted">
          {finished
            ? 'Choose the next course. Only one can be active at a time.'
            : 'One course, a list of chapters, and a finish date. The app plans every day after that.'}
        </p>
        <button className="btn-primary mt-8 px-8 py-3.5 text-base" onClick={() => setShowForm(true)}>
          {finished ? 'Add the next course' : 'Add your course'}
        </button>
        <AnimatePresence>{showForm && <CourseForm onClose={() => setShowForm(false)} />}</AnimatePresence>
      </div>
    );
  }

  const plan = dailyPlan(active, today);
  const progress = courseProgress(active);
  const behind = behindBy(active, today);

  // Opening the link inside the click handler keeps the browser from blocking it as a popup.
  const start = () => {
    if (active.url) window.open(active.url, '_blank', 'noopener,noreferrer');
    onStart();
  };

  return (
    <div className="mx-auto max-w-xl">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <p className="eyebrow">Today · {dateLabel}</p>

        <div className="mt-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-sm text-muted">{active.title}</p>
            {!editingUrl && (
              <span className="flex items-center gap-3 text-xs">
                {active.url ? (
                  <a
                    href={active.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber transition hover:brightness-110"
                  >
                    Open lesson ↗
                  </a>
                ) : null}
                <button
                  className="text-muted transition hover:text-ink"
                  onClick={() => {
                    setUrlDraft(active.url ?? '');
                    setUrlError(false);
                    setEditingUrl(true);
                  }}
                >
                  {active.url ? 'Edit link' : 'Add lesson link'}
                </button>
              </span>
            )}
          </div>
          {editingUrl && (
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (setCourseUrl(active.id, urlDraft)) setEditingUrl(false);
                else setUrlError(true);
              }}
            >
              <input
                autoFocus
                className="field text-sm"
                placeholder="https://… (leave empty to remove)"
                value={urlDraft}
                inputMode="url"
                onChange={(e) => {
                  setUrlDraft(e.target.value);
                  setUrlError(false);
                }}
                onKeyDown={(e) => e.key === 'Escape' && setEditingUrl(false)}
              />
              <button className="btn-primary px-4 text-sm" type="submit">
                Save
              </button>
            </form>
          )}
          {editingUrl && urlError && (
            <p className="mt-1.5 text-xs text-amber">Use a normal web address that starts with http or https.</p>
          )}
          <h1 className="mt-2 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-[44px]">
            {plan.chapter ? plan.chapter.title : 'All chapters done'}
          </h1>
          <div className="mt-5 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
              <motion.div
                className="h-full rounded-full bg-amber"
                initial={false}
                animate={{ width: `${progress * 100}%` }}
                transition={{ type: 'spring', stiffness: 120, damping: 24 }}
              />
            </div>
            <span className="tabular text-xs text-muted">
              {active.chapters.length - plan.remaining}/{active.chapters.length}
            </span>
          </div>
          <p className="mt-3 text-sm text-muted">
            {plan.overdue ? (
              <span className="text-amber">Past your finish date. Finish what is left today.</span>
            ) : (
              <>
                Aim for <span className="text-ink">{plan.chaptersToday}</span> chapter
                {plan.chaptersToday === 1 ? '' : 's'} today · {plan.daysLeft} day{plan.daysLeft === 1 ? '' : 's'} left
              </>
            )}
          </p>
          {behind > 0 && !plan.overdue && (
            <p data-testid="behind-banner" className="mt-3 rounded-xl border border-amber/25 bg-amber/[0.06] px-4 py-3 text-sm text-ink/90">
              {behind} chapter{behind === 1 ? '' : 's'} behind the plan. Today&apos;s target already includes the
              catch-up. Small steps still count.
            </p>
          )}
        </div>

        <div className="mt-6">
          {editingReason ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setReason(reasonDraft);
                setEditingReason(false);
              }}
            >
              <input
                autoFocus
                className="field text-sm"
                maxLength={140}
                placeholder="Why are you doing this? One sentence, your own words."
                value={reasonDraft}
                onChange={(e) => setReasonDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setEditingReason(false)}
              />
              <button className="btn-primary px-4 text-sm" type="submit">
                Save
              </button>
            </form>
          ) : (
            <button
              className="w-full border-l-2 border-amber/40 pl-3 text-left text-sm leading-relaxed text-ink/70 transition hover:border-amber hover:text-ink"
              onClick={() => {
                setReasonDraft(reason);
                setEditingReason(true);
              }}
            >
              {reason || <span className="text-muted">Add your reason: why are you studying this?</span>}
            </button>
          )}
        </div>

        <div className="card mt-6 p-5">
          <p className="eyebrow">If-then cue</p>
          {editingCue ? (
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setCue(cueDraft.trim());
                setEditingCue(false);
              }}
            >
              <input
                autoFocus
                className="field"
                placeholder="After breakfast, I open this chapter."
                value={cueDraft}
                onChange={(e) => setCueDraft(e.target.value)}
              />
              <button className="btn-primary px-4 text-sm" type="submit">
                Save
              </button>
            </form>
          ) : (
            <button
              className="mt-2 w-full text-left text-[15px] text-ink/90 transition hover:text-ink"
              onClick={() => {
                setCueDraft(cue);
                setEditingCue(true);
              }}
            >
              {cue || <span className="text-muted">Add one: &ldquo;After breakfast, I open this chapter.&rdquo;</span>}
            </button>
          )}
        </div>

        <button
          className="btn-primary mt-6 w-full py-5 text-lg disabled:opacity-40"
          onClick={start}
          disabled={!plan.chapter}
        >
          Start {minutes} minutes
        </button>

        <div className="mt-6 grid grid-cols-3 gap-3">
          <Stat label="Streak" value={`${dayStreak}`} unit={dayStreak === 1 ? 'day' : 'days'} />
          <Stat label="Today" value={`${doneToday}`} unit="min" />
          <div className="card p-4">
            <p className="eyebrow">Session ladder</p>
            <div className="mt-3 flex items-center gap-1.5">
              {LADDER_STEPS.map((m, i) => (
                <span
                  key={m}
                  title={`${m} min`}
                  className={`h-2 flex-1 rounded-full ${i <= ladder.step ? 'bg-amber' : 'bg-white/[0.09]'}`}
                />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">{ladder.completedInRow}/3 to level up</p>
          </div>
        </div>

        <button
          className="mt-8 text-sm text-muted transition hover:text-ink"
          onClick={() => setShowChapters((v) => !v)}
        >
          {showChapters ? 'Hide chapters' : `All chapters (${active.chapters.length})`}
        </button>
        <AnimatePresence initial={false}>
          {showChapters && (
            <motion.ul
              className="mt-3 space-y-1 overflow-hidden"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
            >
              {active.chapters.map((ch) => (
                <li key={ch.id}>
                  <button
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-white/[0.04]"
                    onClick={() => toggleChapter(active.id, ch.id)}
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                        ch.done ? 'border-amber bg-amber text-[#1a1306]' : 'border-white/20'
                      }`}
                    >
                      {ch.done && (
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                          <path d="M2.5 6.2 5 8.6l4.5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    <span className={ch.done ? 'text-muted line-through' : ''}>{ch.title}</span>
                  </button>
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="card p-4">
      <p className="eyebrow">{label}</p>
      <p className="tabular mt-2 text-2xl font-semibold">
        {value} <span className="text-sm font-normal text-muted">{unit}</span>
      </p>
    </div>
  );
}
