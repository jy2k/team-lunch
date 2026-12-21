// Decides when to send the daily Slack summary, and makes sure it's sent at most once a day.
//
// The rules:
//  - "Send now" can be pressed any time and retried as often as needed.
//  - "Everyone picked" sends automatically, but if that try fails it leaves it to the cutoff.
//  - The cutoff gets one automatic try per day; after that, only "Send now" retries.
import { getSetting } from './settings.js';
import { getMenu } from './menus.js';
import { buildSummaryText, everyoneHasPicked, expectedPeople } from './summary.js';
import { dateString, timeString, stampString } from './clock.js';

export const DEFAULT_CUTOFF = '11:00';

export function getSummaryStatus(db, date) {
  const row = db.prepare('SELECT * FROM summaries WHERE date = ?').get(date);
  return {
    sentAt: row ? row.sent_at : null,
    lastError: row ? row.last_error : null,
    attempted: row ? row.attempted === 1 : false, // has the cutoff had its one try?
  };
}

// Save the outcome of a send (success time, or the error message).
function recordResult(db, date, { sentAt = null, error = null }) {
  db.prepare(
    `INSERT INTO summaries (date, sent_at, last_error) VALUES (?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET sent_at = excluded.sent_at, last_error = excluded.last_error`
  ).run(date, sentAt, error);
}

function markCutoffTried(db, date) {
  db.prepare(
    `INSERT INTO summaries (date, attempted) VALUES (?, 1)
     ON CONFLICT(date) DO UPDATE SET attempted = 1`
  ).run(date);
}

// Dates being sent right now, so two sends at the same moment can't both post.
const sending = new Set();

export async function sendSummary(db, slack, date, nowStamp) {
  if (getSummaryStatus(db, date).sentAt) return { sent: false, error: 'Already sent today' };
  if (sending.has(date)) return { sent: false, error: 'Already sending' };

  const menu = getMenu(db, date);
  if (!menu || menu.dishes.length === 0) return { sent: false, error: 'There is no menu today' };
  const webhook = getSetting(db, 'slack_webhook_url');
  if (!webhook) {
    const error = 'Add the Slack webhook in Settings first';
    recordResult(db, date, { error });
    return { sent: false, error };
  }

  sending.add(date);
  try {
    await slack.post(webhook, buildSummaryText(db, date));
    recordResult(db, date, { sentAt: nowStamp });
    return { sent: true };
  } catch (err) {
    recordResult(db, date, { error: err.message });
    return { sent: false, error: err.message };
  } finally {
    sending.delete(date);
  }
}

// Called after every pick. If a send already failed today, it doesn't retry on every pick:
// the cutoff (or "Send now") takes over.
export async function sendIfEveryonePicked(db, slack, date, nowStamp) {
  const status = getSummaryStatus(db, date);
  if (status.sentAt || status.lastError) return;
  if (!everyoneHasPicked(db, date)) return;
  await sendSummary(db, slack, date, nowStamp);
}

// Runs once a minute (and once when the app starts).
// Sends the summary if the cutoff time has passed and the cutoff hasn't had its try today.
export async function checkCutoff(db, slack, now) {
  const date = dateString(now);
  const cutoff = getSetting(db, 'cutoff_time', DEFAULT_CUTOFF);
  if (timeString(now) < cutoff) return;

  const menu = getMenu(db, date);
  if (!menu || menu.dishes.length === 0) return;
  // Menu went up after the cutoff: skip the automatic cutoff post today.
  if (menu.createdAt.slice(11) >= cutoff) return;
  // Nobody orders lunch today: nothing worth posting.
  if (expectedPeople(db).length === 0) return;

  const status = getSummaryStatus(db, date);
  if (status.sentAt || status.attempted) return;
  markCutoffTried(db, date);
  await sendSummary(db, slack, date, stampString(now));
}
