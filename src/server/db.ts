import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { migrate } from './repo';

let instance: Database.Database | null = null;

export function dbPath(): string {
  return process.env.ONE_THING_DB ?? path.join(process.cwd(), 'data', 'one-thing.db');
}

/** One shared connection per server process. Creates the file and folders on first use. */
export function getDb(): Database.Database {
  if (instance) return instance;
  const file = dbPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  migrate(db);
  dailyBackup(db, file);
  instance = db;
  return db;
}

/** At most one backup per day, kept next to the database in data/backups/. */
function dailyBackup(db: Database.Database, file: string): void {
  try {
    const dir = path.join(path.dirname(file), 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const target = path.join(dir, `one-thing-${stamp}.db`);
    if (fs.existsSync(target)) return;
    const hasData = db.prepare(`SELECT 1 FROM kv WHERE key = 'initialized'`).get();
    if (!hasData) return; // nothing worth backing up yet
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  } catch (e) {
    console.error('[one-thing] backup skipped:', e);
  }
}
