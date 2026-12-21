# Team Lunch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A small web app where the admin sets today's lunch menu, team members log in and pick one dish, and a summary is posted to Slack once everyone has picked, at a cutoff time, or on "Send now".

**Architecture:** One Node.js + Express program that renders plain HTML pages with EJS and stores everything in one SQLite file. Business rules (who's expected, summary text, when to send) live in small plain modules, separate from the web routes, so they can be tested directly. Slack and "the current time" are passed into the app, so tests swap in a fake Slack and a fake clock.

**Tech Stack:** Node.js 20, Express 4, EJS, better-sqlite3, bcryptjs, express-session, dotenv; Vitest + Supertest for tests.

**Spec:** `docs/superpowers/specs/2026-12-21-team-lunch-design.md`

## Global Constraints

- The owner is not an expert developer: keep code plain and readable, add a short comment at the top of every file saying what it's for, and explain each task's result in plain words.
- **Git: do not run git commands yourself.** At the end of every task, show the owner the exact commands to run, each in its own `bash` block. The owner runs them.
- Every task ends with `npm test` passing.
- JavaScript ES modules (`"type": "module"`), no TypeScript, no front-end framework, no build step.
- Database file: `data/lunch.db`. Secrets in `.env` (not committed): `SESSION_SECRET`. Optional `PORT` (default `3000`).
- Default cutoff time: `11:00`, in the Mac's local time. Stored as `HH:MM`.
- Dates are local-time strings `YYYY-MM-DD`; timestamps are local-time strings `YYYY-MM-DD HH:MM`. Always produced via `src/clock.js`, never `new Date()` directly in app code (only `server.js` creates the real clock).
- Slack summary is sent **at most once per date**. Automatic sends (everyone-picked, cutoff) make **one attempt per day**; after a failure only "Send now" retries.
- Passwords: at least 8 characters, stored hashed with bcryptjs.
- Emails are compared case-insensitively.
- UI follows the Archer brand: invoke the `archer-brand:archer-brand` skill in Task 8.

## Review Focus

1. **Two triggers at the same moment** (last pick lands as the cutoff tick runs, or admin double-clicks "Send now") → Slack gets exactly one post. Test in Task 6.
2. **Slack webhook not set yet, or Slack returns an error** → nothing crashes, the day is not marked sent, the admin sees the error text. Test in Task 6.
3. **A deactivated person who is still logged in** → their next request logs them out. Test in Task 3.
4. **A pick for a dish that isn't on today's menu** (old tab, tampered form) → rejected with an error, no pick saved. Test in Task 5.
5. **Nobody is expected** (everyone has "orders lunch" off) or the menu has no dishes → "everyone picked" never fires and the cutoff sends nothing. Test in Tasks 6 and 7.

---

## File Structure

```
package.json            scripts: start, test, create-admin
.gitignore              node_modules, data/, .env
.env.example            SESSION_SECRET=change-me
README.md               how to install, run, test, set up Slack
src/
  server.js             real entry point: opens data/lunch.db, real clock, real Slack, starts app + cutoff timer
  app.js                createApp(...) → Express app (no listening; used by tests)
  db.js                 openDb(filename) → database with tables created
  schema.sql            all CREATE TABLE statements
  clock.js              dateString(now), timeString(now), stampString(now), prettyDate(dateStr)
  users.js              account functions
  settings.js           getSetting / setSetting
  menus.js              menu + dish functions
  picks.js              pick functions
  summary.js            expectedPeople, everyoneHasPicked, buildSummaryText
  slack.js              realSlack: posts to a webhook URL
  sender.js             sendSummary, sendIfEveryonePicked, checkCutoff
  middleware.js         requireLogin, requireAdmin
  routes/auth.js        login, logout, change password
  routes/today.js       team member's "Today" page and picking
  routes/admin.js       admin menu, team, settings, send now
  views/                EJS templates (layout partials + one per page)
  public/style.css      all styling
scripts/create-admin.js interactive: create or reset an admin
tests/
  helpers.js            makeTestApp, addUser, loginAs, fakeSlack
  *.test.js             one test file per task area
```

**Shared test helper** (written in Task 1, extended as needed) — `tests/helpers.js`:
- `fakeSlack()` → `{ sent: [] as {url, text}[], fail: false, post(url, text) }`; `post` pushes to `sent`, or throws `new Error('Slack said no')` when `fail` is true.
- `makeTestApp({ now = new Date(2026, 11, 21, 9, 0) } = {})` → `{ app, db, slack, clock }` where `db = openDb(':memory:')`, `clock = { now }` (tests change `clock.now` to move time) and the app gets `now: () => clock.now`.
- `addUser(db, { name, email, password = 'password123', isAdmin = false, ordersLunch = true })` → user id.
- `loginAs(app, email, password = 'password123')` → a `supertest.agent(app)` that is logged in.

---

### Task 1: Project setup

**Files:**
- Create: `package.json`, `.gitignore`, `.env.example`, `README.md`, `src/app.js`, `src/server.js`, `src/db.js`, `src/schema.sql`, `src/clock.js`, `tests/helpers.js`
- Test: `tests/clock.test.js`, `tests/app.test.js`

**Interfaces:**
- Produces:
  - `createApp({ db, slack, now, sessionSecret = 'test-secret' }) → express.Application` — `slack` is `{ post(url, text): Promise<void> }`, `now` is `() => Date`. Stores them on `app.locals` (`app.locals.db`, `.slack`, `.now`) so routes reach them via `req.app.locals`.
  - `openDb(filename: string) → Database` — runs `schema.sql`, turns on `PRAGMA foreign_keys = ON`.
  - `dateString(now: Date) → 'YYYY-MM-DD'`, `timeString(now: Date) → 'HH:MM'`, `stampString(now: Date) → 'YYYY-MM-DD HH:MM'` (local time, zero-padded), `prettyDate('YYYY-MM-DD') → e.g. 'Monday 21 December'` (`en-GB`, weekday long, day numeric, month long).
- Schema (`src/schema.sql`), all tables created now:
  - `users(id INTEGER PK, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, is_admin INTEGER NOT NULL DEFAULT 0, orders_lunch INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1)`
  - `menus(date TEXT PK, created_at TEXT NOT NULL)`
  - `dishes(id INTEGER PK, date TEXT NOT NULL REFERENCES menus(date), name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '')`
  - `picks(user_id INTEGER NOT NULL REFERENCES users(id), date TEXT NOT NULL, dish_id INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE, PRIMARY KEY (user_id, date))`
  - `settings(key TEXT PK, value TEXT NOT NULL)`
  - `summaries(date TEXT PK, sent_at TEXT, last_error TEXT, attempted INTEGER NOT NULL DEFAULT 0)`

- [ ] **Step 1: Create `package.json`** with `"type": "module"`, scripts `"start": "node src/server.js"`, `"test": "vitest run"`, `"create-admin": "node scripts/create-admin.js"`; install `express ejs better-sqlite3 bcryptjs express-session dotenv` and dev `vitest supertest`. Add `.gitignore` (`node_modules/`, `data/`, `.env`) and `.env.example`.
- [ ] **Step 2: Write failing tests**

`tests/clock.test.js`:
```js
const d = new Date(2026, 11, 21, 9, 5);
expect(dateString(d)).toBe('2026-12-21');
expect(timeString(d)).toBe('09:05');
expect(stampString(d)).toBe('2026-12-21 09:05');
expect(prettyDate('2026-12-21')).toBe('Monday 21 December');
```
`tests/app.test.js`: `GET /` on a fresh `makeTestApp()` → status 302 to `/login`; `openDb(':memory:')` lists the six tables in `sqlite_master`.

- [ ] **Step 3: Run `npm test`** — Expected: FAIL (modules missing).
- [ ] **Step 4: Implement** `clock.js`, `db.js`, `schema.sql`, `app.js` (EJS view engine, `express.urlencoded`, static files from `src/public/`, session middleware with `sameSite: 'lax'`, `GET /` redirects to `/today` if logged in else `/login`), `tests/helpers.js`, and `server.js` (loads `.env`, creates `data/` if missing, opens `data/lunch.db`, uses `realSlack` from Task 6 later — for now pass a stub that logs).
- [ ] **Step 5: Run `npm test`** — Expected: PASS. Also `npm start` prints `Team Lunch running at http://localhost:3000`.
- [ ] **Step 6: README** — sections: Install (`npm install`), First-time setup (copy `.env.example` to `.env`), Run (`npm start`), Test (`npm test`). Later tasks add to it.
- [ ] **Step 7: Give the owner the Git commands**

```bash
git init
```
```bash
git add .
```
```bash
git commit -m "Set up project, database and design docs"
```

---

### Task 2: Accounts and login

**Files:**
- Create: `src/users.js`, `src/middleware.js`, `src/routes/auth.js`, `src/routes/today.js` (placeholder `GET /today`, `requireLogin`), `src/views/login.ejs`, `src/views/password.ejs`, `src/views/today.ejs` (placeholder "Hello, {name}"), `src/views/partials/header.ejs`, `src/views/partials/footer.ejs`, `scripts/create-admin.js`
- Modify: `src/app.js` (mount routes)
- Test: `tests/users.test.js`, `tests/auth.test.js`

**Interfaces:**
- Produces (`src/users.js`):
  - `createUser(db, { name, email, password, isAdmin = false, ordersLunch = true }) → id` — throws `Error('That email is already in use')` on duplicate (any case), `Error('Password must be at least 8 characters')`.
  - `findUserByEmail(db, email) → user | undefined`, `findUserById(db, id) → user | undefined` (rows as stored).
  - `checkLogin(db, email, password) → user | null` — null if no user, wrong password, or `active = 0`.
  - `setPassword(db, userId, newPassword)` — same 8-char rule.
  - `upsertAdmin(db, { name, email, password }) → id` — creates an admin, or if the email exists: resets password, sets `is_admin = 1`, `active = 1`.
- Produces (`src/middleware.js`): `requireLogin(req, res, next)` — loads `req.user` from `req.session.userId` via `findUserById`; if missing or inactive, destroys the session and redirects to `/login`. `requireAdmin` — like `requireLogin`, then 403 page if not admin.
- Routes: `GET/POST /login`, `POST /logout`, `GET/POST /password` (fields `current`, `newPassword`).

- [ ] **Step 1: Write failing tests**
  - `users.test.js`: create then `checkLogin` with right password returns the user, wrong password → `null`; `'Ana@X.com'` then `'ana@x.com'` throws "That email is already in use"; 7-char password throws; `upsertAdmin` on an existing non-admin email resets the password and sets admin; inactive user → `checkLogin` null.
  - `auth.test.js`: `GET /today` logged out → 302 `/login`; POST `/login` with good details → 302 `/today` and `GET /today` shows the name; bad password → 200 with "Wrong email or password"; `POST /logout` then `/today` → 302 `/login`; `POST /password` with wrong `current` → "Current password is wrong", with right one → can log in with the new one.
- [ ] **Step 2: Run `npm test`** — Expected: FAIL.
- [ ] **Step 3: Implement** users, middleware, auth routes and views. `scripts/create-admin.js` asks for name, email, password with `node:readline/promises`, opens `data/lunch.db`, calls `upsertAdmin`, prints `Admin ready: <email>`.
- [ ] **Step 4: Run `npm test`** — Expected: PASS.
- [ ] **Step 5: README** — add "Create your admin account: `npm run create-admin` (also resets a forgotten admin password)".
- [ ] **Step 6: Give the owner the Git commands**

```bash
git add .
```
```bash
git commit -m "Add accounts, login and change password"
```

---

### Task 3: Team management (admin)

**Files:**
- Create: `src/routes/admin.js`, `src/views/admin-team.ejs`, `src/views/admin-person.ejs`
- Modify: `src/users.js`, `src/app.js`
- Test: `tests/team.test.js`

**Interfaces:**
- Produces (`src/users.js`):
  - `listUsers(db) → user[]` (active first, then by name).
  - `updateUser(db, id, { name, email, isAdmin, ordersLunch })` — throws `Error('There must be at least one admin')` if it would remove the last active admin.
  - `deactivateUser(db, id)` — sets `active = 0`; same last-admin rule.
- Routes (all `requireAdmin`): `GET /admin/team`, `POST /admin/team` (add: `name, email, password, isAdmin, ordersLunch` — checkboxes, unchecked means false), `GET /admin/team/:id`, `POST /admin/team/:id` (edit; optional `newPassword` sets a new password when non-empty), `POST /admin/team/:id/deactivate`. Errors re-render the page with the message.

- [ ] **Step 1: Write failing tests** (`team.test.js`, admin logged in via `loginAs`)
  - Adding a person shows them in the list; they can log in.
  - Duplicate email shows "That email is already in use".
  - Editing with `newPassword` lets that person log in with it.
  - Deactivating the only admin shows "There must be at least one admin"; unticking their admin box shows the same.
  - Deactivated person can't log in.
  - A non-admin gets 403 on `GET /admin/team`.
  - **Review Focus 3:** person logged in via `loginAs`, admin deactivates them, their next `GET /today` → 302 `/login`.
- [ ] **Step 2: Run `npm test`** — Expected: FAIL.
- [ ] **Step 3: Implement** the functions, routes and views. Admin pages share a small nav: Today's menu · Team · Settings.
- [ ] **Step 4: Run `npm test`** — Expected: PASS.
- [ ] **Step 5: Give the owner the Git commands**

```bash
git add .
```
```bash
git commit -m "Add team management for the admin"
```

---

### Task 4: Daily menu (admin)

**Files:**
- Create: `src/menus.js`, `src/views/admin-menu.ejs`
- Modify: `src/routes/admin.js`
- Test: `tests/menus.test.js`

**Interfaces:**
- Produces (`src/menus.js`):
  - `getMenu(db, date) → { date, createdAt, dishes: {id, name, description}[] } | null` — dishes in id order; `null` if no menu row.
  - `addDish(db, date, { name, description = '' }, nowStamp: string) → dishId` — creates the `menus` row with `created_at = nowStamp` if it doesn't exist yet. Empty name throws `Error('Dish name is required')`.
  - `updateDish(db, dishId, { name, description })`.
  - `deleteDish(db, dishId)` — picks for it disappear through `ON DELETE CASCADE`.
- Routes (`requireAdmin`): `GET /admin` and `GET /admin/menu` (today's menu: dishes with inline edit/delete forms, add form), `POST /admin/menu/dishes`, `POST /admin/menu/dishes/:id`, `POST /admin/menu/dishes/:id/delete`. "Today" = `dateString(req.app.locals.now())`.

- [ ] **Step 1: Write failing tests**
  - `addDish` twice on the same date → one menu row, `createdAt` is the first call's stamp, two dishes in order.
  - `getMenu` for a date with nothing → `null`.
  - Empty name throws "Dish name is required".
  - Through the app: admin adds "Chicken wrap" / "contains nuts", page shows both texts; edits name to "Chicken roll"; deletes it → gone.
  - Deleting a dish someone picked removes that pick (insert a pick row directly with SQL, delete dish, `SELECT count(*) FROM picks` → 0).
- [ ] **Step 2: Run `npm test`** — Expected: FAIL.
- [ ] **Step 3: Implement** `menus.js`, routes and view.
- [ ] **Step 4: Run `npm test`** — Expected: PASS.
- [ ] **Step 5: Give the owner the Git commands**

```bash
git add .
```
```bash
git commit -m "Let the admin set today's menu"
```

---

### Task 5: Picking a meal

**Files:**
- Create: `src/picks.js`
- Modify: `src/routes/today.js`, `src/views/today.ejs`
- Test: `tests/picks.test.js`

**Interfaces:**
- Consumes: `getMenu` (Task 4).
- Produces (`src/picks.js`):
  - `setPick(db, userId, date, dishId)` — throws `Error('That dish is not on today\'s menu')` unless `dishId` belongs to that date's menu; replaces any earlier pick (`INSERT ... ON CONFLICT(user_id, date) DO UPDATE`).
  - `getPick(db, userId, date) → dishId | null`.
  - `getPicks(db, date) → { userId, name, dishId }[]` — active users only.
- Routes (`requireLogin`): `GET /today` — "No menu yet today" when `getMenu` is null or has no dishes; otherwise radio buttons, current pick pre-selected, "Save my pick" button, and "You haven't picked yet" when no pick. `POST /today/pick` (`dishId`) → redirect `/today` with "Saved: <dish name>". Admins also see a link to the admin pages.

- [ ] **Step 1: Write failing tests**
  - No menu → page shows "No menu yet today".
  - Pick "Veggie bowl" → page shows it selected and "Saved: Veggie bowl"; pick "Chicken wrap" → `getPick` now returns the wrap (only one row for that user/date).
  - **Review Focus 4:** posting a dish id from yesterday's menu, and id `99999` → page shows "That dish is not on today's menu", no pick row.
  - After the admin deletes the picked dish → page shows "You haven't picked yet".
  - Logged out `POST /today/pick` → 302 `/login`.
- [ ] **Step 2: Run `npm test`** — Expected: FAIL.
- [ ] **Step 3: Implement** `picks.js`, route and view.
- [ ] **Step 4: Run `npm test`** — Expected: PASS.
- [ ] **Step 5: Give the owner the Git commands**

```bash
git add .
```
```bash
git commit -m "Let team members pick their lunch"
```

---

### Task 6: Slack summary, "everyone picked", and "Send now"

**Files:**
- Create: `src/settings.js`, `src/summary.js`, `src/slack.js`, `src/sender.js`
- Modify: `src/routes/today.js` (trigger after a pick), `src/routes/admin.js` + `src/views/admin-menu.ejs` (status, who's missing, Send now), `src/server.js` (use `realSlack`)
- Test: `tests/summary.test.js`, `tests/sender.test.js`

**Interfaces:**
- Produces:
  - `getSetting(db, key, fallback) → string`, `setSetting(db, key, value)`. Keys: `slack_webhook_url`, `cutoff_time`.
  - `expectedPeople(db) → user[]` — `active = 1 AND orders_lunch = 1`.
  - `everyoneHasPicked(db, date) → boolean` — false if the menu is missing or has no dishes, or nobody is expected; otherwise every expected person has a pick for `date`.
  - `buildSummaryText(db, date) → string` — exact format (dishes in menu order, names A→Z, dishes with no picks shown as `• Soup (0)`, "Didn't pick" line omitted when empty):
    ```
    Lunch for Monday 21 December
    • Chicken wrap (3): Ana, Ben, Chloe
    • Veggie bowl (1): Dev
    Didn't pick: Eli
    ```
  - `realSlack = { async post(url, text) }` — `fetch(url, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ text }) })`; throws `Error('Slack replied <status>')` when not ok.
  - `getSummaryStatus(db, date) → { sentAt: string|null, lastError: string|null, attempted: boolean }`.
  - `sendSummary(db, slack, date, nowStamp) → Promise<{ sent: boolean, error?: string }>` — returns `{sent:false}` with no Slack call if already sent; error `'Add the Slack webhook in Settings first'` if no webhook; error `'There is no menu today'` if no dishes. On success stores `sent_at`; on failure stores `last_error` and `attempted = 1`. **Holds an in-memory per-date lock** so a second call while one is in flight returns `{sent:false}` without posting.
  - `sendIfEveryonePicked(db, slack, date, nowStamp) → Promise<void>` — calls `sendSummary` only if `everyoneHasPicked` and the day isn't already sent or attempted.
- Routes: after `setPick` in `POST /today/pick`, `await sendIfEveryonePicked(...)` (errors there never break the pick). `POST /admin/send` (`requireAdmin`) → `sendSummary`; redirect to `/admin/menu` with "Sent to Slack" or the error. The admin menu page shows: each person's pick, a "Still waiting for: …" list, and either "Summary sent at HH:MM" or the last error.

- [ ] **Step 1: Write failing tests**
  - `summary.test.js`: build the exact example above (users Ana, Ben, Chloe, Dev, Eli; Eli no pick) and compare the whole string; a dish with no picks shows `• Soup (0)`; everyone picked → no "Didn't pick" line; person with `orders_lunch` off and no pick isn't listed. `everyoneHasPicked` false with no menu; false when nobody is expected (**Review Focus 5**); true once the last expected person picks.
  - `sender.test.js`:
    - Last expected person picks through the app → `slack.sent.length === 1`, text starts `Lunch for Monday 21 December`; that person changes pick → still 1.
    - Admin `POST /admin/send` twice → still 1 post; page shows "Sent to Slack" then the "Summary sent at" line.
    - **Review Focus 1:** `await Promise.all([sendSummary(...), sendSummary(...)])` with a fake whose `post` waits 20 ms → exactly 1 post.
    - **Review Focus 2:** no webhook set → `POST /admin/send` shows "Add the Slack webhook in Settings first", nothing sent; `slack.fail = true` → page shows "Slack said no", status not sent; set `slack.fail = false`, Send now again → sent.
    - After an automatic failure, the next pick change does not retry (`attempted` set).
- [ ] **Step 2: Run `npm test`** — Expected: FAIL.
- [ ] **Step 3: Implement** the modules, wire routes, switch `server.js` to `realSlack`.
- [ ] **Step 4: Run `npm test`** — Expected: PASS.
- [ ] **Step 5: Give the owner the Git commands**

```bash
git add .
```
```bash
git commit -m "Post the lunch summary to Slack"
```

---

### Task 7: Settings and the cutoff check

**Files:**
- Create: `src/views/admin-settings.ejs`
- Modify: `src/sender.js`, `src/routes/admin.js`, `src/server.js`, `README.md`
- Test: `tests/cutoff.test.js`

**Interfaces:**
- Consumes: `sendSummary`, `getSetting`, `getMenu`, `timeString`, `dateString`, `stampString`.
- Produces: `checkCutoff(db, slack, now: Date) → Promise<void>` — `date = dateString(now)`; does nothing unless `timeString(now) >= cutoff` (`getSetting(db,'cutoff_time','11:00')`), the menu has dishes, the menu's `created_at` time-of-day is **before** the cutoff, and the day is neither sent nor attempted. Then calls `sendSummary`.
- `server.js`: `setInterval(() => checkCutoff(db, realSlack, new Date()).catch(console.error), 60_000)` and one call at startup (covers a Mac that was asleep).
- Routes (`requireAdmin`): `GET /admin/settings`, `POST /admin/settings` (`cutoffTime` must match `^([01]\d|2[0-3]):[0-5]\d$` else "Use a time like 11:00"; `slackWebhookUrl` must start with `https://hooks.slack.com/` or be empty else "That doesn't look like a Slack webhook address"). Settings page shows the current values (cutoff default `11:00`).

- [ ] **Step 1: Write failing tests** (`cutoff.test.js`, webhook set, menu added at 09:00, one person hasn't picked)
  - 10:59 → no post; 11:00 → 1 post with "Didn't pick:"; 11:01 again → still 1.
  - Menu created at 11:30 → `checkCutoff` at 11:45 → no post; then everyone picks → 1 post (everyone-picked still works).
  - Cutoff changed to `12:30` via `POST /admin/settings` → 11:00 no post, 12:30 post.
  - Slack fails at cutoff → error stored; 11:01 → no second attempt.
  - **Review Focus 5:** menu with no dishes (all deleted) at 11:00 → no post.
  - Settings validation messages for `25:00` and `http://example.com`.
- [ ] **Step 2: Run `npm test`** — Expected: FAIL.
- [ ] **Step 3: Implement** `checkCutoff`, settings routes/view, timer in `server.js`.
- [ ] **Step 4: Run `npm test`** — Expected: PASS.
- [ ] **Step 5: README** — "Connect Slack" walkthrough: create a Slack app at api.slack.com/apps → From scratch → Incoming Webhooks → On → Add New Webhook to Workspace → choose channel → copy the `https://hooks.slack.com/...` address → paste in the app's Settings. Note: the cutoff only fires while `npm start` is running.
- [ ] **Step 6: Give the owner the Git commands**

```bash
git add .
```
```bash
git commit -m "Add settings and the daily cutoff"
```

---

### Task 8: Archer branding

**Files:**
- Create/Modify: `src/public/style.css`, `src/views/**/*.ejs`
- Test: `tests/branding.test.js`

- [ ] **Step 1: Invoke the `archer-brand:archer-brand` skill** and take from it: colors, fonts, logo/wordmark, tone of voice for on-screen text.
- [ ] **Step 2: Write failing test** — every page (`/login`, `/today`, `/password`, `/admin/menu`, `/admin/team`, `/admin/settings`) returns HTML that links `/style.css`, includes `<meta name="viewport"`, and shows the brand name in the header.
- [ ] **Step 3: Run `npm test`** — Expected: FAIL on the new test.
- [ ] **Step 4: Implement** — define brand colors and fonts as CSS variables at the top of `style.css`; style header, buttons, forms, lists, error/success messages; pages work at phone width (no sideways scrolling at 375 px). Adjust on-screen wording to the brand tone without changing the messages the tests check.
- [ ] **Step 5: Run `npm test`** — Expected: PASS. Then `npm start` and look at each page in the browser at desktop and phone width.
- [ ] **Step 6: Give the owner the Git commands**

```bash
git add .
```
```bash
git commit -m "Apply Archer branding"
```

---

### Later (separate piece of work): putting it online

Not part of this plan. When ready: pick a host (e.g. Render or Railway), give it a persistent disk for `data/lunch.db`, set `SESSION_SECRET`, and set the host's time zone (`TZ`) to the office's so the 11:00 cutoff means local time.
