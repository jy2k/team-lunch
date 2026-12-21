import { describe, it, expect } from 'vitest';
import { makeTestApp, addUser, loginAs } from './helpers.js';
import { checkLogin } from '../src/users.js';

async function setup() {
  const t = makeTestApp();
  t.bossId = await addUser(t.db, { name: 'Boss', email: 'boss@x.com', isAdmin: true });
  t.admin = await loginAs(t.app, 'boss@x.com');
  return t;
}

describe('team management', () => {
  it('lets the admin add a person who can then log in', async () => {
    const { admin, db } = await setup();
    const res = await admin.post('/admin/team').type('form')
      .send({ name: 'Ana', email: 'ana@x.com', password: 'password123', ordersLunch: 'on' });
    expect(res.status).toBe(302);
    const list = await admin.get('/admin/team');
    expect(list.text).toContain('Ana');
    expect(list.text).toContain('ana@x.com');
    const ana = checkLogin(db, 'ana@x.com', 'password123');
    expect(ana.is_admin).toBe(0);
    expect(ana.orders_lunch).toBe(1);
  });

  it('treats an unticked "orders lunch" box as no', async () => {
    const { admin, db } = await setup();
    await admin.post('/admin/team').type('form').send({ name: 'Ana', email: 'ana@x.com', password: 'password123' });
    expect(checkLogin(db, 'ana@x.com', 'password123').orders_lunch).toBe(0);
  });

  it('shows an error for a duplicate email', async () => {
    const { admin } = await setup();
    const res = await admin.post('/admin/team').type('form')
      .send({ name: 'Boss 2', email: 'BOSS@x.com', password: 'password123' });
    expect(res.text).toContain('That email is already in use');
  });

  it('lets the admin edit a person and set a new password', async () => {
    const { admin, db } = await setup();
    const id = await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    const page = await admin.get(`/admin/team/${id}`);
    expect(page.text).toContain('value="Ana"');
    await admin.post(`/admin/team/${id}`).type('form')
      .send({ name: 'Ana B', email: 'ana@x.com', ordersLunch: 'on', newPassword: 'fresh-pass-1' });
    const user = checkLogin(db, 'ana@x.com', 'fresh-pass-1');
    expect(user.name).toBe('Ana B');
  });

  it('keeps the old password when the new password box is empty', async () => {
    const { admin, db } = await setup();
    const id = await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    await admin.post(`/admin/team/${id}`).type('form').send({ name: 'Ana', email: 'ana@x.com', newPassword: '' });
    expect(checkLogin(db, 'ana@x.com', 'password123')).not.toBeNull();
  });

  it('will not remove or demote the last admin', async () => {
    const { admin, bossId } = await setup();
    const del = await admin.post(`/admin/team/${bossId}/deactivate`);
    expect(del.text).toContain('There must be at least one admin');
    const demote = await admin.post(`/admin/team/${bossId}`).type('form').send({ name: 'Boss', email: 'boss@x.com' });
    expect(demote.text).toContain('There must be at least one admin');
  });

  it('allows removing an admin when another admin remains', async () => {
    const { admin, db } = await setup();
    const id = await addUser(db, { name: 'Cover', email: 'cover@x.com', isAdmin: true });
    const res = await admin.post(`/admin/team/${id}/deactivate`);
    expect(res.status).toBe(302);
    expect(checkLogin(db, 'cover@x.com', 'password123')).toBeNull();
  });

  it('stops a removed person from logging in', async () => {
    const { admin, db } = await setup();
    const id = await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    await admin.post(`/admin/team/${id}/deactivate`);
    expect(checkLogin(db, 'ana@x.com', 'password123')).toBeNull();
  });

  it('logs out a removed person who is still logged in', async () => {
    const { app, admin, db } = await setup();
    const id = await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    const ana = await loginAs(app, 'ana@x.com');
    expect((await ana.get('/today')).status).toBe(200);
    await admin.post(`/admin/team/${id}/deactivate`);
    const res = await ana.get('/today');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login');
  });

  it('blocks non-admins from admin pages', async () => {
    const { app, db } = await setup();
    await addUser(db, { name: 'Ana', email: 'ana@x.com' });
    const ana = await loginAs(app, 'ana@x.com');
    expect((await ana.get('/admin/team')).status).toBe(403);
    expect((await ana.post('/admin/team').type('form').send({ name: 'X', email: 'x@x.com', password: 'password123' })).status).toBe(403);
  });
});
