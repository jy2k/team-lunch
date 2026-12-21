// Admin pages: today's menu, the team, and settings.
import { Router } from 'express';
import { requireAdmin } from '../middleware.js';
import { getMenu, addDish, updateDish, deleteDish } from '../menus.js';
import { dateString, stampString, prettyDate } from '../clock.js';
import { getPicks } from '../picks.js';
import { missingPeople } from '../summary.js';
import { sendSummary, getSummaryStatus, DEFAULT_CUTOFF } from '../sender.js';
import { getSetting, setSetting } from '../settings.js';
import { listUsers, createUser, findUserById, updateUser, deactivateUser, reactivateUser, setPassword } from '../users.js';

const router = Router();
router.use('/admin', requireAdmin);

// A ticked checkbox is sent as "on"; an unticked one isn't sent at all.
const ticked = (value) => value === 'on';

// ----- Today's menu -----

router.get('/admin', (req, res) => res.redirect('/admin/menu'));

function renderMenu(req, res, { error = null, success = null } = {}) {
  const db = req.app.locals.db;
  const today = dateString(req.app.locals.now());
  const menu = getMenu(db, today);
  const dishes = menu ? menu.dishes : [];
  const dishName = (id) => (dishes.find((d) => d.id === id) || {}).name;
  res.render('admin-menu', {
    prettyToday: prettyDate(today),
    dishes,
    picks: getPicks(db, today).map((p) => ({ name: p.name, dish: dishName(p.dishId) })),
    missing: missingPeople(db, today).map((u) => u.name),
    status: getSummaryStatus(db, today),
    webhookMissing: !getSetting(db, 'slack_webhook_url'),
    error,
    success,
  });
}

router.get('/admin/menu', (req, res) => {
  // A one-time message left by "Send now"
  const flash = req.session.adminFlash || {};
  delete req.session.adminFlash;
  renderMenu(req, res, flash);
});

router.post('/admin/send', async (req, res) => {
  const { db, slack, now } = req.app.locals;
  const result = await sendSummary(db, slack, dateString(now()), stampString(now()));
  req.session.adminFlash = result.sent ? { success: 'Sent to Slack' } : { error: result.error };
  res.redirect('/admin/menu');
});

router.post('/admin/menu/dishes', (req, res) => {
  const now = req.app.locals.now();
  try {
    addDish(req.app.locals.db, dateString(now), req.body, stampString(now));
  } catch (err) {
    return renderMenu(req, res, { error: err.message });
  }
  res.redirect('/admin/menu');
});

router.post('/admin/menu/dishes/:id', (req, res) => {
  try {
    updateDish(req.app.locals.db, Number(req.params.id), req.body);
  } catch (err) {
    return renderMenu(req, res, { error: err.message });
  }
  res.redirect('/admin/menu');
});

router.post('/admin/menu/dishes/:id/delete', (req, res) => {
  deleteDish(req.app.locals.db, Number(req.params.id));
  res.redirect('/admin/menu');
});

// ----- Team -----

function renderTeam(req, res, { error = null, success = null, form = {} } = {}) {
  res.render('admin-team', { people: listUsers(req.app.locals.db), error, success, form });
}

router.get('/admin/team', (req, res) => {
  renderTeam(req, res, { success: req.query.saved ? 'Saved' : null });
});

router.post('/admin/team', (req, res) => {
  const { name, email, password, isAdmin, ordersLunch } = req.body;
  try {
    createUser(req.app.locals.db, { name, email, password, isAdmin: ticked(isAdmin), ordersLunch: ticked(ordersLunch) });
  } catch (err) {
    return renderTeam(req, res, { error: err.message, form: req.body });
  }
  res.redirect('/admin/team?saved=1');
});

function findPersonOr404(req, res) {
  const person = findUserById(req.app.locals.db, Number(req.params.id));
  if (!person) res.status(404).render('message', { title: 'Not found', text: 'That person does not exist.' });
  return person;
}

router.get('/admin/team/:id', (req, res) => {
  const person = findPersonOr404(req, res);
  if (person) res.render('admin-person', { person, error: null });
});

router.post('/admin/team/:id', (req, res) => {
  const person = findPersonOr404(req, res);
  if (!person) return;
  const db = req.app.locals.db;
  const { name, email, isAdmin, ordersLunch, newPassword } = req.body;
  try {
    // Check the password first so a bad one doesn't leave half the changes saved.
    if (newPassword && newPassword.length < 8) throw new Error('Password must be at least 8 characters');
    updateUser(db, person.id, { name, email, isAdmin: ticked(isAdmin), ordersLunch: ticked(ordersLunch) });
    if (newPassword) setPassword(db, person.id, newPassword);
  } catch (err) {
    const submitted = { id: person.id, name, email, is_admin: ticked(isAdmin) ? 1 : 0, orders_lunch: ticked(ordersLunch) ? 1 : 0 };
    return res.render('admin-person', { person: submitted, error: err.message });
  }
  res.redirect('/admin/team?saved=1');
});

router.post('/admin/team/:id/reactivate', (req, res) => {
  const person = findPersonOr404(req, res);
  if (!person) return;
  reactivateUser(req.app.locals.db, person.id);
  res.redirect('/admin/team?saved=1');
});

router.post('/admin/team/:id/deactivate', (req, res) => {
  const person = findPersonOr404(req, res);
  if (!person) return;
  try {
    deactivateUser(req.app.locals.db, person.id);
  } catch (err) {
    return renderTeam(req, res, { error: err.message });
  }
  res.redirect('/admin/team?saved=1');
});

// ----- Settings -----

function renderSettings(req, res, { error = null, success = null, form = null } = {}) {
  const db = req.app.locals.db;
  res.render('admin-settings', {
    cutoffTime: form ? form.cutoffTime : getSetting(db, 'cutoff_time', DEFAULT_CUTOFF),
    slackWebhookUrl: form ? form.slackWebhookUrl : getSetting(db, 'slack_webhook_url'),
    error,
    success,
  });
}

router.get('/admin/settings', (req, res) => renderSettings(req, res));

router.post('/admin/settings', (req, res) => {
  const cutoffTime = String(req.body.cutoffTime || '').trim();
  const slackWebhookUrl = String(req.body.slackWebhookUrl || '').trim();
  const form = { cutoffTime, slackWebhookUrl };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cutoffTime)) {
    return renderSettings(req, res, { error: 'Use a time like 11:00', form });
  }
  if (slackWebhookUrl && !slackWebhookUrl.startsWith('https://hooks.slack.com/')) {
    return renderSettings(req, res, { error: "That doesn't look like a Slack webhook address", form });
  }
  const db = req.app.locals.db;
  setSetting(db, 'cutoff_time', cutoffTime);
  setSetting(db, 'slack_webhook_url', slackWebhookUrl);
  renderSettings(req, res, { success: 'Settings saved' });
});

export default router;
