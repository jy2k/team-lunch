import { describe, it, expect } from 'vitest';
import { dbPath } from '../src/config.js';

describe('config', () => {
  it('keeps the database in data/lunch.db on your Mac', () => {
    expect(dbPath({})).toBe('data/lunch.db');
  });

  it('uses DB_PATH when the host sets it (Render\'s permanent disk)', () => {
    expect(dbPath({ DB_PATH: '/var/data/lunch.db' })).toBe('/var/data/lunch.db');
  });
});
