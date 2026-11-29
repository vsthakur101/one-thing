'use client';

import { motion } from 'framer-motion';
import { toDateStr, weeklyReview } from '@/lib/logic';
import { useStore } from '@/lib/store';

function dayLetter(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 3);
}

export default function Week() {
  const sessions = useStore((s) => s.sessions);
  const today = toDateStr();
  const r = weeklyReview(sessions, today);
  const max = Math.max(30, ...r.days.map((d) => d.minutes));
  const diff = r.totalMinutes - r.previousMinutes;

  return (
    <div className="mx-auto max-w-xl" data-testid="week-view">
      <p className="eyebrow">Last 7 days</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">
        {r.totalMinutes} <span className="text-2xl font-normal text-muted">minutes</span>
      </h1>
      <p className="mt-2 text-sm text-muted">
        {r.totalMinutes === 0
          ? 'Nothing yet this week. One 10-minute session changes that.'
          : r.previousMinutes === 0
            ? `You studied on ${r.daysStudied} of 7 days.`
            : `${diff >= 0 ? '+' : '\u2212'}${Math.abs(diff)} min vs the week before · studied on ${r.daysStudied} of 7 days.`}
      </p>

      <div className="card mt-8 p-5">
        <div className="flex h-36 items-end gap-2">
          {r.days.map((d) => (
            <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
              <span className="tabular text-[11px] text-muted">{d.minutes > 0 ? d.minutes : ''}</span>
              <motion.div
                className={`w-full rounded-md ${d.minutes > 0 ? 'bg-amber' : 'bg-white/[0.07]'}`}
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(d.minutes > 0 ? 6 : 3, (d.minutes / max) * 100)}%` }}
                transition={{ type: 'spring', stiffness: 120, damping: 22 }}
              />
              <span className={`text-[11px] ${d.date === today ? 'text-ink' : 'text-muted'}`}>{dayLetter(d.date)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Finished" value={`${r.completed}`} unit={r.completed === 1 ? 'session' : 'sessions'} />
        <Stat label="Stopped early" value={`${r.abandoned}`} unit={r.abandoned === 1 ? 'session' : 'sessions'} />
        <Stat label="How it felt" value={r.avgFeeling == null ? '\u2013' : r.avgFeeling.toFixed(1)} unit="/ 5" />
      </div>

      {r.bestDay && (
        <p className="mt-6 text-sm text-muted">
          Best day: <span className="text-ink">{new Date(r.bestDay.date + 'T00:00').toLocaleDateString(undefined, { weekday: 'long' })}</span>
          , {r.bestDay.minutes} min.
        </p>
      )}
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
