-- All the tables the app uses. "IF NOT EXISTS" makes this safe to run every start.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  orders_lunch INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1
);

-- One menu per day. created_at is when the first dish was added.
CREATE TABLE IF NOT EXISTS menus (
  date TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dishes (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL REFERENCES menus(date),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT ''
);

-- One pick per person per day. Deleting a dish deletes its picks.
CREATE TABLE IF NOT EXISTS picks (
  user_id INTEGER NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,
  dish_id INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, date)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- One row per day once we've tried to send the Slack summary.
CREATE TABLE IF NOT EXISTS summaries (
  date TEXT PRIMARY KEY,
  sent_at TEXT,
  last_error TEXT,
  attempted INTEGER NOT NULL DEFAULT 0
);
