import { describe, it, expect } from 'vitest';
import { makeTestApp, addUser, loginAs } from './helpers.js';
import { addDish, deleteDish } from '../src/menus.js';
import { setSetting, getSetting } from '../src/settings.js';
import { checkCutoff, getSummaryStatus } from '../src/sender.js';

const DATE = '2026-12-21';
const at = (h, m) => new Date(2026, 11, 21, h, m);

async function setup({ menuAt = '09:00' } = {}) {
  const t = makeTestApp();
  await addUser(t.db, { name: 'Boss', email: 'boss@x.com', isAdmin: true, ordersLunch: false });
  t.anaId = await addUser(t.db, { name: 'Ana', email: 'ana@x.com' });
  setSetting(t.db, 'slack_webhook_url', 'https://hooks.slack.com/services/T/B/x');
  t.soup = addDish(t.db, DATE, { name: 'Soup' }, `${DATE} ${menuAt}`);
  t.admin = await loginAs(t.app, 'boss@x.com');
  return t;
}

describe('cutoff check', () => {
  it('posts at 11:00 (not before) and only once', async () => {
    const { db, slack } = await setup();
    await checkCutoff(db, slack, at(10, 59));
    expect(slack.sent).toHaveLength(0);
    await checkCutoff(db, slack, at(11, 0));
    expect(slack.sent).toHaveLength(1);
    expect(slack.sent[0].text).toContain("Didn't pick: Ana");
    await checkCutoff(db, slack, at(11, 1));
    expect(slack.sent).toHaveLength(1);
  });

  it('skips the cutoff post when the menu was added after the cutoff', async () => {
    const { db, slack, app, soup } = await setup({ menuAt: '11:30' });
    await checkCutoff(db, slack, at(11, 45));
    expect(slack.sent).toHaveLength(0);
    // …but "everyone picked" still sends
    const ana = await loginAs(app, 'ana@x.com');
    await ana.post('/today/pick').type('form').send({ dishId: String(soup) });
    expect(slack.sent).toHaveLength(1);
  });

  it('uses the cutoff time from settings', async () => {
    const { db, slack, admin } = await setup();
    await admin.post('/admin/settings').type('form')
      .send({ cutoffTime: '12:30', slackWebhookUrl: 'https://hooks.slack.com/services/T/B/x' });
    expect(getSetting(db, 'cutoff_time')).toBe('12:30');
    await checkCutoff(db, slack, at(11, 0));
    expect(slack.sent).toHaveLength(0);
    await checkCutoff(db, slack, at(12, 30));
    expect(slack.sent).toHaveLength(1);
  });

  it('tries only once automatically when Slack fails', async () => {
    const { db, slack } = await setup();
    slack.fail = true;
    await checkCutoff(db, slack, at(11, 0));
    expect(getSummaryStatus(db, DATE).lastError).toBe('Slack said no');
    slack.fail = false;
    await checkCutoff(db, slack, at(11, 1));
    expect(slack.sent).toHaveLength(0);
  });

  it('sends nothing when the menu has no dishes', async () => {
    const { db, slack, soup } = await setup();
    deleteDish(db, soup);
    await checkCutoff(db, slack, at(11, 0));
    expect(slack.sent).toHaveLength(0);
    expect(getSummaryStatus(db, DATE).attempted).toBe(false);
  });

  it('sends nothing on a day with no menu', async () => {
    const { db, slack } = await setup();
    await checkCutoff(db, slack, new Date(2026, 11, 22, 11, 0));
    expect(slack.sent).toHaveLength(0);
  });
});

describe('settings page', () => {
  it('shows the default cutoff of 11:00', async () => {
    const { admin } = await setup();
    const page = await admin.get('/admin/settings');
    expect(page.status).toBe(200);
    expect(page.text).toContain('value="11:00"');
  });

  it('rejects a bad time', async () => {
    const { admin, db } = await setup();
    const res = await admin.post('/admin/settings').type('form').send({ cutoffTime: '25:00', slackWebhookUrl: '' });
    expect(res.text).toContain('Use a time like 11:00');
    expect(getSetting(db, 'cutoff_time', '11:00')).toBe('11:00');
  });

  it('rejects an address that is not a Slack webhook', async () => {
    const { admin } = await setup();
    const res = await admin.post('/admin/settings').type('form').send({ cutoffTime: '11:00', slackWebhookUrl: 'http://example.com' });
    expect(res.text).toContain('That doesn&#39;t look like a Slack webhook address');
  });

  it('saves good settings', async () => {
    const { admin, db } = await setup();
    const res = await admin.post('/admin/settings').type('form')
      .send({ cutoffTime: '10:30', slackWebhookUrl: '  https://hooks.slack.com/services/A/B/c  ' });
    expect(res.text).toContain('Settings saved');
    expect(getSetting(db, 'slack_webhook_url')).toBe('https://hooks.slack.com/services/A/B/c');
  });
});
