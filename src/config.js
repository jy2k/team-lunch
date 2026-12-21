// Settings that come from the environment (the .env file on your Mac, or the host's settings online).

// Where the database file lives. On your Mac: data/lunch.db.
// On Render, DB_PATH points at the permanent disk so data survives restarts and new versions.
export function dbPath(env = process.env) {
  return env.DB_PATH || 'data/lunch.db';
}
