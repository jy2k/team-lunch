// Run with: npm run create-admin
// Creates an admin account, or resets the password of an existing one.
import { createInterface } from 'node:readline/promises';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import 'dotenv/config';
import { dbPath } from '../src/config.js';
import { openDb } from '../src/db.js';
import { upsertAdmin } from '../src/users.js';

// Read answers one line at a time (works when typing, and when answers are piped in).
const rl = createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();
async function ask(question) {
  process.stdout.write(question);
  const { value } = await lines.next();
  return (value ?? '').trim();
}
const name = await ask('Name: ');
const email = await ask('Email: ');
const password = await ask('Password (at least 8 characters): ');
rl.close();

const file = dbPath();
mkdirSync(dirname(file), { recursive: true });
const db = openDb(file);
try {
  upsertAdmin(db, { name, email, password });
  console.log(`Admin ready: ${email}`);
} catch (err) {
  console.error(`Could not create admin: ${err.message}`);
  process.exitCode = 1;
}
