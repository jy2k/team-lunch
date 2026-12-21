import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { makeTestApp, addUser, loginAs } from './helpers.js';

describe('login, logout and password', () => {
  it('sends logged-out visitors from /today to /login', async () => {
    const { app } = makeTestApp();
    const res = await request(app).get('/today');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login');
  });

  it('shows the login page', async () => {
    const { app } = makeTestApp();
    const res = await request(app).get('/login');
    expect(res.status).toBe(200);
    expect(res.text).toContain('name="email"');
  });

  it('logs in and shows the person their page', async () => {
    const { app, db } = makeTestApp();
    await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    const agent = request.agent(app);
    const res = await agent.post('/login').type('form').send({ email: 'ana@x.com', password: 'password123' });
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/today');
    const page = await agent.get('/today');
    expect(page.status).toBe(200);
    expect(page.text).toContain('Ana');
  });

  it('shows an error for a wrong password', async () => {
    const { app, db } = makeTestApp();
    await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    const res = await request(app).post('/login').type('form').send({ email: 'ana@x.com', password: 'nope-nope' });
    expect(res.status).toBe(200);
    expect(res.text).toContain('Wrong email or password');
  });

  it('logs out', async () => {
    const { app, db } = makeTestApp();
    await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    const agent = await loginAs(app, 'ana@x.com');
    await agent.post('/logout');
    const res = await agent.get('/today');
    expect(res.headers.location).toBe('/login');
  });

  it('changes password only with the right current password', async () => {
    const { app, db } = makeTestApp();
    await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    const agent = await loginAs(app, 'ana@x.com');
    const bad = await agent.post('/password').type('form').send({ current: 'wrong-one', newPassword: 'brandnew123' });
    expect(bad.text).toContain('Current password is wrong');
    const good = await agent.post('/password').type('form').send({ current: 'password123', newPassword: 'brandnew123' });
    expect(good.text).toContain('Password changed');
    const again = await loginAs(app, 'ana@x.com', 'brandnew123');
    expect((await again.get('/today')).status).toBe(200);
  });

  it('rejects a too-short new password', async () => {
    const { app, db } = makeTestApp();
    await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    const agent = await loginAs(app, 'ana@x.com');
    const res = await agent.post('/password').type('form').send({ current: 'password123', newPassword: 'short' });
    expect(res.text).toContain('Password must be at least 8 characters');
  });
});
