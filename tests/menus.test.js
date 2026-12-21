import { describe, it, expect, beforeEach } from 'vitest';
import { openDb } from '../src/db.js';
import { getMenu, addDish, updateDish, deleteDish } from '../src/menus.js';
import { makeTestApp, addUser, loginAs } from './helpers.js';

describe('menu functions', () => {
  let db;
  beforeEach(() => { db = openDb(':memory:'); });

  it('returns null when there is no menu for the day', () => {
    expect(getMenu(db, '2026-12-21')).toBeNull();
  });

  it('creates the menu with the first dish and keeps its creation time', () => {
    addDish(db, '2026-12-21', { name: 'Chicken wrap' }, '2026-12-21 09:00');
    addDish(db, '2026-12-21', { name: 'Veggie bowl', description: 'vegetarian' }, '2026-12-21 09:30');
    const menu = getMenu(db, '2026-12-21');
    expect(menu.createdAt).toBe('2026-12-21 09:00');
    expect(menu.dishes.map((d) => d.name)).toEqual(['Chicken wrap', 'Veggie bowl']);
    expect(menu.dishes[1].description).toBe('vegetarian');
    expect(db.prepare('SELECT COUNT(*) AS n FROM menus').get().n).toBe(1);
  });

  it('requires a dish name', () => {
    expect(() => addDish(db, '2026-12-21', { name: '  ' }, '2026-12-21 09:00')).toThrow('Dish name is required');
    const id = addDish(db, '2026-12-21', { name: 'Soup' }, '2026-12-21 09:00');
    expect(() => updateDish(db, id, { name: '' })).toThrow('Dish name is required');
  });

  it('removes picks of a deleted dish', () => {
    const userId = db.prepare("INSERT INTO users (name, email, password_hash) VALUES ('Ana', 'a@x.com', 'x')").run().lastInsertRowid;
    const dishId = addDish(db, '2026-12-21', { name: 'Soup' }, '2026-12-21 09:00');
    db.prepare('INSERT INTO picks (user_id, date, dish_id) VALUES (?, ?, ?)').run(userId, '2026-12-21', dishId);
    deleteDish(db, dishId);
    expect(db.prepare('SELECT COUNT(*) AS n FROM picks').get().n).toBe(0);
    expect(getMenu(db, '2026-12-21').dishes).toEqual([]);
  });
});

describe('admin menu page', () => {
  async function setup() {
    const t = makeTestApp();
    await addUser(t.db, { name: 'Boss', email: 'boss@x.com', isAdmin: true });
    t.admin = await loginAs(t.app, 'boss@x.com');
    return t;
  }

  it('/admin goes to today\'s menu', async () => {
    const { admin } = await setup();
    const res = await admin.get('/admin');
    expect(res.headers.location).toBe('/admin/menu');
  });

  it('lets the admin add, edit and delete dishes for today', async () => {
    const { admin, db } = await setup();
    await admin.post('/admin/menu/dishes').type('form').send({ name: 'Chicken wrap', description: 'contains nuts' });
    let page = await admin.get('/admin/menu');
    expect(page.text).toContain('Chicken wrap');
    expect(page.text).toContain('contains nuts');
    expect(page.text).toContain('Monday 21 December');

    const dish = getMenu(db, '2026-12-21').dishes[0];
    expect(getMenu(db, '2026-12-21').createdAt).toBe('2026-12-21 09:00');
    await admin.post(`/admin/menu/dishes/${dish.id}`).type('form').send({ name: 'Chicken roll', description: '' });
    page = await admin.get('/admin/menu');
    expect(page.text).toContain('Chicken roll');
    expect(page.text).not.toContain('Chicken wrap');

    await admin.post(`/admin/menu/dishes/${dish.id}/delete`);
    page = await admin.get('/admin/menu');
    expect(page.text).not.toContain('Chicken roll');
  });

  it('shows an error for an empty dish name', async () => {
    const { admin } = await setup();
    const res = await admin.post('/admin/menu/dishes').type('form').send({ name: '' });
    expect(res.text).toContain('Dish name is required');
  });
});
