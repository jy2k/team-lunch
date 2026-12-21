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
