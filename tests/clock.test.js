import { describe, it, expect } from 'vitest';
import { dateString, timeString, stampString, prettyDate } from '../src/clock.js';

describe('clock helpers', () => {
  const d = new Date(2026, 11, 21, 9, 5);
  it('formats the date as YYYY-MM-DD', () => expect(dateString(d)).toBe('2026-12-21'));
  it('formats the time as HH:MM', () => expect(timeString(d)).toBe('09:05'));
  it('formats a timestamp', () => expect(stampString(d)).toBe('2026-12-21 09:05'));
  it('formats a pretty date', () => expect(prettyDate('2026-12-21')).toBe('Monday 21 December'));
});
