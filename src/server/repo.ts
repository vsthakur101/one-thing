import type { Database } from 'better-sqlite3';
import type { Course, Ladder, ParkedThought, Session, Settings } from '@/lib/types';

export interface PersistedState {
  courses: Course[];
  sessions: Session[];
  thoughts: ParkedThought[];
  ladder: Ladder;
  settings: Settings;
  swapLog: { at: number; fromId: string; toId: string; reason: string }[];
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','queued','done')),
  deadline TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  url TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL
);
-- No foreign key on sessions: history stays even if a course is removed.
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  chapter_id TEXT,
  planned_minutes INTEGER NOT NULL,
  actual_minutes INTEGER NOT NULL,
  completed INTEGER NOT NULL,
  feeling INTEGER,
  date TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS thoughts (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS swap_log (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  reason TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(date);
CREATE INDEX IF NOT EXISTS idx_chapters_course ON chapters(course_id, position);
`;

export function migrate(db: Database): void {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  // Databases created before lesson links existed get the column added in place.
  const cols = db.prepare(`PRAGMA table_info(courses)`).all() as { name: string }[];
  if (!cols.some((c) => c.name === 'url')) {
    db.exec(`ALTER TABLE courses ADD COLUMN url TEXT NOT NULL DEFAULT ''`);
  }
}

const DEFAULT_LADDER: Ladder = { step: 0, completedInRow: 0, abandonedInRow: 0 };
const DEFAULT_SETTINGS: Settings = { ifThenCue: '', reason: '' };

/** Returns null when the database has never been written (fresh install). */
export function loadState(db: Database): PersistedState | null {
  const init = db.prepare(`SELECT value FROM kv WHERE key = 'initialized'`).get();
  if (!init) return null;

  const chapterRows = db
    .prepare(`SELECT id, course_id, title, done FROM chapters ORDER BY course_id, position`)
    .all() as { id: string; course_id: string; title: string; done: number }[];
  const byCourse = new Map<string, Course['chapters']>();
  for (const r of chapterRows) {
    const list = byCourse.get(r.course_id) ?? [];
    list.push({ id: r.id, title: r.title, done: r.done === 1 });
    byCourse.set(r.course_id, list);
  }

  const courses = (
    db
      .prepare(`SELECT id, title, status, deadline, created_at, url FROM courses ORDER BY created_at, rowid`)
      .all() as { id: string; title: string; status: Course['status']; deadline: string; created_at: number; url: string }[]
  ).map((c) => ({
    id: c.id,
    title: c.title,
    status: c.status,
    deadline: c.deadline,
    createdAt: c.created_at,
    url: c.url,
    chapters: byCourse.get(c.id) ?? [],
  }));

  const sessions = (
    db
      .prepare(
        `SELECT id, course_id, chapter_id, planned_minutes, actual_minutes, completed, feeling, date
         FROM sessions ORDER BY rowid`,
      )
      .all() as {
      id: string; course_id: string; chapter_id: string | null; planned_minutes: number;
      actual_minutes: number; completed: number; feeling: number | null; date: string;
    }[]
  ).map((s) => ({
    id: s.id,
    courseId: s.course_id,
    chapterId: s.chapter_id,
    plannedMinutes: s.planned_minutes,
    actualMinutes: s.actual_minutes,
    completed: s.completed === 1,
    feeling: s.feeling,
    date: s.date,
  }));

  const thoughts = (
    db.prepare(`SELECT id, text, created_at FROM thoughts ORDER BY created_at DESC, rowid DESC`).all() as {
      id: string; text: string; created_at: number;
    }[]
  ).map((t) => ({ id: t.id, text: t.text, createdAt: t.created_at }));

  const swapLog = (
    db.prepare(`SELECT at, from_id, to_id, reason FROM swap_log ORDER BY seq`).all() as {
      at: number; from_id: string; to_id: string; reason: string;
    }[]
  ).map((r) => ({ at: r.at, fromId: r.from_id, toId: r.to_id, reason: r.reason }));

  const kv = (key: string) =>
    (db.prepare(`SELECT value FROM kv WHERE key = ?`).get(key) as { value: string } | undefined)?.value;

  return {
    courses,
    sessions,
    thoughts,
    swapLog,
    ladder: { ...DEFAULT_LADDER, ...JSON.parse(kv('ladder') ?? '{}') },
    settings: { ...DEFAULT_SETTINGS, ...JSON.parse(kv('settings') ?? '{}') },
  };
}

/** Throws if the payload does not look like app state, so garbage never reaches the tables. */
export function assertState(s: unknown): asserts s is PersistedState {
  const o = s as Partial<PersistedState> | null;
  if (
    !o ||
    !Array.isArray(o.courses) ||
    !Array.isArray(o.sessions) ||
    !Array.isArray(o.thoughts) ||
    !Array.isArray(o.swapLog) ||
    typeof o.ladder !== 'object' ||
    typeof o.settings !== 'object'
  ) {
    throw new Error('Invalid state payload');
  }
}

/** Replaces everything in one transaction: either all of it is saved or none of it. */
export function saveState(db: Database, state: PersistedState): void {
  assertState(state);
  const tx = db.transaction((s: PersistedState) => {
    db.exec(`DELETE FROM chapters; DELETE FROM courses; DELETE FROM sessions; DELETE FROM thoughts; DELETE FROM swap_log;`);

    const insCourse = db.prepare(
      `INSERT INTO courses (id, title, status, deadline, created_at, url) VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const insChapter = db.prepare(
      `INSERT INTO chapters (id, course_id, title, done, position) VALUES (?, ?, ?, ?, ?)`,
    );
    for (const c of s.courses) {
      insCourse.run(c.id, c.title, c.status, c.deadline, c.createdAt, c.url ?? '');
      c.chapters.forEach((ch, i) => insChapter.run(ch.id, c.id, ch.title, ch.done ? 1 : 0, i));
    }

    const insSession = db.prepare(
      `INSERT INTO sessions (id, course_id, chapter_id, planned_minutes, actual_minutes, completed, feeling, date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const x of s.sessions) {
      insSession.run(x.id, x.courseId, x.chapterId, x.plannedMinutes, x.actualMinutes, x.completed ? 1 : 0, x.feeling, x.date);
    }

    // Stored newest first in the app; insert oldest first so rowid order matches time.
    const insThought = db.prepare(`INSERT INTO thoughts (id, text, created_at) VALUES (?, ?, ?)`);
    for (const t of [...s.thoughts].reverse()) insThought.run(t.id, t.text, t.createdAt);

    const insSwap = db.prepare(`INSERT INTO swap_log (at, from_id, to_id, reason) VALUES (?, ?, ?, ?)`);
    for (const w of s.swapLog) insSwap.run(w.at, w.fromId, w.toId, w.reason);

    const setKv = db.prepare(`INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`);
    setKv.run('ladder', JSON.stringify(s.ladder));
    setKv.run('settings', JSON.stringify(s.settings));
    setKv.run('initialized', '1');
  });
  tx(state);
}
