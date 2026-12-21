// Opens the SQLite database file and makes sure all tables exist.
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

export function openDb(filename) {
  const db = new Database(filename);
  db.pragma('foreign_keys = ON');
  db.exec(schema);
  return db;
}
