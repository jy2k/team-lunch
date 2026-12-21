// Builds the web app. It does not start listening — server.js does that.
// Tests call createApp with a test database, a fake Slack and a fake clock.
import express from 'express';
import session from 'express-session';
import authRoutes from './routes/auth.js';
import todayRoutes from './routes/today.js';
import adminRoutes from './routes/admin.js';

export function createApp({ db, slack, now, sessionSecret = 'test-secret', secureCookies = false }) {
  const app = express();

  // Online, Render sits in front of the app and handles https.
  // "trust proxy" lets the app see that the visitor used https, so it can send a secure login cookie.
  if (secureCookies) app.set('trust proxy', 1);

  // Things every route can reach through req.app.locals
  app.locals.db = db;
  app.locals.slack = slack;
  app.locals.now = now;

  app.set('view engine', 'ejs');
  app.set('views', new URL('./views', import.meta.url).pathname);

  app.use(express.static(new URL('./public', import.meta.url).pathname));
  app.use(express.urlencoded({ extended: false }));
  app.use(
    session({
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax', secure: secureCookies },
    })
  );

  // Make "user" available to every page (null when logged out)
  app.use((req, res, next) => {
    res.locals.user = null;
    next();
  });

  app.use(authRoutes);
  app.use(todayRoutes);
  app.use(adminRoutes);

  app.get('/', (req, res) => {
    res.redirect(req.session.userId ? '/today' : '/login');
  });

  return app;
}
