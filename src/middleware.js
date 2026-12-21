// Checks that run before a page: "are you logged in?" and "are you an admin?"
import { findUserById } from './users.js';

export function requireLogin(req, res, next) {
  const user = req.session.userId ? findUserById(req.app.locals.db, req.session.userId) : null;
  if (!user || !user.active) {
    // Not logged in, or the account was removed: start fresh.
    return req.session.destroy(() => res.redirect('/login'));
  }
  req.user = user;
  res.locals.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  requireLogin(req, res, () => {
    if (!req.user.is_admin) {
      return res.status(403).render('message', { title: 'Admins only', text: 'Only admins can see this page.' });
    }
    next();
  });
}
