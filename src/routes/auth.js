const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const db = require('../db');
const { csrfToken, csrfCheck } = require('../lib/security');

const router = express.Router();
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).render('admin/login', { error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.', csrf: csrfToken(req), email: '' }),
});

// Memuat pengguna dari sesi pada setiap permintaan /admin
async function loadUser(req, res, next) {
  req.user = null;
  if (req.session && req.session.uid) {
    const u = await db.one('SELECT id, name, email, role, faculty_id, study_program_id, active FROM users WHERE id=$1', [req.session.uid]);
    if (u && u.active) req.user = u;
    else delete req.session.uid;
  }
  res.locals.user = req.user;
  next();
}
const requireAuth = (req, res, next) => (req.user ? next() : res.redirect('/admin/login'));
const requireRole = (...roles) => (req, res, next) => {
  if (req.user && roles.includes(req.user.role)) return next();
  return res.status(403).render('error', { code: 403, message: 'Anda tidak memiliki akses ke halaman ini.' });
};

router.get('/login', (req, res) => {
  if (req.user) return res.redirect('/admin');
  res.render('admin/login', { error: null, csrf: csrfToken(req), email: '' });
});

router.post('/login', loginLimiter, csrfCheck, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const fail = (msg) => res.status(401).render('admin/login', { error: msg, csrf: csrfToken(req), email });
    const u = await db.one('SELECT * FROM users WHERE lower(email)=$1', [email]);
    if (u && u.locked_until && new Date(u.locked_until) > new Date()) {
      await bcrypt.compare(password, DUMMY_HASH);
      return fail('Akun terkunci sementara karena terlalu banyak percobaan. Coba lagi nanti.');
    }
    const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
    if (!u || !ok || !u.active) {
      if (u) {
        const n = u.failed_logins + 1;
        await db.query('UPDATE users SET failed_logins=$2, locked_until=$3 WHERE id=$1',
          [u.id, n >= 5 ? 0 : n, n >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null]);
      }
      return fail('Email atau kata sandi salah.');
    }
    await db.query('UPDATE users SET failed_logins=0, locked_until=NULL, last_login=now() WHERE id=$1', [u.id]);
    // regenerasi sesi untuk mencegah session fixation
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.uid = u.id;
      db.query(`INSERT INTO audit_log(user_id,user_name,action,ip) VALUES ($1,$2,'login',$3)`, [u.id, u.name, req.ip]).catch(() => {});
      req.session.save(() => res.redirect('/admin'));
    });
  } catch (e) { next(e); }
});

router.post('/logout', csrfCheck, (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

module.exports = { router, loadUser, requireAuth, requireRole };
