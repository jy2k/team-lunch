import { describe, it, expect, beforeEach } from 'vitest';
import { openDb } from '../src/db.js';
import { createUser } from '../src/users.js';
import { addDish } from '../src/menus.js';
import { setPick } from '../src/picks.js';
import { buildSummaryText, everyoneHasPicked, expectedPeople } from '../src/summary.js';

const DATE = '2026-12-21';
let db;
const person = (name, opts = {}) =>
  createUser(db, { name, email: `${name.toLowerCase()}@x.com`, password: 'password123', ...opts });

beforeEach(() => { db = openDb(':memory:'); });

describe('summary text', () => {
  it('matches the example from the design exactly', () => {
    // Added in this order, so ids are Chloe=1, Ana=2, Ben=3, Dev=4, Eli=5
    ['Chloe', 'Ana', 'Ben', 'Dev', 'Eli'].forEach((n) => person(n));
    const wrap = addDish(db, DATE, { name: 'Chicken wrap' }, `${DATE} 08:00`);
    const bowl = addDish(db, DATE, { name: 'Veggie bowl' }, `${DATE} 08:00`);
    // Names must come out A→Z even though Chloe was added first
    for (const id of [1, 2, 3]) setPick(db, id, DATE, wrap);
    setPick(db, 4, DATE, bowl);
    expect(buildSummaryText(db, DATE)).toBe(
      'Lunch for Monday 21 December\n' +
      '• Chicken wrap (3): Ana, Ben, Chloe\n' +
      '• Veggie bowl (1): Dev\n' +
      "Didn't pick: Eli"
    );
  });

  it('shows dishes nobody picked and leaves out the "Didn\'t pick" line when everyone picked', () => {
    const ana = person('Ana');
    const soup = addDish(db, DATE, { name: 'Soup' }, `${DATE} 08:00`);
    addDish(db, DATE, { name: 'Salad' }, `${DATE} 08:00`);
    setPick(db, ana, DATE, soup);
    expect(buildSummaryText(db, DATE)).toBe('Lunch for Monday 21 December\n• Soup (1): Ana\n• Salad (0)');
  });

  it('does not list people who don\'t order lunch, or removed people, as missing', () => {
    person('Ana', { ordersLunch: false });
    const gone = person('Gone');
    db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(gone);
    addDish(db, DATE, { name: 'Soup' }, `${DATE} 08:00`);
    expect(buildSummaryText(db, DATE)).not.toContain("Didn't pick");
    expect(expectedPeople(db)).toEqual([]);
  });
});

describe('everyoneHasPicked', () => {
  it('is false when there is no menu', () => {
    person('Ana');
    expect(everyoneHasPicked(db, DATE)).toBe(false);
  });

  it('is false when nobody is expected', () => {
    person('Ana', { ordersLunch: false });
    addDish(db, DATE, { name: 'Soup' }, `${DATE} 08:00`);
    expect(everyoneHasPicked(db, DATE)).toBe(false);
  });

  it('becomes true once the last expected person picks', () => {
    const ana = person('Ana');
    const ben = person('Ben');
    person('Boss', { ordersLunch: false });
    const soup = addDish(db, DATE, { name: 'Soup' }, `${DATE} 08:00`);
    setPick(db, ana, DATE, soup);
    expect(everyoneHasPicked(db, DATE)).toBe(false);
    setPick(db, ben, DATE, soup);
    expect(everyoneHasPicked(db, DATE)).toBe(true);
  });
});
