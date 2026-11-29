import Database from 'better-sqlite3';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadState, migrate, saveState, type PersistedState } from './repo';

const sample = (): PersistedState => ({
  courses: [
    {
      id: 'c1', title: 'Python', status: 'active', deadline: '2026-12-31', createdAt: 100, url: 'https://example.com/python/lesson-1',
      chapters: [
        { id: 'a', title: 'One', done: true },
        { id: 'b', title: 'Two', done: false },
        { id: 'c', title: 'Three', done: false },
      ],
    },
    { id: 'c2', title: 'AI', status: 'queued', deadline: '2027-01-26', createdAt: 200, url: '', chapters: [{ id: 'd', title: 'Intro', done: false }] },
  ],
  sessions: [
    { id: 's1', courseId: 'c1', chapterId: 'a', plannedMinutes: 10, actualMinutes: 10, completed: true, feeling: 4, date: '2026-11-29' },
    { id: 's2', courseId: 'c1', chapterId: null, plannedMinutes: 10, actualMinutes: 3, completed: false, feeling: null, date: '2026-11-30' },
  ],
  thoughts: [
    { id: 't2', text: 'newest', createdAt: 2000 },
    { id: 't1', text: 'oldest', createdAt: 1000 },
  ],
  ladder: { step: 2, completedInRow: 1, abandonedInRow: 0 },
  settings: { ifThenCue: 'After breakfast, I open it.', reason: 'Build AI agents.' },
  swapLog: [{ at: 5, fromId: 'c1', toId: 'c2', reason: 'testing the log' }],
});

describe('sqlite repo', () => {
  let db: Database.Database;
  beforeEach(() => {
    db = new Database(':memory:');
    migrate(db);
  });

  it('returns null for a fresh database', () => {
    expect(loadState(db)).toBeNull();
  });

  it('round-trips the whole state exactly, preserving order', () => {
    const s = sample();
    saveState(db, s);
    expect(loadState(db)).toEqual(s);
  });

  it('a second save replaces the first (no duplicates, removals stick)', () => {
    saveState(db, sample());
    const next = sample();
    next.courses = [next.courses[0]];
    next.courses[0].chapters = next.courses[0].chapters.slice(0, 2);
    next.thoughts = [];
    saveState(db, next);
    const out = loadState(db)!;
    expect(out.courses).toHaveLength(1);
    expect(out.courses[0].chapters.map((c) => c.id)).toEqual(['a', 'b']);
    expect(out.thoughts).toEqual([]);
    expect(db.prepare('SELECT COUNT(*) n FROM chapters').get()).toEqual({ n: 2 });
  });

  it('keeps session history after its course is removed', () => {
    saveState(db, sample());
    const next = sample();
    next.courses = [];
    saveState(db, next);
    expect(loadState(db)!.sessions).toHaveLength(2);
  });

  it('rolls back everything if a save fails midway', () => {
    saveState(db, sample());
    const bad = sample();
    bad.courses[1].status = 'bogus' as never; // violates the CHECK constraint
    expect(() => saveState(db, bad)).toThrow();
    expect(loadState(db)).toEqual(sample()); // old data intact
  });

  it('adds the url column to a database created before lesson links existed', () => {
    const old = new Database(':memory:');
    old.exec(`
      CREATE TABLE courses (id TEXT PRIMARY KEY, title TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('active','queued','done')),
        deadline TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO courses VALUES ('x', 'Old course', 'active', '2026-12-31', 1);
      INSERT INTO kv VALUES ('initialized', '1');
    `);
    migrate(old); // must not throw, must keep the existing row
    const out = loadState(old)!;
    expect(out.courses[0]).toMatchObject({ id: 'x', title: 'Old course', url: '' });
    migrate(old); // running it twice is harmless
  });

  it('rejects payloads that are not app state', () => {
    expect(() => saveState(db, { courses: 'nope' } as never)).toThrow('Invalid state payload');
    expect(loadState(db)).toBeNull();
  });
});
