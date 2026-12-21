import { describe, it, expect } from 'vitest';
import { makeTestApp, addUser, loginAs } from './helpers.js';
import { addDish } from '../src/menus.js';
import { setSetting } from '../src/settings.js';
import { sendSummary, getSummaryStatus } from '../src/sender.js';

const DATE = '2026-12-21';
const HOOK = 'https://hooks.slack.com/services/T/B/x';

async function setup({ webhook = true } = {}) {
  const t = makeTestApp();
  await addUser(t.db, { name: 'Boss', email: 'boss@x.com', isAdmin: true, ordersLunch: false });
  await addUser(t.db, { name: 'Ana', email: 'ana@x.com' });
  await addUser(t.db, { name: 'Ben', email: 'ben@x.com' });
  t.soup = addDish(t.db, DATE, { name: 'Soup' }, `${DATE} 08:00`);
  t.salad = addDish(t.db, DATE, { name: 'Salad' }, `${DATE} 08:00`);
  if (webhook) setSetting(t.db, 'slack_webhook_url', HOOK);
  t.admin = await loginAs(t.app, 'boss@x.com');
  t.ana = await loginAs(t.app, 'ana@x.com');
  t.ben = await loginAs(t.app, 'ben@x.com');
  return t;
}

const pick = (agent, dishId) => agent.post('/today/pick').type('form').send({ dishId: String(dishId) });

describe('sending the Slack summary', () => {
  it('posts once when the last expected person picks, and not again on a change', async () => {
    const { ana, ben, slack, soup, salad } = await setup();
    await pick(ana, soup);
    expect(slack.sent).toHaveLength(0);
    await pick(ben, salad);
    expect(slack.sent).toHaveLength(1);
    expect(slack.sent[0].url).toBe(HOOK);
    expect(slack.sent[0].text.startsWith('Lunch for Monday 21 December')).toBe(true);
    await pick(ben, soup);
    expect(slack.sent).toHaveLength(1);
  });

  it('"Send now" posts once, even if pressed twice', async () => {
    const { admin, slack } = await setup();
    const first = await admin.post('/admin/send');
    expect(first.headers.location).toBe('/admin/menu');
    let page = await admin.get('/admin/menu');
    expect(page.text).toContain('Sent to Slack');
    expect(page.text).toContain('Summary sent at 09:00');
    await admin.post('/admin/send');
    expect(slack.sent).toHaveLength(1);
    page = await admin.get('/admin/menu');
    expect(page.text).toContain('Already sent today');
  });

  it('never posts twice when two sends happen at the same moment', async () => {
    const { db, slack } = await setup();
    slack.delayMs = 20;
    await Promise.all([sendSummary(db, slack, DATE, `${DATE} 10:59`), sendSummary(db, slack, DATE, `${DATE} 11:00`)]);
    expect(slack.sent).toHaveLength(1);
  });

  it('asks for the webhook when Slack is not set up yet', async () => {
    const { admin, slack } = await setup({ webhook: false });
    await admin.post('/admin/send');
    const page = await admin.get('/admin/menu');
    expect(page.text).toContain('Add the Slack webhook in Settings first');
    expect(slack.sent).toHaveLength(0);
  });

  it('shows a Slack error and lets the admin retry', async () => {
    const { admin, slack, db } = await setup();
    slack.fail = true;
    await admin.post('/admin/send');
    let page = await admin.get('/admin/menu');
    expect(page.text).toContain('Slack said no');
    expect(getSummaryStatus(db, DATE).sentAt).toBeNull();
    slack.fail = false;
    await admin.post('/admin/send');
    expect(slack.sent).toHaveLength(1);
    expect(getSummaryStatus(db, DATE).sentAt).toBe(`${DATE} 09:00`);
  });

  it('does not retry automatically after an automatic send failed', async () => {
    const { ana, ben, slack, soup } = await setup();
    slack.fail = true;
    await pick(ana, soup);
    const res = await pick(ben, soup); // everyone picked → automatic attempt fails
    expect(res.status).toBe(302); // the pick itself still worked
    slack.fail = false;
    await pick(ben, soup);
    expect(slack.sent).toHaveLength(0);
  });

  it('will not send when there is no menu', async () => {
    const { db, slack } = await setup();
    const result = await sendSummary(db, slack, '2026-12-22', '2026-12-22 09:00');
    expect(result).toEqual({ sent: false, error: 'There is no menu today' });
    expect(slack.sent).toHaveLength(0);
  });

  it('shows the admin who picked what and who is still missing', async () => {
    const { admin, ana, soup } = await setup();
    await pick(ana, soup);
    const page = await admin.get('/admin/menu');
    expect(page.text).toContain('Ana');
    expect(page.text).toMatch(/Still waiting for:\s*Ben/);
  });
});
