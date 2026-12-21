// Starts the real app: real database file, real clock, real Slack.
import 'dotenv/config';
import { mkdirSync } from 'node:fs';
import { createApp } from './app.js';
import { openDb } from './db.js';
import { realSlack } from './slack.js';
import { checkCutoff } from './sender.js';

mkdirSync('data', { recursive: true });
const db = openDb('data/lunch.db');

const app = createApp({
  db,
  slack: realSlack,
  now: () => new Date(),
  sessionSecret: process.env.SESSION_SECRET || 'dev-only-secret',
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Team Lunch running at http://localhost:${port}`);
});

// Check the cutoff now (in case the computer was asleep at the cutoff) and then every minute.
function cutoffTick() {
  checkCutoff(db, realSlack, new Date()).catch((err) => console.error('Cutoff check failed:', err));
}
cutoffTick();
setInterval(cutoffTick, 60_000);
