// Works out who we're waiting for, and writes the Slack summary text.
import { getMenu } from './menus.js';
import { getPicks } from './picks.js';
import { prettyDate } from './clock.js';

// People the app waits for: active and "orders lunch" ticked.
export function expectedPeople(db) {
  return db
    .prepare('SELECT * FROM users WHERE active = 1 AND orders_lunch = 1 ORDER BY name COLLATE NOCASE')
    .all();
}

// Expected people who haven't picked yet for this date.
export function missingPeople(db, date) {
  const pickedIds = new Set(getPicks(db, date).map((p) => p.userId));
  return expectedPeople(db).filter((u) => !pickedIds.has(u.id));
}

export function everyoneHasPicked(db, date) {
  const menu = getMenu(db, date);
  if (!menu || menu.dishes.length === 0) return false;
  if (expectedPeople(db).length === 0) return false;
  return missingPeople(db, date).length === 0;
}

// Example:
//   Lunch for Monday 21 December
//   • Chicken wrap (3): Ana, Ben, Chloe
//   • Veggie bowl (1): Dev
//   Didn't pick: Eli
export function buildSummaryText(db, date) {
  const menu = getMenu(db, date);
  const picks = getPicks(db, date); // already sorted by name
  const lines = [`Lunch for ${prettyDate(date)}`];
  for (const dish of menu ? menu.dishes : []) {
    const names = picks.filter((p) => p.dishId === dish.id).map((p) => p.name);
    lines.push(names.length ? `• ${dish.name} (${names.length}): ${names.join(', ')}` : `• ${dish.name} (0)`);
  }
  const missing = missingPeople(db, date).map((u) => u.name);
  if (missing.length) lines.push(`Didn't pick: ${missing.join(', ')}`);
  return lines.join('\n');
}
