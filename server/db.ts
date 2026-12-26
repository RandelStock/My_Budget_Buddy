import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { migrations } from './schema.ts';

export const dbPath = () => resolve(/* turbopackIgnore: true */ process.env.BUDGET_DB || './data/budget.db');

const g = globalThis as { __bbDb?: { path: string; db: DatabaseSync } };   // survives code reloads in development

export function db(): DatabaseSync {
  const path = dbPath();
  if (g.__bbDb?.path === path) return g.__bbDb.db;
  g.__bbDb?.db.close();
  mkdirSync(dirname(path), { recursive: true });
  const d = new DatabaseSync(path);
  d.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const at = (d.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  // An existing database is copied before it is upgraded
  if (at > 0 && at < migrations.length) {
    const dir = join(dirname(path), 'backups'), file = join(dir, `before-upgrade-v${at}-${Date.now()}.db`);
    mkdirSync(dir, { recursive: true }); d.prepare('VACUUM INTO ?').run(file);
  }
  for (let i = at; i < migrations.length; i++) {
    d.exec('BEGIN IMMEDIATE');
    try { d.exec(migrations[i]); d.exec(`PRAGMA user_version = ${i + 1}`); d.exec('COMMIT'); } catch (e) { d.exec('ROLLBACK'); throw e; }
  }
  g.__bbDb = { path, db: d };
  return d;
}

export function closeDb() { g.__bbDb?.db.close(); delete g.__bbDb; }

// All of it happens, or none of it
export function transaction<T>(fn: () => T): T {
  const d = db();
  d.exec('BEGIN IMMEDIATE');
  try { const r = fn(); d.exec('COMMIT'); return r; } catch (e) { d.exec('ROLLBACK'); throw e; }
}

const KEEP = 30;
// Copies the database into data/backups. Daily ones are pruned to the newest 30; named ones are never deleted.
export function backup(label = ''): string {
  const dir = join(dirname(dbPath()), 'backups'), n = new Date(), p = (x: number) => String(x).padStart(2, '0');
  const day = `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`;
  mkdirSync(dir, { recursive: true });
  const file = join(dir, label ? `${label}-${day}-${p(n.getHours())}${p(n.getMinutes())}${p(n.getSeconds())}-${n.getMilliseconds()}.db` : `daily-${day}.db`);
  if (existsSync(file)) return file;
  db().prepare('VACUUM INTO ?').run(file);
  if (!label) readdirSync(dir).filter(f => /^daily-.*\.db$/.test(f)).sort().slice(0, -KEEP).forEach(f => rmSync(join(dir, f)));
  return file;
}
