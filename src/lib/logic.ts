import type { Chapter, Course, Ladder, Session } from './types';

export const LADDER_STEPS = [10, 15, 20, 25, 30] as const;
export const COMPLETIONS_TO_LEVEL_UP = 3;
export const ABANDONS_TO_LEVEL_DOWN = 2;

export const initialLadder: Ladder = { step: 0, completedInRow: 0, abandonedInRow: 0 };

export function ladderMinutes(ladder: Ladder): number {
  return LADDER_STEPS[Math.min(Math.max(ladder.step, 0), LADDER_STEPS.length - 1)];
}

/** Move the ladder after a session: 3 completions in a row go up, 2 abandons in a row go down. */
export function applyOutcome(ladder: Ladder, completed: boolean): Ladder {
  const top = LADDER_STEPS.length - 1;
  if (completed) {
    const completedInRow = ladder.completedInRow + 1;
    if (completedInRow >= COMPLETIONS_TO_LEVEL_UP && ladder.step < top) {
      return { step: ladder.step + 1, completedInRow: 0, abandonedInRow: 0 };
    }
    return { ...ladder, completedInRow, abandonedInRow: 0 };
  }
  const abandonedInRow = ladder.abandonedInRow + 1;
  if (abandonedInRow >= ABANDONS_TO_LEVEL_DOWN && ladder.step > 0) {
    return { step: ladder.step - 1, completedInRow: 0, abandonedInRow: 0 };
  }
  return { ...ladder, abandonedInRow, completedInRow: 0 };
}

/** Local date as YYYY-MM-DD (not UTC, so late-night study counts for the right day). */
export function toDateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Whole days from a to b (b later = positive). */
export function daysBetween(a: string, b: string): number {
  const ms = parseDate(b).getTime() - parseDate(a).getTime();
  return Math.round(ms / 86_400_000);
}

export function addDays(dateStr: string, n: number): string {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export interface DailyPlan {
  /** First chapter not yet done, or null when the course is finished. */
  chapter: Chapter | null;
  /** Chapters to finish today to stay on track (always >= 1 while chapters remain). */
  chaptersToday: number;
  remaining: number;
  /** Days left including today. Never below 1. */
  daysLeft: number;
  overdue: boolean;
}

/** Remaining chapters divided by days left, rounded up. Deliberately a pure function. */
export function dailyPlan(course: Course, today: string): DailyPlan {
  const remainingChapters = course.chapters.filter((c) => !c.done);
  const remaining = remainingChapters.length;
  const rawDays = daysBetween(today, course.deadline) + 1;
  const overdue = rawDays < 1;
  const daysLeft = Math.max(rawDays, 1);
  return {
    chapter: remainingChapters[0] ?? null,
    chaptersToday: remaining === 0 ? 0 : Math.ceil(remaining / daysLeft),
    remaining,
    daysLeft,
    overdue,
  };
}

/**
 * How many chapters the straight-line plan says should be done by today, minus how many are.
 * The line runs from the day the course was added to its deadline. 0 when on track, ahead,
 * or past the deadline (the daily plan already says "finish what is left" then).
 */
export function behindBy(course: Course, today: string): number {
  const start = toDateStr(new Date(course.createdAt));
  const span = daysBetween(start, course.deadline);
  const elapsed = daysBetween(start, today);
  if (span <= 0 || elapsed <= 0 || elapsed >= span) return 0;
  const total = course.chapters.length;
  const done = course.chapters.filter((c) => c.done).length;
  const expected = Math.floor((total * elapsed) / span);
  return Math.max(0, expected - done);
}

export interface WeekDay {
  date: string;
  minutes: number;
}

export interface WeeklyReview {
  /** Oldest first, ending today. Always 7 entries. */
  days: WeekDay[];
  totalMinutes: number;
  previousMinutes: number;
  daysStudied: number;
  completed: number;
  abandoned: number;
  /** Average 1-5 rating of completed sessions that have one, or null. */
  avgFeeling: number | null;
  bestDay: WeekDay | null;
}

/** The last 7 days (today included) against the 7 before them. */
export function weeklyReview(sessions: Session[], today: string): WeeklyReview {
  const days: WeekDay[] = [];
  for (let i = 6; i >= 0; i--) days.push({ date: addDays(today, -i), minutes: 0 });
  const first = days[0].date;
  const prevFirst = addDays(first, -7);
  let previousMinutes = 0;
  let completed = 0;
  let abandoned = 0;
  const ratings: number[] = [];
  for (const s of sessions) {
    if (s.date >= first && s.date <= today) {
      days.find((d) => d.date === s.date)!.minutes += s.actualMinutes;
      if (s.completed) {
        completed += 1;
        if (s.feeling != null) ratings.push(s.feeling);
      } else abandoned += 1;
    } else if (s.date >= prevFirst && s.date < first) {
      previousMinutes += s.actualMinutes;
    }
  }
  const totalMinutes = days.reduce((a, d) => a + d.minutes, 0);
  const best = days.reduce<WeekDay | null>((b, d) => (d.minutes > (b?.minutes ?? 0) ? d : b), null);
  return {
    days,
    totalMinutes,
    previousMinutes,
    daysStudied: days.filter((d) => d.minutes > 0).length,
    completed,
    abandoned,
    avgFeeling: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null,
    bestDay: best,
  };
}

export function courseProgress(course: Course): number {
  if (course.chapters.length === 0) return 0;
  return course.chapters.filter((c) => c.done).length / course.chapters.length;
}

/** Consecutive days with at least one completed session, ending today or yesterday. */
export function streak(sessions: Session[], today: string): number {
  const days = new Set(sessions.filter((s) => s.completed).map((s) => s.date));
  let cursor = days.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (days.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function minutesToday(sessions: Session[], today: string): number {
  return sessions
    .filter((s) => s.date === today)
    .reduce((sum, s) => sum + s.actualMinutes, 0);
}

/**
 * Cleans a lesson link typed by the user.
 * Returns '' for empty input, a normalized http(s) URL when valid, or null when it is not
 * something safe to open (so `javascript:` and similar can never be stored).
 */
export function normalizeUrl(input: string): string | null {
  const t = input.trim();
  if (!t) return '';
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[a-z0-9.-]+:\d+/i.test(t);
  // Servers on your own machine (like a local course player) speak plain http.
  const local = /^(localhost|127\.0\.0\.1|\[::1\]|[^/:]+\.localhost)(:\d+)?(\/|$)/i.test(t);
  const withScheme = hasScheme ? t : `${local ? 'http' : 'https'}://${t}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Default deadline suggestion: two chapters per day-ish, at least a week out. */
export function suggestDeadline(chapterCount: number, today: string): string {
  return addDays(today, Math.max(7, Math.ceil(chapterCount / 1.5)));
}
