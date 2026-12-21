// Shared helpers for tests: a fresh app with an in-memory database,
// a fake Slack that records messages, and quick ways to add and log in users.
import request from 'supertest';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';

export function fakeSlack() {
  return {
    sent: [],
    fail: false,
    delayMs: 0,
    async post(url, text) {
      if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
      if (this.fail) throw new Error('Slack said no');
      this.sent.push({ url, text });
    },
  };
}

export function makeTestApp({ now = new Date(2026, 11, 21, 9, 0) } = {}) {
  const db = openDb(':memory:');
  const slack = fakeSlack();
  const clock = { now };
  const app = createApp({ db, slack, now: () => clock.now });
  return { app, db, slack, clock };
}

export async function addUser(db, { name, email, password = 'password123', isAdmin = false, ordersLunch = true }) {
  const { createUser } = await import('../src/users.js');
  return createUser(db, { name, email, password, isAdmin, ordersLunch });
}

export async function loginAs(app, email, password = 'password123') {
  const agent = request.agent(app);
  await agent.post('/login').type('form').send({ email, password });
  return agent;
}
