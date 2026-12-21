// Tests for the problems found in the final review.
import { describe, it, expect } from 'vitest';
import { makeTestApp, addUser, loginAs } from './helpers.js';
import { addDish } from '../src/menus.js';
import { setSetting } from '../src/settings.js';
import { checkCutoff } from '../src/sender.js';
import { checkLogin } from '../src/users.js';

const DATE = '2026-12-21';
const HOOK = 'https://hooks.slack.com/services/T/B/x';
const at = (h, m) => new Date(2026, 11, 21, h, m);

async function setup({ webhook = true } = {}) {
  const t = makeTestApp();
  await addUser(t.db, { name: 'Boss', email: 'boss@x.com', isAdmin: true, ordersLunch: false });
  t.anaId = await addUser(t.db, { name: 'Ana', email: 'ana@x.com' });
  t.soup = addDish(t.db, DATE, { name: 'Soup' }, `${DATE} 08:00`);
  if (webhook) setSetting(t.db, 'slack_webhook_url', HOOK);
  t.admin = await loginAs(t.app, 'boss@x.com');
  return t;
}

describe('final review fixes', () => {
  it('a failed "Send now" in the morning still lets the cutoff post', async () => {
    const { admin, db, slack } = await setup();
    slack.fail = true;
    await admin.post('/admin/send');
    slack.fail = false;
    await checkCutoff(db, slack, at(11, 0));
    expect(slack.sent).toHaveLength(1);
  });

  it('a failed "everyone picked" send still lets the cutoff post', async () => {
    const { app, db, slack, soup } = await setup();
    slack.fail = true;
    const ana = await loginAs(app, 'ana@x.com');
    await ana.post('/today/pick').type('form').send({ dishId: String(soup) });
    slack.fail = false;
    await checkCutoff(db, slack, at(11, 0));
    expect(slack.sent).toHaveLength(1);
  });

  it('warns the admin when Slack is not connected', async () => {
    const { admin } = await setup({ webhook: false });
    const page = await admin.get('/admin/menu');
    expect(page.text).toContain("Slack isn't connected yet");
  });

  it('records a missing webhook at the cutoff and does not post later that day', async () => {
    const { admin, db, slack } = await setup({ webhook: false });
    await checkCutoff(db, slack, at(11, 0));
    let page = await admin.get('/admin/menu');
    expect(page.text).toContain('Add the Slack webhook in Settings first');
    setSetting(db, 'slack_webhook_url', HOOK);
    await checkCutoff(db, slack, at(16, 0));
    expect(slack.sent).toHaveLength(0);
  });

  it('the cutoff sends nothing when nobody is expected', async () => {
    const { db, slack, anaId } = await setup();
    db.prepare('UPDATE users SET orders_lunch = 0 WHERE id = ?').run(anaId);
    await checkCutoff(db, slack, at(11, 0));
    expect(slack.sent).toHaveLength(0);
  });

  it('a removed person can be restored', async () => {
    const { admin, db, anaId } = await setup();
    await admin.post(`/admin/team/${anaId}/deactivate`);
    let page = await admin.get('/admin/team');
    expect(page.text).toContain(`action="/admin/team/${anaId}/reactivate"`);
    await admin.post(`/admin/team/${anaId}/reactivate`);
    expect(checkLogin(db, 'ana@x.com', 'password123')).not.toBeNull();
  });

  it('keeps unticked boxes unticked when the edit form shows an error', async () => {
    const { admin, anaId } = await setup();
    const res = await admin.post(`/admin/team/${anaId}`).type('form')
      .send({ name: 'Ana', email: 'ana@x.com', newPassword: 'short' });
    expect(res.text).toContain('Password must be at least 8 characters');
    expect(res.text).not.toMatch(/name="ordersLunch"\s+checked/);
  });
});
