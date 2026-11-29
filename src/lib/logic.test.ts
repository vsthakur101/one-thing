import { describe, expect, it } from 'vitest';
import {
  addDays,
  applyOutcome,
  behindBy,
  courseProgress,
  dailyPlan,
  daysBetween,
  initialLadder,
  ladderMinutes,
  normalizeUrl,
  streak,
  weeklyReview,
} from './logic';
import type { Course, Session } from './types';

const mkCourse = (done: boolean[], deadline: string): Course => ({
  id: 'c1',
  title: 'Python',
  status: 'active',
  deadline,
  createdAt: 0,
  chapters: done.map((d, i) => ({ id: `ch${i}`, title: `Chapter ${i + 1}`, done: d })),
});

const mkSession = (date: string, completed = true): Session => ({
  id: date + completed,
  courseId: 'c1',
  chapterId: null,
  plannedMinutes: 10,
  actualMinutes: 10,
  completed,
  feeling: null,
  date,
});

describe('ladder', () => {
  it('starts at 10 minutes', () => {
    expect(ladderMinutes(initialLadder)).toBe(10);
  });

  it('moves up after 3 completions in a row', () => {
    let l = initialLadder;
    l = applyOutcome(l, true);
    l = applyOutcome(l, true);
    expect(ladderMinutes(l)).toBe(10);
    l = applyOutcome(l, true);
    expect(ladderMinutes(l)).toBe(15);
    expect(l.completedInRow).toBe(0);
  });

  it('an abandon resets the completion streak', () => {
    let l = applyOutcome(applyOutcome(initialLadder, true), true);
    l = applyOutcome(l, false);
    l = applyOutcome(l, true);
    expect(ladderMinutes(l)).toBe(10);
  });

  it('drops a step after 2 abandons in a row, but never below 10', () => {
    let l = { step: 2, completedInRow: 0, abandonedInRow: 0 };
    l = applyOutcome(l, false);
    expect(ladderMinutes(l)).toBe(20);
    l = applyOutcome(l, false);
    expect(ladderMinutes(l)).toBe(15);
    let floor = initialLadder;
    floor = applyOutcome(applyOutcome(floor, false), false);
    expect(ladderMinutes(floor)).toBe(10);
  });

  it('caps at 30 minutes', () => {
    let l = { step: 4, completedInRow: 2, abandonedInRow: 0 };
    l = applyOutcome(l, true);
    expect(ladderMinutes(l)).toBe(30);
  });
});

describe('dates', () => {
  it('computes days between and addDays across month ends', () => {
    expect(daysBetween('2026-11-29', '2026-12-05')).toBe(6);
    expect(addDays('2026-11-29', 3)).toBe('2026-12-02');
  });
});

describe('dailyPlan', () => {
  it('divides remaining chapters over days left, rounded up', () => {
    // 10 chapters, deadline 5 days from today inclusive => 2 per day
    const p = dailyPlan(mkCourse(Array(10).fill(false), '2026-12-03'), '2026-11-29');
    expect(p.daysLeft).toBe(5);
    expect(p.chaptersToday).toBe(2);
    expect(p.chapter?.id).toBe('ch0');
  });

  it('points at the first unfinished chapter', () => {
    const p = dailyPlan(mkCourse([true, true, false, false], '2026-12-10'), '2026-11-29');
    expect(p.chapter?.id).toBe('ch2');
    expect(p.remaining).toBe(2);
  });

  it('flags overdue courses and still gives a workable plan', () => {
    const p = dailyPlan(mkCourse([false, false, false], '2026-11-20'), '2026-11-29');
    expect(p.overdue).toBe(true);
    expect(p.daysLeft).toBe(1);
    expect(p.chaptersToday).toBe(3);
  });

  it('is finished when every chapter is done', () => {
    const p = dailyPlan(mkCourse([true, true], '2026-12-10'), '2026-11-29');
    expect(p.chapter).toBeNull();
    expect(p.chaptersToday).toBe(0);
    expect(courseProgress(mkCourse([true, true], 'x'))).toBe(1);
  });
});

describe('normalizeUrl', () => {
  it('accepts http(s) links, including localhost with a port', () => {
    expect(normalizeUrl('https://www.udemy.com/course/x/learn/lecture/1#overview')).toBe(
      'https://www.udemy.com/course/x/learn/lecture/1#overview',
    );
    expect(normalizeUrl('http://localhost:4321/')).toBe('http://localhost:4321/');
    // no scheme typed: local servers get http, everything else gets https
    expect(normalizeUrl('localhost:4321/lesson/6')).toBe('http://localhost:4321/lesson/6');
    expect(normalizeUrl('127.0.0.1:4199')).toBe('http://127.0.0.1:4199/');
    expect(normalizeUrl('localhost')).toBe('http://localhost/');
  });

  it('adds https:// when the scheme is missing and trims spaces', () => {
    expect(normalizeUrl('  example.com/learn ')).toBe('https://example.com/learn');
    expect(normalizeUrl('notlocalhost.com')).toBe('https://notlocalhost.com/');
  });

  it('treats empty input as "no link"', () => {
    expect(normalizeUrl('   ')).toBe('');
  });

  it('rejects anything that is not http(s)', () => {
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeUrl('data:text/html,<script>1</script>')).toBeNull();
    expect(normalizeUrl('file:///etc/passwd')).toBeNull();
    expect(normalizeUrl('http://')).toBeNull();
  });
});

describe('streak', () => {
  it('counts consecutive days ending today', () => {
    const s = [mkSession('2026-11-27'), mkSession('2026-11-28'), mkSession('2026-11-29')];
    expect(streak(s, '2026-11-29')).toBe(3);
  });

  it('keeps the streak alive until the end of today if yesterday was done', () => {
    const s = [mkSession('2026-11-27'), mkSession('2026-11-28')];
    expect(streak(s, '2026-11-29')).toBe(2);
  });

  it('breaks after a missed day and ignores abandoned sessions', () => {
    const s = [mkSession('2026-11-26'), mkSession('2026-11-28', false)];
    expect(streak(s, '2026-11-29')).toBe(0);
  });
});

describe('behindBy', () => {
  // Course added 2026-11-01 (local), 10 chapters, deadline 2026-11-11 => one chapter per day.
  const base = (done: number): Course => ({
    ...mkCourse(Array.from({ length: 10 }, (_, i) => i < done), '2026-11-11'),
    createdAt: new Date(2026, 10, 1, 9).getTime(),
  });
  it('is 0 on the first day and when on track', () => {
    expect(behindBy(base(0), '2026-11-01')).toBe(0);
    expect(behindBy(base(4), '2026-11-05')).toBe(0);
  });
  it('counts chapters missing against the straight line', () => {
    expect(behindBy(base(1), '2026-11-05')).toBe(3);
  });
  it('is 0 when ahead, or past the deadline', () => {
    expect(behindBy(base(9), '2026-11-05')).toBe(0);
    expect(behindBy(base(2), '2026-11-20')).toBe(0);
  });
  it('is 0 when the deadline is not after the start', () => {
    const c = { ...base(0), deadline: '2026-11-01' };
    expect(behindBy(c, '2026-11-01')).toBe(0);
  });
});

describe('weeklyReview', () => {
  const sess = (date: string, minutes: number, completed = true, feeling: number | null = null): Session => ({
    ...mkSession(date, completed),
    actualMinutes: minutes,
    feeling,
  });
  it('returns 7 days ending today, even with no sessions', () => {
    const r = weeklyReview([], '2026-11-29');
    expect(r.days).toHaveLength(7);
    expect(r.days[0].date).toBe('2026-11-23');
    expect(r.days[6].date).toBe('2026-11-29');
    expect(r.totalMinutes).toBe(0);
    expect(r.bestDay).toBeNull();
    expect(r.avgFeeling).toBeNull();
  });
  it('totals this week, compares to the week before, ignores older', () => {
    const r = weeklyReview(
      [
        sess('2026-11-29', 20, true, 4),
        sess('2026-11-29', 5, false),
        sess('2026-11-25', 10, true, 2),
        sess('2026-11-23', 15), // first day of window
        sess('2026-11-22', 30), // previous week
        sess('2026-11-16', 12), // previous week, first day
        sess('2026-11-15', 99), // too old
      ],
      '2026-11-29',
    );
    expect(r.totalMinutes).toBe(50);
    expect(r.previousMinutes).toBe(42);
    expect(r.daysStudied).toBe(3);
    expect(r.completed).toBe(3);
    expect(r.abandoned).toBe(1);
    expect(r.avgFeeling).toBe(3);
    expect(r.bestDay).toEqual({ date: '2026-11-29', minutes: 25 });
  });
});
