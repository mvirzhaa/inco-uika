process.env.TZ = process.env.TZ || 'Asia/Jakarta';
require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const helmet = require('helmet');
const compression = require('compression');
const db = require('./db');
const sec = require('./lib/security');
const H = require('./lib/helpers');
const L = require('./lib/labels');
const { makeI18n, altLangUrl } = require('./lib/i18n');
const tr = require('./lib/translate');
const auth = require('./routes/auth');
const adminCore = require('./routes/admin');
const adminExtra = require('./routes/admin-extra');

const isProd = process.env.NODE_ENV === 'production';
const rawBase = (process.env.BASE_PATH || '').trim();
const basePath = rawBase && rawBase !== '/' ? '/' + rawBase.replace(/^\/+|\/+$/g, '') : '';

async function createApp() {
  const app = express();
  app.locals.basePath = basePath;
  if (process.env.TRUST_PROXY) {
    const tp = process.env.TRUST_PROXY.trim();
    app.set('trust proxy', tp === 'true' ? 1 : /^\d+$/.test(tp) ? parseInt(tp, 10) : tp);
  }
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.disable('x-powered-by');
  if (basePath) {
    app.use((req, res, next) => {
      const origRedirect = res.redirect.bind(res);
      res.redirect = (statusOrUrl, url) => {
        const prefix = (p) => (typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') && p !== basePath && !p.startsWith(basePath + '/') ? `${basePath}${p}` : p);
        if (typeof statusOrUrl === 'number') return origRedirect(statusOrUrl, prefix(url));
        return origRedirect(prefix(statusOrUrl));
      };
      next();
    });
  }

  app.use(helmet({
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org', 'https://*.basemaps.cartocdn.com', 'https://i.ytimg.com', 'https://img.youtube.com'],
        'frame-src': ['https://www.youtube-nocookie.com'],
        'connect-src': ["'self'"],
        'font-src': ["'self'", 'data:'],
        'object-src': ["'none'"],
        'form-action': ["'self'"],
        'upgrade-insecure-requests': isProd ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
  }));
  app.use(compression());

  // ---- berkas statis ----
  const pub = path.join(__dirname, '..', 'public');
  app.use(express.static(pub, { maxAge: isProd ? '7d' : 0 }));
  const nm = path.join(__dirname, '..', 'node_modules');
  app.use('/vendor/leaflet', express.static(path.join(nm, 'leaflet', 'dist'), { maxAge: '30d' }));
  app.use('/vendor/quill', express.static(path.join(nm, 'quill', 'dist'), { maxAge: '30d' }));
  app.use('/uploads', express.static(sec.UPLOAD_DIR, {
    maxAge: '7d', index: false, dotfiles: 'deny',
    setHeaders: (res, file) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (/\.svg$/i.test(file)) res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      if (/\.(docx?|xlsx?|pptx?|zip)$/i.test(file)) res.setHeader('Content-Disposition', 'attachment');
    },
  }));

  app.get('/health', async (req, res) => {
    try { await db.query('SELECT 1'); res.json({ ok: true }); } catch { res.status(503).json({ ok: false }); }
  });

  // ---- API & widget publik: boleh dipanggil dari website fakultas/prodi ----
  const cors = (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  };
  app.use('/api', cors, require('./routes/api'));
  app.get('/embed.js', cors, (req, res) => {
    res.type('application/javascript').sendFile(path.join(pub, 'js', 'embed.js'));
  });

  // ---- sesi ----
  app.use(express.urlencoded({ extended: false, limit: '5mb' }));
  app.use(session({
    store: new PgSession({ pool: db.pool, tableName: 'session' }),
    name: 'inco.sid',
    secret: process.env.SESSION_SECRET || (isProd ? (() => { throw new Error('SESSION_SECRET wajib diisi di produksi'); })() : 'dev-secret-change-me'),
    resave: false, saveUninitialized: false,
    cookie: { path: basePath || '/', httpOnly: true, sameSite: 'lax', secure: isProd && process.env.COOKIE_SECURE !== 'false', maxAge: 1000 * 60 * 60 * 8 },
  }));

  // ---- bahasa: /en/... = Inggris, tanpa awalan = Indonesia ----
  app.use((req, res, next) => {
    req.lang = 'id';
    if (!req.url.startsWith('/admin') && /^\/en(\/|\?|$)/.test(req.url)) {
      req.lang = 'en';
      req.url = req.url.replace(/^\/en/, '') || '/';
      if (req.url.startsWith('?')) req.url = '/' + req.url;
    }
    next();
  });

  // ---- cache pengaturan situs ----
  let cache = { at: 0, data: {} };
  async function getSettings() {
    if (Date.now() - cache.at < 15000) return cache.data;
    const rows = await db.all('SELECT key, value FROM settings');
    cache = { at: Date.now(), data: Object.fromEntries(rows.map((r) => [r.key, r.value])) };
    return cache.data;
  }
  app.locals.invalidateSettings = () => { cache.at = 0; };

  app.use(async (req, res, next) => {
    try {
      const settings = await getSettings();
      const i18n = makeI18n(req.lang, settings, basePath);
      let originUrl = `${req.protocol}://${req.get('host')}`;
      if (process.env.PUBLIC_URL) {
        try { originUrl = new URL(process.env.PUBLIC_URL).origin; } catch {}
      }
      Object.assign(res.locals, i18n, {
        H, L, settings, req, basePath, originUrl,
        csrf: () => sec.csrfToken(req),
        altUrl: (to) => altLangUrl(req.originalUrl, to, basePath),
        siteUrl: (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}${basePath}`).replace(/\/+$/, ''),
        flash: null, title: '',
      });
      if (req.session && req.session.flash) { res.locals.flash = req.session.flash; delete req.session.flash; }
      next();
    } catch (e) { next(e); }
  });

  // ---- admin ----
  const admin = express.Router();
  admin.use(auth.loadUser);
  admin.use(auth.router);
  admin.use(auth.requireAuth);
  admin.use((req, res, next) => {
    res.locals.nav = adminCore.buildNav(req.user);
    res.locals.adminPath = req.path;
    res.set('Cache-Control', 'no-store');
    next();
  });
  admin.use(adminCore.router);
  admin.use(adminExtra);
  app.use('/admin', admin);

  // ---- publik ----
  app.use('/', require('./routes/public'));

  app.use((req, res) => res.status(404).render('error', { code: 404, message: res.locals.t('Halaman tidak ditemukan.') }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    if (res.headersSent) return;
    const t = res.locals.t || ((s) => s);
    res.status(500).render('error', { code: 500, message: isProd ? t('Terjadi kesalahan pada server.') : String(err.stack || err) });
  });
  if (basePath) {
    const root = express();
    root.disable('x-powered-by');
    root.use(basePath, app);
    return root;
  }
  return app;
}

module.exports = { createApp };

if (require.main === module) {
  (async () => {
    if (process.env.AUTO_MIGRATE !== 'false') await require('./migrate')();
    const app = await createApp();
    const port = parseInt(process.env.PORT || '3000', 10);
    app.listen(port, () => console.log(`INCO UIKA berjalan di http://localhost:${port}${basePath}  (terjemahan: ${tr.status().hint})`));
  })().catch((e) => { console.error(e); process.exit(1); });
}
