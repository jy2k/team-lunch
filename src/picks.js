// Who picked what: one pick per person per day.

export function setPick(db, userId, date, dishId) {
  const dish = db.prepare('SELECT id FROM dishes WHERE id = ? AND date = ?').get(Number(dishId), date);
  if (!dish) throw new Error("That dish is not on today's menu");
  db.prepare(
    `INSERT INTO picks (user_id, date, dish_id) VALUES (?, ?, ?)
     ON CONFLICT(user_id, date) DO UPDATE SET dish_id = excluded.dish_id`
  ).run(userId, date, dish.id);
}

export function getPick(db, userId, date) {
  const row = db.prepare('SELECT dish_id FROM picks WHERE user_id = ? AND date = ?').get(userId, date);
  return row ? row.dish_id : null;
}

// Every active person's pick for the day, with their name.
export function getPicks(db, date) {
  return db
    .prepare(
      `SELECT users.id AS userId, users.name AS name, picks.dish_id AS dishId
       FROM picks JOIN users ON users.id = picks.user_id
       WHERE picks.date = ? AND users.active = 1
       ORDER BY users.name COLLATE NOCASE`
    )
    .all(date);
}
