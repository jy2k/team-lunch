// Starts the real app: real database file, real clock, real Slack.
import 'dotenv/config';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { dbPath } from './config.js';
import { createApp } from './app.js';
import { openDb } from './db.js';
import { realSlack } from './slack.js';
import { checkCutoff } from './sender.js';

const file = dbPath();
mkdirSync(dirname(file), { recursive: true });
const db = openDb(file);

const app = createApp({
  db,
  slack: realSlack,
  now: () => new Date(),
  sessionSecret: process.env.SESSION_SECRET || 'dev-only-secret',
  // Online (Render sets NODE_ENV=production for us in render.yaml) the login cookie only travels over https.
  secureCookies: process.env.NODE_ENV === 'production',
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
