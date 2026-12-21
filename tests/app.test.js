import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { makeTestApp } from './helpers.js';
import { openDb } from '../src/db.js';

describe('app basics', () => {
  it('sends visitors who are not logged in to the login page', async () => {
    const { app } = makeTestApp();
    const res = await request(app).get('/');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login');
  });

  it('creates all the database tables', () => {
    const db = openDb(':memory:');
    const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r) => r.name);
    expect(names).toEqual(['dishes', 'menus', 'picks', 'settings', 'summaries', 'users']);
  });
});

describe('running online behind Render', () => {
  it('marks the login cookie as secure when secureCookies is on', async () => {
    const { createApp } = await import('../src/app.js');
    const { addUser } = await import('./helpers.js');
    const db = openDb(':memory:');
    await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    const app = createApp({ db, slack: {}, now: () => new Date(), secureCookies: true });
    const res = await request(app).post('/login').set('X-Forwarded-Proto', 'https')
      .type('form').send({ email: 'ana@x.com', password: 'password123' });
    expect(res.headers['set-cookie'][0]).toContain('Secure');
  });
});
