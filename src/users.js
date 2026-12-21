// Everything about people's accounts: creating them, checking logins, passwords.
import bcrypt from 'bcryptjs';

const MIN_PASSWORD = 8;

function hashPassword(password) {
  if (!password || password.length < MIN_PASSWORD) {
    throw new Error(`Password must be at least ${MIN_PASSWORD} characters`);
  }
  return bcrypt.hashSync(password, 10);
}

export function findUserByEmail(db, email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').trim());
}

export function findUserById(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function createUser(db, { name, email, password, isAdmin = false, ordersLunch = true }) {
  name = String(name || '').trim();
  email = String(email || '').trim();
  if (!name) throw new Error('Name is required');
  if (!email) throw new Error('Email is required');
  if (findUserByEmail(db, email)) throw new Error('That email is already in use');
  const hash = hashPassword(password);
  const result = db
    .prepare('INSERT INTO users (name, email, password_hash, is_admin, orders_lunch) VALUES (?, ?, ?, ?, ?)')
    .run(name, email, hash, isAdmin ? 1 : 0, ordersLunch ? 1 : 0);
  return Number(result.lastInsertRowid);
}

// Returns the user if the email + password are right and the account is active, otherwise null.
export function checkLogin(db, email, password) {
  const user = findUserByEmail(db, email);
  if (!user || !user.active) return null;
  return bcrypt.compareSync(String(password || ''), user.password_hash) ? user : null;
}

export function setPassword(db, userId, newPassword) {
  const hash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, userId);
}

// Used by "npm run create-admin": makes a new admin, or resets an existing person and makes them admin.
export function upsertAdmin(db, { name, email, password }) {
  const existing = findUserByEmail(db, email);
  if (!existing) return createUser(db, { name, email, password, isAdmin: true });
  setPassword(db, existing.id, password);
  db.prepare('UPDATE users SET is_admin = 1, active = 1 WHERE id = ?').run(existing.id);
  return existing.id;
}

// Everyone, active people first, then by name.
export function listUsers(db) {
  return db.prepare('SELECT * FROM users ORDER BY active DESC, name COLLATE NOCASE').all();
}

// Would this change leave nobody as an active admin?
function wouldRemoveLastAdmin(db, id) {
  const others = db
    .prepare('SELECT COUNT(*) AS n FROM users WHERE is_admin = 1 AND active = 1 AND id != ?')
    .get(id).n;
  const user = findUserById(db, id);
  return user && user.is_admin && user.active && others === 0;
}

export function updateUser(db, id, { name, email, isAdmin, ordersLunch }) {
  name = String(name || '').trim();
  email = String(email || '').trim();
  if (!name) throw new Error('Name is required');
  if (!email) throw new Error('Email is required');
  const sameEmail = findUserByEmail(db, email);
  if (sameEmail && sameEmail.id !== Number(id)) throw new Error('That email is already in use');
  if (!isAdmin && wouldRemoveLastAdmin(db, id)) throw new Error('There must be at least one admin');
  db.prepare('UPDATE users SET name = ?, email = ?, is_admin = ?, orders_lunch = ? WHERE id = ?')
    .run(name, email, isAdmin ? 1 : 0, ordersLunch ? 1 : 0, id);
}

// "Removing" someone: they can't log in and aren't waited for, but their history stays.
export function deactivateUser(db, id) {
  if (wouldRemoveLastAdmin(db, id)) throw new Error('There must be at least one admin');
  db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(id);
}

// Undo a removal: the person can log in again and is waited for again.
export function reactivateUser(db, id) {
  db.prepare('UPDATE users SET active = 1 WHERE id = ?').run(id);
}
