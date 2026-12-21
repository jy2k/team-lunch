import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { makeTestApp, addUser, loginAs } from './helpers.js';
import { addDish, deleteDish } from '../src/menus.js';
import { getPick, getPicks } from '../src/picks.js';

async function setup() {
  const t = makeTestApp();
  t.anaId = await addUser(t.db, { name: 'Ana', email: 'ana@x.com' });
  t.ana = await loginAs(t.app, 'ana@x.com');
  return t;
}

function todaysMenu(db) {
  return {
    wrap: addDish(db, '2026-12-21', { name: 'Chicken wrap' }, '2026-12-21 08:00'),
    bowl: addDish(db, '2026-12-21', { name: 'Veggie bowl', description: 'vegetarian' }, '2026-12-21 08:00'),
  };
}

describe('picking a meal', () => {
  it('says there is no menu yet', async () => {
    const { ana } = await setup();
    const page = await ana.get('/today');
    expect(page.text).toContain('No menu yet today');
  });

  it('shows the menu and "You haven\'t picked yet"', async () => {
    const { ana, db } = await setup();
    todaysMenu(db);
    const page = await ana.get('/today');
    expect(page.text).toContain('Chicken wrap');
    expect(page.text).toContain('vegetarian');
    expect(page.text).toContain("You haven't picked yet");
  });

  it('saves a pick and lets the person change it', async () => {
    const { ana, db, anaId } = await setup();
    const { wrap, bowl } = todaysMenu(db);
    const res = await ana.post('/today/pick').type('form').send({ dishId: String(bowl) });
    expect(res.status).toBe(302);
    let page = await ana.get('/today');
    expect(page.text).toContain('Saved: Veggie bowl');
    expect(page.text).toMatch(new RegExp(`value="${bowl}"\\s+checked`));

    await ana.post('/today/pick').type('form').send({ dishId: String(wrap) });
    expect(getPick(db, anaId, '2026-12-21')).toBe(wrap);
    expect(db.prepare('SELECT COUNT(*) AS n FROM picks').get().n).toBe(1);
  });

  it('rejects a dish that is not on today\'s menu', async () => {
    const { ana, db } = await setup();
    todaysMenu(db);
    const yesterday = addDish(db, '2026-12-20', { name: 'Old soup' }, '2026-12-20 08:00');
    for (const dishId of [String(yesterday), '99999', 'abc']) {
      const res = await ana.post('/today/pick').type('form').send({ dishId });
      expect(res.text).toContain("That dish is not on today&#39;s menu");
    }
    expect(db.prepare('SELECT COUNT(*) AS n FROM picks').get().n).toBe(0);
  });

  it('asks the person to pick again when their dish is deleted', async () => {
    const { ana, db } = await setup();
    const { bowl } = todaysMenu(db);
    await ana.post('/today/pick').type('form').send({ dishId: String(bowl) });
    deleteDish(db, bowl);
    const page = await ana.get('/today');
    expect(page.text).toContain("You haven't picked yet");
  });

  it('requires login to pick', async () => {
    const { app } = await setup();
    const res = await request(app).post('/today/pick').type('form').send({ dishId: '1' });
    expect(res.headers.location).toBe('/login');
  });

  it('lists today\'s picks of active people with their names', async () => {
    const { ana, db, anaId } = await setup();
    const { bowl } = todaysMenu(db);
    await ana.post('/today/pick').type('form').send({ dishId: String(bowl) });
    expect(getPicks(db, '2026-12-21')).toEqual([{ userId: anaId, name: 'Ana', dishId: bowl }]);
    db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(anaId);
    expect(getPicks(db, '2026-12-21')).toEqual([]);
  });
});
