// The team member's "Today" page: see the menu and pick a dish.
import { Router } from 'express';
import { requireLogin } from '../middleware.js';
import { getMenu } from '../menus.js';
import { setPick, getPick } from '../picks.js';
import { dateString, stampString } from '../clock.js';
import { sendIfEveryonePicked } from '../sender.js';

const router = Router();

function renderToday(req, res, { error = null, success = null } = {}) {
  const db = req.app.locals.db;
  const today = dateString(req.app.locals.now());
  const menu = getMenu(db, today);
  res.render('today', {
    dishes: menu ? menu.dishes : [],
    myPick: getPick(db, req.user.id, today),
    error,
    success,
  });
}

router.get('/today', requireLogin, (req, res) => {
  // A one-time "Saved: ..." message left by the pick form
  const success = req.session.flash || null;
  delete req.session.flash;
  renderToday(req, res, { success });
});

router.post('/today/pick', requireLogin, async (req, res) => {
  const { db, slack, now } = req.app.locals;
  const today = dateString(now());
  try {
    setPick(db, req.user.id, today, req.body.dishId);
  } catch (err) {
    return renderToday(req, res, { error: err.message });
  }
  const dish = getMenu(db, today).dishes.find((d) => d.id === Number(req.body.dishId));
  req.session.flash = `Saved: ${dish.name}`;

  // If this was the last person we were waiting for, post the summary to Slack.
  // A Slack problem must never stop the pick from being saved, so errors are only logged.
  try {
    await sendIfEveryonePicked(db, slack, today, stampString(now()));
  } catch (err) {
    console.error('Could not send the summary:', err);
  }
  res.redirect('/today');
});

export default router;
