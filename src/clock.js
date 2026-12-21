// Turns a Date into the text formats the app uses everywhere.
// All times are the computer's local time.

const pad = (n) => String(n).padStart(2, '0');

// '2026-12-21'
export function dateString(now) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// '09:05'
export function timeString(now) {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

// '2026-12-21 09:05'
export function stampString(now) {
  return `${dateString(now)} ${timeString(now)}`;
}

// '2026-12-21' -> 'Monday 21 December'
export function prettyDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}
