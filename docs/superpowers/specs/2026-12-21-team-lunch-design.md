# Team Lunch — Design

Date: 2026-12-21
Status: Draft, awaiting approval

## Why

The team orders lunch from a daily preset menu. Today there's no single place to collect everyone's choice. This app lets the admin post the day's menu, lets each team member pick their meal, and posts a summary to Slack so everyone can see the picks. The Slack message is informational only: nobody acts on it (it is not a kitchen or restaurant order).

The owner is not an expert developer. Code, structure and explanations must stay beginner-friendly.

## Goals

1. The admin can set and update the lunch menu each day.
2. Team members log in and pick one meal from today's menu.
3. A summary is posted to Slack automatically once every expected team member has picked, or at a daily cutoff time, whichever comes first.
4. Every feature is covered by automated tests.
5. The UI follows the company brand (Archer brand skill).
6. Work proceeds in small steps; each step ends with green tests and the exact Git command(s) to save it.

## Non-goals

- Online hosting during the build. The app runs on the owner's Mac; deployment (e.g. Render or Railway) is a final, separate step.
- Ordering from a restaurant, payments, cost tracking.
- Self sign-up, "Sign in with Slack", emailed login links, password-reset emails.
- Multiple teams.
- Menus planned ahead for future days.

## Anti-goals (would make this a failure even if it works)

- A summary that silently never gets sent because one person didn't pick.
- Architecture a beginner can't follow (many moving parts, a build pipeline, a separate front-end app).
- Duplicate Slack posts for the same day.

## Decisions (made with the owner)

| Topic | Decision |
|---|---|
| Who reads the Slack message | Team FYI only; nothing happens after it. |
| Someone doesn't pick | Post at a daily **cutoff time** if not everyone has picked (B), plus an admin **"Send now"** button (C). |
| Login | **Admin-managed accounts**: admin adds each person with name, email, starter password. People can change their own password. |
| Where it runs | **Owner's Mac for now**; hosting is the last step. |
| Tech approach | **A: a single Node.js + Express app with server-rendered pages and SQLite.** |

## Approaches considered

- **A. Node.js + Express, server-rendered HTML templates, SQLite (chosen).** One program, one database file, no build step, plain pages. Easy to read and test. Trade-off: full page reloads instead of in-place updates, which is fine for this app.
- **B. React / Next.js.** Modern and polished, but many more files and concepts; works against beginner-friendliness.
- **C. Python Flask version of A.** Equally simple, but Node is already set up on the owner's Mac and Python would need extra setup.

## How it behaves

### People and roles

- **Admin** (the owner): sets the menu, manages the team list, sets the cutoff time and the Slack webhook, can press "Send now". The admin is also a team member and picks lunch like everyone else.
- **Team member**: logs in, sees today's menu, picks one dish, can change their pick.
- Each person has an **"orders lunch"** flag (default on). People with it off (e.g. the admin if they don't eat with the team) are not waited for and don't appear as "didn't pick".
- Removing a person **deactivates** them: they can no longer log in and aren't waited for. Their past picks stay in the database.
- *Proposal:* the first admin account is created by a one-time setup command (`npm run create-admin`) that asks for name, email and password.
- *Builder's call (from review):* any person can be marked admin (handy as a holiday cover). The **last active admin** can't be deactivated or lose the admin flag, so nobody gets locked out.
- *Builder's call (from review):* **forgotten passwords** — an admin can set a new password for anyone from the Team screen. If the admin forgets their own, running `npm run create-admin` with an existing email resets that person's password and makes them admin.

### Menu

- One menu per date. A menu is a list of dishes; each dish has a **name** and an optional **description** (e.g. "vegetarian", "contains nuts").
- The admin can add, edit and delete dishes for today at any time.
- If a dish that someone already picked is deleted, that person's pick is removed and they are prompted to pick again next time they open the app.
- If there's no menu for today, team members see "No menu yet today".

### Picking

- A team member sees today's dishes and selects exactly one. Picking again replaces their earlier pick.
- After the cutoff (or after the summary has been sent), picks can still be changed, but nothing is re-posted to Slack.

### Slack summary

- Sent through a **Slack incoming webhook** URL that the admin pastes into settings (setup walkthrough provided).
- Sent **at most once per day**, by whichever happens first:
  1. the moment the last expected person picks;
  2. the cutoff time (default **11:00**, editable by the admin, in the Mac's local time);
  3. the admin pressing **"Send now"**.
- Nothing is sent on a day with no menu.
- **Late menu (owner's decision):** there is no "open for picks" step; dishes are visible as soon as they're added. If today's menu was first created **after** the cutoff time, the automatic cutoff send is skipped that day. The summary still goes out when everyone has picked, or when the admin presses "Send now".
- **Accepted risk (owner's decision):** while the admin is still adding dishes, people can already pick, so the "everyone picked" trigger could fire before the menu is complete. The owner chose simplicity over guarding against this.
- Content: the date, each dish with how many people picked it and their names, and a "Didn't pick" line listing expected people who haven't picked (omitted if empty).
- If Slack rejects the post or is unreachable, the day is **not** marked as sent; the admin sees an error on their page and can press "Send now" to retry.

Example:

```
Lunch for Monday 21 December
• Chicken wrap (3): Ana, Ben, Chloe
• Veggie bowl (1): Dev
Didn't pick: Eli
```

### Cutoff check

- While the app is running, it checks once a minute whether today's cutoff has passed and the summary hasn't been sent; if so, it sends.
- If the Mac was asleep or the app was off at the cutoff, the check sends on the next run after the cutoff (same day only).
- The check only sends if today's menu was created before the cutoff (see "Late menu" above). The menu's creation time is stored so this can be checked.

## Screens

- **Log in**: email + password.
- **Today** (team member): today's menu as a list of choices, the person's current pick highlighted, a "Save my pick" button.
- **Change password**.
- **Admin: Today's menu**: add/edit/delete dishes; list of who has picked what and who's still missing; "Send now" button; whether today's summary has been sent.
- **Admin: Team**: add a person (name, email, starter password, admin yes/no, orders lunch yes/no), edit, deactivate.
- **Admin: Settings**: cutoff time, Slack webhook URL.

All screens use the Archer brand (colors, fonts, logo, tone) from the brand skill, and work on a phone screen.

## Technical shape

- **Node.js 20**, **Express** web server, **EJS** HTML templates, plain CSS (no front-end framework, no build step).
- **SQLite** database in one file (`data/lunch.db`) via `better-sqlite3`. Tables: `users`, `menus` (one per date), `dishes`, `picks` (one per user per date), `settings`, `summaries_sent` (one row per date sent).
- Passwords stored hashed with `bcrypt`. Logins kept with a session cookie (`express-session`).
- Slack posting is one small module with a single function, so tests can replace it with a fake.
- The "has everyone picked?" and "build the summary text" logic live in plain functions, separate from the web pages, so they're easy to test.
- Secrets (session secret) go in a `.env` file that is not committed; the Slack webhook URL is stored in the database settings.
- "Today" and "now" are passed in (or read through one helper), so tests can pretend it's any date or time.

## Testing

- **Vitest** test runner, **Supertest** to send fake web requests to the app.
- Each test uses a fresh in-memory database.
- Slack is never really called in tests; a fake records what would have been sent.
- Covered: login/logout and access rules (non-admins can't reach admin pages), team management, menu create/edit/delete, picking and changing picks, deleted-dish handling, "everyone picked" trigger, cutoff trigger (including the skip when the menu was created after the cutoff), "Send now", once-per-day rule, Slack failure → retry, summary text format.
- `npm test` runs everything.

## Build steps (each ends with green tests + Git command)

1. Project setup: Git repo, Node project, test runner, empty app that starts.
2. Database and accounts: users table, `create-admin` command, login/logout, change password.
3. Team management (admin).
4. Daily menu (admin).
5. Picking a meal (team members).
6. Slack summary: message text, sending, once-per-day rule, "everyone picked" trigger, "Send now".
7. Cutoff time setting and the once-a-minute check.
8. Archer branding across all screens.
9. (Later, separate) Putting it online.

## Left to the builder

- Exact file layout, route names, CSS structure.
- Wording of on-screen text (following the brand's tone).
- Small validation rules (e.g. required fields, duplicate emails rejected).
