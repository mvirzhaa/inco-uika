// Halaman admin khusus: dashboard, pohon rantai dokumen, pengaturan situs, pengajuan, pesan, terjemahan, log, profil
const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const db = require('../db');
const L = require('../lib/labels');
const H = require('../lib/helpers');
const sec = require('../lib/security');
const tr = require('../lib/translate');
const settingsCfg = require('../config/settings');
const { resources } = require('../config/resources');
const { fullForest } = require('../lib/chain');
const { isUnit } = require('../lib/resourceHooks');
const { requireRole } = require('./auth');
const { audit, flash, deny } = require('./admin');

const router = express.Router();
router.param('id', (req, res, next, v) => (/^\d+$/.test(v) ? next() : next('route'))); // Express 5: tanpa regex di path
const editors = requireRole('superadmin', 'editor');

function unitWhere(user, alias = '', startIdx = 1) {
  const a = alias ? `${alias}.` : '';
  if (!isUnit(user)) return { sql: '', params: [] };
  const params = [user.faculty_id || 0];
  let sql = `${a}faculty_id = $${startIdx}`;
  if (user.study_program_id) { params.push(user.study_program_id); sql += ` AND ${a}study_program_id = $${startIdx + 1}`; }
  return { sql, params };
}

// ---------- Dashboard ----------
router.get('/', async (req, res, next) => {
  try {
    const u = unitWhere(req.user);
    const w = u.sql ? `WHERE ${u.sql}` : '';
    const and = u.sql ? `AND ${u.sql}` : '';
    const counts = await db.one(
      `SELECT count(*) FILTER (WHERE eff_status='aktif')::int AS aktif,
              count(*) FILTER (WHERE eff_status='kedaluwarsa')::int AS kedaluwarsa,
              count(*) FILTER (WHERE eff_status IN ('proses','draft'))::int AS proses,
              count(*) FILTER (WHERE doc_type='MoU')::int AS mou,
              count(*) FILTER (WHERE doc_type='MoA')::int AS moa,
              count(*) FILTER (WHERE doc_type IN ('PKS','IA'))::int AS impl
       FROM v_agreements ${w}`, u.params);
    const acts = (await db.one(`SELECT count(*)::int AS n FROM activities ${w}`, u.params)).n;
    const expiring = await db.all(
      `SELECT id, doc_type, number, title, partner_name, end_date FROM v_agreements
       WHERE eff_status='aktif' AND end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 90 ${and} ORDER BY end_date LIMIT 8`, u.params);
    // Pemeriksaan keterhubungan rantai dokumen
    const integrity = await db.one(
      `SELECT
        (SELECT count(*) FROM v_agreements WHERE doc_type <> 'MoU' AND parent_id IS NULL ${and})::int AS orphan_docs,
        (SELECT count(*) FROM v_agreements a WHERE doc_type IN ('PKS','IA') AND eff_status='aktif' ${and.replace(/faculty_id/g, 'a.faculty_id').replace(/study_program_id/g, 'a.study_program_id')}
           AND NOT EXISTS (SELECT 1 FROM activities x WHERE x.agreement_id = a.id))::int AS impl_without_act,
        (SELECT count(*) FROM activities ${w})::int AS dummy,
        (SELECT count(*) FROM activities WHERE agreement_id IS NULL ${and})::int AS act_without_basis,
        (SELECT count(*) FROM activities x JOIN v_agreements a ON a.id=x.agreement_id
           WHERE x.status='berjalan' AND a.eff_status IN ('kedaluwarsa','dibatalkan') ${and.replace(/faculty_id/g, 'x.faculty_id').replace(/study_program_id/g, 'x.study_program_id')})::int AS running_on_expired`, u.params);
    let extra = {};
    if (req.user.role !== 'unit') {
      extra = await db.one(`SELECT (SELECT count(*) FROM submissions WHERE status NOT IN ('selesai','ditolak'))::int AS submissions,
                                   (SELECT count(*) FROM contact_messages WHERE NOT is_read)::int AS messages,
                                   (SELECT count(*) FROM partners WHERE active)::int AS partners`);
    }
    const recent = await db.all(`SELECT id, doc_type, number, title, partner_name, eff_status, created_at FROM v_agreements ${w} ORDER BY created_at DESC LIMIT 6`, u.params);
    res.render('admin/dashboard', { title: 'Dashboard', counts, acts, expiring, integrity, extra, recent });
  } catch (e) { next(e); }
});

// ---------- Pohon rantai dokumen ----------
router.get('/tree', async (req, res, next) => {
  try {
    const partnerId = parseInt(req.query.partner, 10) || null;
    let where = ''; let params = [];
    if (isUnit(req.user)) {
      const s = unitWhere(req.user);
      where = `id IN (WITH RECURSIVE s AS (SELECT id, parent_id FROM agreements WHERE ${s.sql}
                 UNION SELECT a.id, a.parent_id FROM agreements a JOIN s ON a.id = s.parent_id) SELECT id FROM s)`;
      params = s.params;
    }
    const { roots, orphanActs } = await fullForest({ where, params, partnerId });
    const byPartner = new Map();
    roots.forEach((n) => { if (!byPartner.has(n.partner_id)) byPartner.set(n.partner_id, { id: n.partner_id, name: n.partner_name, nodes: [] }); byPartner.get(n.partner_id).nodes.push(n); });
    const partners = await db.all('SELECT DISTINCT p.id, p.name FROM partners p JOIN agreements a ON a.partner_id=p.id ORDER BY p.name');
    res.render('admin/tree', { title: 'Pohon Rantai Dokumen', groups: [...byPartner.values()], orphanActs: isUnit(req.user) ? [] : orphanActs, partners, partnerId });
  } catch (e) { next(e); }
});

// ---------- Pengaturan situs ----------
async function getSettings() {
  const rows = await db.all('SELECT key, value FROM settings');
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  let auto = {};
  try { auto = JSON.parse(m.i18n_auto || '{}'); } catch { auto = {}; }
  return { values: m, auto };
}

router.get('/settings', editors, async (req, res, next) => {
  try {
    const { values } = await getSettings();
    res.render('admin/settings', { title: 'Pengaturan Situs', groups: settingsCfg.groups, values, errors: [], trInfo: tr.status() });
  } catch (e) { next(e); }
});

router.post('/settings', editors, sec.csrfCheck, sec.runUpload(sec.adminUpload.any()), async (req, res, next) => {
  try {
    const { values: cur, auto: curAuto } = await getSettings();
    const body = req.body || {};
    const errors = [];
    if (req.uploadError) errors.push(req.uploadError);
    const vals = {};
    const items = settingsCfg.groups.flatMap((g) => g.items);
    for (const it of items) {
      if (it.type === 'image') {
        const up = (req.files || []).find((f) => f.fieldname === it.key);
        if (up) {
          if (!sec.IMAGE_EXT.includes(require('path').extname(up.originalname).toLowerCase()) || !sec.magicOk(up)) errors.push(`${it.label}: berkas bukan gambar yang valid.`);
          else { vals[it.key] = sec.toPublicPath(up); if (cur[it.key]) sec.removeUploaded(cur[it.key]); }
        } else if (body[`remove_${it.key}`]) { vals[it.key] = ''; if (cur[it.key]) sec.removeUploaded(cur[it.key]); }
        continue;
      }
      const clean = (v) => {
        const s = String(v === undefined ? '' : v).trim().slice(0, 2000);
        if (it.type === 'url' && s && !H.safeUrl(s)) { errors.push(`${it.label}: harus diawali http:// atau https://`); return ''; }
        if (it.type === 'email' && s && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) { errors.push(`${it.label}: email tidak valid.`); return ''; }
        return s;
      };
      vals[it.key] = clean(body[it.key]);
      if (it.tr) vals[`${it.key}_en`] = clean(body[`${it.key}_en`]);
    }
    if (errors.length) {
      sec.discardUploads(req);
      return res.status(422).render('admin/settings', { title: 'Pengaturan Situs', groups: settingsCfg.groups, values: { ...cur, ...vals }, errors, trInfo: tr.status() });
    }
    const trItems = items.filter((i) => i.tr).map((i) => ({ name: i.key, label: i.label, html: false }));
    const mode = ['auto', 'force_en', 'force_id', 'off'].includes(body._tmode) ? body._tmode : 'auto';
    const r = await tr.reconcile({ fields: trItems, oldRow: { ...cur, i18n_auto: curAuto }, vals: { ...cur, ...vals }, mode });
    Object.assign(vals, Object.fromEntries(trItems.flatMap((i) => [[i.name, r.vals[i.name]], [`${i.name}_en`, r.vals[`${i.name}_en`]]])));
    vals.i18n_auto = JSON.stringify(r.auto);
    for (const [k, v] of Object.entries(vals)) {
      await db.query(`INSERT INTO settings(key,value,updated_at) VALUES ($1,$2,now())
                      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [k, v]);
    }
    req.app.locals.invalidateSettings && req.app.locals.invalidateSettings();
    await audit(req, 'update', 'settings', null, 'Pengaturan situs');
    flash(req, r.notes.length ? 'warn' : 'ok', ['Pengaturan disimpan.', ...r.notes]);
    res.redirect('/admin/settings');
  } catch (e) { sec.discardUploads(req); next(e); }
});

// ---------- Pengajuan kerjasama ----------
router.get('/submissions', editors, async (req, res, next) => {
  try {
    const status = L.SUBMISSION_STATUS[req.query.status] ? req.query.status : '';
    const rows = await db.all(
      `SELECT s.*, f.name AS faculty_name FROM submissions s LEFT JOIN faculties f ON f.id=s.faculty_id
       ${status ? 'WHERE s.status=$1' : ''} ORDER BY (s.status IN ('selesai','ditolak')), s.created_at DESC LIMIT 200`, status ? [status] : []);
    res.render('admin/submissions', { title: 'Pengajuan Kerjasama', rows, status });
  } catch (e) { next(e); }
});

router.get('/submissions/:id', editors, async (req, res, next) => {
  try {
    const s = await db.one(`SELECT s.*, f.name AS faculty_name, a.title AS agr_title, a.doc_type AS agr_type, a.number AS agr_number,
                              pa.title AS parent_title, pa.doc_type AS parent_type
                            FROM submissions s LEFT JOIN faculties f ON f.id=s.faculty_id
                            LEFT JOIN agreements a ON a.id=s.agreement_id LEFT JOIN agreements pa ON pa.id=s.parent_agreement_id
                            WHERE s.id=$1`, [req.params.id]);
    if (!s) return deny(res, 404, 'Pengajuan tidak ditemukan.');
    const logs = await db.all(`SELECT l.*, u.name AS user_name FROM submission_logs l LEFT JOIN users u ON u.id=l.user_id WHERE submission_id=$1 ORDER BY l.created_at DESC, l.id DESC`, [s.id]);
    res.render('admin/submission', { title: `Pengajuan ${s.code}`, s, logs });
  } catch (e) { next(e); }
});

router.post('/submissions/:id/status', editors, sec.csrfCheck, async (req, res, next) => {
  try {
    const status = String(req.body.status || '');
    if (!L.SUBMISSION_STATUS[status]) return deny(res, 422, 'Status tidak valid.');
    const note = String(req.body.note || '').trim().slice(0, 1000);
    const s = await db.one('SELECT id FROM submissions WHERE id=$1', [req.params.id]);
    if (!s) return deny(res, 404, 'Pengajuan tidak ditemukan.');
    await db.query('UPDATE submissions SET status=$1, updated_at=now() WHERE id=$2', [status, s.id]);
    await db.query('INSERT INTO submission_logs(submission_id,status,note,is_public,user_id) VALUES ($1,$2,$3,$4,$5)',
      [s.id, status, note || null, req.body.is_public === 'on', req.user.id]);
    await audit(req, 'status', 'submissions', s.id, status);
    flash(req, 'ok', 'Status pengajuan diperbarui.');
    res.redirect(`/admin/submissions/${s.id}`);
  } catch (e) { next(e); }
});

// ---------- Pesan masuk ----------
router.get('/messages', editors, async (req, res, next) => {
  try {
    const rows = await db.all('SELECT * FROM contact_messages ORDER BY is_read, created_at DESC LIMIT 200');
    res.render('admin/messages', { title: 'Pesan Masuk', rows, open: null });
  } catch (e) { next(e); }
});
router.get('/messages/:id', editors, async (req, res, next) => {
  try {
    const m = await db.one('UPDATE contact_messages SET is_read=true WHERE id=$1 RETURNING *', [req.params.id]);
    if (!m) return deny(res, 404, 'Pesan tidak ditemukan.');
    const rows = await db.all('SELECT * FROM contact_messages ORDER BY is_read, created_at DESC LIMIT 200');
    res.render('admin/messages', { title: 'Pesan Masuk', rows, open: m });
  } catch (e) { next(e); }
});
router.post('/messages/:id/delete', editors, sec.csrfCheck, async (req, res, next) => {
  try {
    await db.query('DELETE FROM contact_messages WHERE id=$1', [req.params.id]);
    await audit(req, 'delete', 'messages', parseInt(req.params.id, 10));
    flash(req, 'ok', 'Pesan dihapus.');
    res.redirect('/admin/messages');
  } catch (e) { next(e); }
});

// ---------- Log aktivitas ----------
router.get('/audit', requireRole('superadmin'), async (req, res, next) => {
  try {
    const rows = await db.all('SELECT * FROM audit_log ORDER BY id DESC LIMIT 300');
    res.render('admin/audit', { title: 'Log Aktivitas', rows });
  } catch (e) { next(e); }
});

// ---------- Terjemahan otomatis ----------
const trResources = resources.filter((r) => r.fields.some((f) => f.tr) && r.roles.includes('editor'));
function pendingCond(R) {
  return R.fields.filter((f) => f.tr).map((f) => `((coalesce(${f.name}::text,'')<>'' AND coalesce(${f.name}_en::text,'')='') OR (coalesce(${f.name}::text,'')='' AND coalesce(${f.name}_en::text,'')<>''))`).join(' OR ');
}

router.get('/translate', editors, async (req, res, next) => {
  try {
    const rows = [];
    for (const R of trResources) {
      const n = (await db.one(`SELECT count(*)::int AS n FROM ${R.table} WHERE ${pendingCond(R)}`)).n;
      rows.push({ key: R.key, title: R.title, pending: n });
    }
    const usage = await db.one(`SELECT count(*)::int AS calls, coalesce(sum(chars_in),0)::int AS chars,
                                  count(*) FILTER (WHERE NOT ok)::int AS failed FROM translation_usage WHERE created_at > now() - interval '30 days'`);
    res.render('admin/translate', { title: 'Terjemahan Otomatis', rows, trInfo: tr.status(), usage, result: null });
  } catch (e) { next(e); }
});

router.post('/translate/test', editors, sec.csrfCheck, async (req, res, next) => {
  try {
    let msg; let type = 'ok';
    try {
      const a = await tr.translateOne('Selamat datang di kantor kerjasama internasional kami.', 'id', 'en', false);
      const b = await tr.translateOne('Welcome to our international collaboration office.', 'en', 'id', false);
      msg = [`ID→EN: ${a}`, `EN→ID: ${b}`];
    } catch (e) { type = 'err'; msg = `Uji terjemahan gagal: ${e.message}`; }
    flash(req, type, msg);
    res.redirect('/admin/translate');
  } catch (e) { next(e); }
});

router.post('/translate/fill/:key', editors, sec.csrfCheck, async (req, res, next) => {
  try {
    const R = trResources.find((r) => r.key === req.params.key);
    if (!R) return deny(res, 404, 'Jenis konten tidak ditemukan.');
    if (!tr.enabled()) { flash(req, 'err', `Terjemahan otomatis belum aktif: ${tr.status().hint}`); return res.redirect('/admin/translate'); }
    const rows = await db.all(`SELECT * FROM ${R.table} WHERE ${pendingCond(R)} ORDER BY id LIMIT 10`);
    const trFields = R.fields.filter((f) => f.tr).map((f) => ({ name: f.name, label: f.label, html: f.type === 'richtext' }));
    let done = 0; const problems = [];
    for (const row of rows) {
      const vals = {};
      trFields.forEach((f) => { vals[f.name] = row[f.name]; vals[`${f.name}_en`] = row[`${f.name}_en`]; });
      const r = await tr.reconcile({ fields: trFields, oldRow: row, vals, mode: 'auto' });
      if (r.failed) { problems.push(...r.notes.filter((n) => /gagal/.test(n))); continue; }
      const sets = []; const pv = [];
      trFields.forEach((f) => {
        [f.name, `${f.name}_en`].forEach((c) => { if (r.vals[c] !== (row[c] ?? '') && !(r.vals[c] === '' && row[c] == null)) { pv.push(r.vals[c]); sets.push(`${c}=$${pv.length}`); } });
      });
      pv.push(JSON.stringify(r.auto)); sets.push(`i18n_auto=$${pv.length}::jsonb`);
      pv.push(row.id);
      await db.query(`UPDATE ${R.table} SET ${sets.join(', ')} WHERE id=$${pv.length}`, pv);
      done += 1;
    }
    await audit(req, 'translate', R.key, null, `${done} baris`);
    flash(req, problems.length ? 'warn' : 'ok', [`${done} baris diterjemahkan pada “${R.title}”. Jalankan lagi bila masih ada yang tertunda.`, ...problems.slice(0, 3)]);
    res.redirect('/admin/translate');
  } catch (e) { next(e); }
});

// Terjemahkan satu kolom dari formulir (tombol “Terjemahkan” di sebelah kolom)
const previewLimiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => `u${req.user && req.user.id}` });
router.post('/translate/preview', editors, express.json({ limit: '300kb' }), previewLimiter, sec.csrfCheck, async (req, res) => {
  const { text, from, to, html } = req.body || {};
  if (!['id', 'en'].includes(from) || !['id', 'en'].includes(to) || from === to || typeof text !== 'string' || !text.trim()) {
    return res.status(422).json({ error: 'Permintaan tidak valid.' });
  }
  try {
    res.json({ text: await tr.translateOne(text.slice(0, 30000), from, to, !!html) });
  } catch (e) { res.status(502).json({ error: e.message }); }
});

// ---------- Profil (ganti kata sandi sendiri) ----------
router.get('/profile', (req, res) => res.render('admin/profile', { title: 'Profil Saya', errors: [] }));
router.post('/profile', sec.csrfCheck, async (req, res, next) => {
  try {
    const { current, password, confirm } = req.body;
    const errors = [];
    const u = await db.one('SELECT * FROM users WHERE id=$1', [req.user.id]);
    if (!(await bcrypt.compare(String(current || ''), u.password_hash))) errors.push('Kata sandi saat ini salah.');
    if (String(password || '').length < 10) errors.push('Kata sandi baru minimal 10 karakter.');
    if (password !== confirm) errors.push('Konfirmasi kata sandi tidak sama.');
    if (errors.length) return res.status(422).render('admin/profile', { title: 'Profil Saya', errors });
    await db.query('UPDATE users SET password_hash=$1 WHERE id=$2', [await bcrypt.hash(password, 12), u.id]);
    await audit(req, 'password', 'users', u.id);
    flash(req, 'ok', 'Kata sandi diganti.');
    res.redirect('/admin/profile');
  } catch (e) { next(e); }
});

module.exports = router;
