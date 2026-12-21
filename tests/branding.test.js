import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { makeTestApp, addUser, loginAs } from './helpers.js';

describe('Archer branding', () => {
  it('every page uses the brand stylesheet, the logo and works on phones', async () => {
    const { app, db } = makeTestApp();
    await addUser(db, { name: 'Boss', email: 'boss@x.com', isAdmin: true });
    const admin = await loginAs(app, 'boss@x.com');
    const pages = [
      await request(app).get('/login'),
      ...(await Promise.all(['/today', '/password', '/admin/menu', '/admin/team', '/admin/settings'].map((p) => admin.get(p)))),
    ];
    for (const page of pages) {
      expect(page.status).toBe(200);
      expect(page.text).toContain('href="/style.css"');
      expect(page.text).toContain('<meta name="viewport"');
      expect(page.text).toContain('src="/logo-full.svg" alt="Archer"');
      expect(page.text).toContain('Team Lunch');
    }
  });

  it('serves the brand stylesheet and both logo files', async () => {
    const { app } = makeTestApp();
    const css = await request(app).get('/style.css');
    expect(css.text).toContain('--archer-blue: #2A3EFF');
    expect(css.text).toContain('Barlow+Condensed');
    expect((await request(app).get('/logo-full.svg')).status).toBe(200);
    expect((await request(app).get('/logo-full-dark-bg.svg')).status).toBe(200);
  });
});
