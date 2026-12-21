// The daily menu: one menu per date, each with a list of dishes.

export function getMenu(db, date) {
  const menu = db.prepare('SELECT * FROM menus WHERE date = ?').get(date);
  if (!menu) return null;
  const dishes = db
    .prepare('SELECT id, name, description FROM dishes WHERE date = ? ORDER BY id')
    .all(date);
  return { date: menu.date, createdAt: menu.created_at, dishes };
}

function cleanName(name) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Dish name is required');
  return clean;
}

// Adds a dish. The first dish of the day also creates the menu, stamped with nowStamp.
export function addDish(db, date, { name, description = '' }, nowStamp) {
  const clean = cleanName(name);
  db.prepare('INSERT OR IGNORE INTO menus (date, created_at) VALUES (?, ?)').run(date, nowStamp);
  const result = db
    .prepare('INSERT INTO dishes (date, name, description) VALUES (?, ?, ?)')
    .run(date, clean, String(description || '').trim());
  return Number(result.lastInsertRowid);
}

export function updateDish(db, dishId, { name, description = '' }) {
  db.prepare('UPDATE dishes SET name = ?, description = ? WHERE id = ?')
    .run(cleanName(name), String(description || '').trim(), dishId);
}

// Deleting a dish also deletes anyone's pick of it (the database does this for us).
export function deleteDish(db, dishId) {
  db.prepare('DELETE FROM dishes WHERE id = ?').run(dishId);
}
