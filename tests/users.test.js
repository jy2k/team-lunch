import { describe, it, expect, beforeEach } from 'vitest';
import { openDb } from '../src/db.js';
import { createUser, checkLogin, setPassword, upsertAdmin, findUserByEmail } from '../src/users.js';

let db;
beforeEach(() => { db = openDb(':memory:'); });

describe('users', () => {
  it('logs in with the right password and not with the wrong one', () => {
    createUser(db, { name: 'Ana', email: 'ana@x.com', password: 'password123' });
    expect(checkLogin(db, 'ana@x.com', 'password123').name).toBe('Ana');
    expect(checkLogin(db, 'ana@x.com', 'wrongpass1')).toBeNull();
    expect(checkLogin(db, 'nobody@x.com', 'password123')).toBeNull();
  });

  it('treats emails the same whatever the capital letters', () => {
    createUser(db, { name: 'Ana', email: 'Ana@X.com', password: 'password123' });
    expect(() => createUser(db, { name: 'Ana 2', email: 'ana@x.com', password: 'password123' }))
      .toThrow('That email is already in use');
    expect(checkLogin(db, 'ANA@x.com', 'password123')).not.toBeNull();
  });

  it('rejects passwords shorter than 8 characters', () => {
    expect(() => createUser(db, { name: 'Ana', email: 'ana@x.com', password: '1234567' }))
      .toThrow('Password must be at least 8 characters');
    const id = createUser(db, { name: 'Ana', email: 'ana@x.com', password: 'password123' });
    expect(() => setPassword(db, id, 'short')).toThrow('Password must be at least 8 characters');
  });

  it('upsertAdmin resets an existing person and makes them admin', () => {
    createUser(db, { name: 'Ana', email: 'ana@x.com', password: 'password123' });
    upsertAdmin(db, { name: 'Ana', email: 'ana@x.com', password: 'newpassword' });
    expect(checkLogin(db, 'ana@x.com', 'newpassword')).not.toBeNull();
    expect(findUserByEmail(db, 'ana@x.com').is_admin).toBe(1);
  });

  it('upsertAdmin creates a new admin', () => {
    upsertAdmin(db, { name: 'Boss', email: 'boss@x.com', password: 'password123' });
    expect(findUserByEmail(db, 'boss@x.com').is_admin).toBe(1);
  });

  it('does not let inactive people log in', () => {
    const id = createUser(db, { name: 'Ana', email: 'ana@x.com', password: 'password123' });
    db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(id);
    expect(checkLogin(db, 'ana@x.com', 'password123')).toBeNull();
  });
});
