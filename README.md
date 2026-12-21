# Team Lunch

A small web app: the admin sets today's lunch menu, team members log in and pick a dish,
and a summary is posted to Slack once everyone has picked (or at the cutoff time).

## What you need

Node.js version 20 or newer (check with `node -v`).

## Install (once)

```bash
npm install
```

## First-time setup

Copy the example settings file, then open `.env` and replace `change-me` with any long random text:

```bash
cp .env.example .env
```

## Create your admin account

```bash
npm run create-admin
```

It asks for your name, email and a password. If you ever forget your admin password,
run it again with the same email to set a new one.

## Run the app

```bash
npm start
```

Then open http://localhost:3000 in your browser and log in with your admin account. Stop the app with Ctrl+C.

**Letting your team in while it runs on your Mac:** teammates on the same office network can open
`http://<your Mac's IP address>:3000` (find the IP in System Settings → Wi-Fi → Details). macOS may ask
whether to allow incoming connections the first time; choose Allow. Your Mac must stay awake and the app
running. Putting it online properly is a later step.

**Restarting logs everyone out:** logins are kept in memory, so after stopping and starting the app,
everyone simply logs in again. Nothing else is lost; all data is in `data/lunch.db`.

## Run the tests

```bash
npm test
```

## Connect Slack

The app posts the summary through a Slack "incoming webhook": a private web address that posts into one channel.

1. Go to https://api.slack.com/apps and click **Create New App** → **From scratch**.
2. Name it (e.g. "Team Lunch"), pick your workspace, click **Create App**.
3. In the left menu click **Incoming Webhooks** and switch it **On**.
4. Click **Add New Webhook to Workspace**, choose the channel, click **Allow**.
5. Copy the address that starts with `https://hooks.slack.com/...`.
6. In Team Lunch, go to **Admin → Settings**, paste it into "Slack webhook address" and save.

Treat that address like a password: anyone who has it can post into your channel.

## When is the summary sent?

At most once a day, whichever comes first:

- as soon as everyone who orders lunch has picked;
- at the cutoff time (default 11:00, change it in Settings) — unless today's menu was added after the cutoff;
- when an admin presses **Send now**.

The cutoff only works while the app is running (`npm start`). If the computer was asleep at the cutoff,
the summary is sent as soon as the app is running again that day.

## Put it online (Render)

Online, the app runs on [Render](https://render.com) as an always-on service with a permanent disk for the
database (about $7/month). The file `render.yaml` holds all the settings, so setup is mostly clicking.

**1. Put the code on GitHub** (private repository)

On https://github.com/new: name it `team-lunch`, choose **Private**, leave every "Add …" box unticked, and
click **Create repository**. Then, in this folder (replace `YOUR-GITHUB-NAME`):

```bash
git remote add origin https://github.com/YOUR-GITHUB-NAME/team-lunch.git
git push -u origin main
```

**2. Create the service on Render**

1. Sign up at https://render.com with your GitHub account.
2. Click **New** → **Blueprint**, pick the `team-lunch` repository, and allow Render to read it.
3. Render asks for **TZ**: type your time zone, e.g. `Europe/London` or `America/New_York`
   ([list](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones), "TZ identifier" column).
   This makes the cutoff use your local time.
4. Click **Apply**. The first build takes a few minutes. Render needs a payment card for the paid plan.

**3. Create your admin account online**

The online app has its own, empty database. In Render, open the `team-lunch` service → **Shell**, and run:

```bash
npm run create-admin
```

**4. Set it up and share it**

Open the address Render shows (like `https://team-lunch-xxxx.onrender.com`), log in, add your team, the menu,
and the Slack webhook in Settings. Then send your team that address.

**Updating later:** commit your change and run `git push`. Render puts the new version online automatically.
Each update (and each restart) logs everyone out once; their data is kept.
