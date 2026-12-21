// Pages for logging in, logging out and changing your password.
import { Router } from 'express';
import { checkLogin, setPassword } from '../users.js';
import { requireLogin } from '../middleware.js';
import bcrypt from 'bcryptjs';

const router = Router();

router.get('/login', (req, res) => {
  res.render('login', { error: null, email: '' });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body;
  const user = checkLogin(req.app.locals.db, email, password);
  if (!user) {
    return res.render('login', { error: 'Wrong email or password', email: email || '' });
  }
  req.session.regenerate(() => {
    req.session.userId = user.id;
    res.redirect('/today');
  });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

router.get('/password', requireLogin, (req, res) => {
  res.render('password', { error: null, success: null });
});

router.post('/password', requireLogin, (req, res) => {
  const { current, newPassword } = req.body;
  if (!bcrypt.compareSync(String(current || ''), req.user.password_hash)) {
    return res.render('password', { error: 'Current password is wrong', success: null });
  }
  try {
    setPassword(req.app.locals.db, req.user.id, newPassword);
  } catch (err) {
    return res.render('password', { error: err.message, success: null });
  }
  res.render('password', { error: null, success: 'Password changed' });
});

export default router;
