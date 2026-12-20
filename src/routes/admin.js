// Mesin CMS generik: daftar, tambah, ubah, hapus untuk semua resource di config/resources.js
const express = require('express');
const db = require('../db');
const { resources, byKey } = require('../config/resources');
const L = require('../lib/labels');
const H = require('../lib/helpers');
const sec = require('../lib/security');
const tr = require('../lib/translate');
const { hooks, canModify, inUnitScope, isUnit } = require('../lib/resourceHooks');
const { chainFor } = require('../lib/chain');
const { requireRole } = require('./auth');

const router = express.Router();
router.param('id', (req, res, next, v) => (/^\d+$/.test(v) ? next() : next('route'))); // Express 5: tanpa regex di path
const PAGE_SIZE = 20;
const HAS_UPDATED_AT = new Set(['pages', 'partners', 'agreements']);
const HAS_CREATED_BY = new Set(['agreements', 'activities']);

// ---------- util ----------
async function audit(req, action, resource, recordId, detail) {
  try {
    await db.query('INSERT INTO audit_log(user_id,user_name,action,resource,record_id,detail,ip) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [req.user.id, req.user.name, action, resource, recordId || null, detail ? String(detail).slice(0, 300) : null, req.ip]);
  } catch (e) { console.error('audit gagal', e.message); }
}
function flash(req, type, msgs) {
  req.session.flash = { type, msgs: [].concat(msgs).filter(Boolean) };
}
const deny = (res, code, message) => res.status(code).render('error', { code, message });

function loadResource(req, res, next) {
  const R = byKey[req.params.key];
  if (!R) return deny(res, 404, 'Jenis konten tidak ditemukan.');
  if (!R.roles.includes(req.user.role)) return deny(res, 403, 'Anda tidak memiliki akses ke bagian ini.');
  req.R = R; res.locals.R = R;
  next();
}

function scopeConds(R, user, params, alias = 't') {
  const conds = [];
  if (R.scope === 'faculty' && isUnit(user)) {
    params.push(user.faculty_id || 0); conds.push(`${alias}.faculty_id = $${params.length}`);
    if (user.study_program_id) { params.push(user.study_program_id); conds.push(`${alias}.study_program_id = $${params.length}`); }
  }
  return conds;
}

const agrLabel = (r) => `[${r.doc_type}] ${r.number || 'tanpa nomor'} — ${H.truncate(r.title, 70)} (${r.partner_name})`;

async function loadOptions(R, user, existing) {
  const out = {};
  for (const f of R.fields) {
    if (f.type === 'rel') {
      const { table, label, orderBy } = f.rel;
      const extra = table === 'study_programs' ? ', faculty_id' : '';
      let rows = await db.all(`SELECT id, ${label} AS label${extra} FROM ${table} ORDER BY ${orderBy}`);
      if (isUnit(user) && table === 'study_programs') rows = rows.filter((r) => r.faculty_id === user.faculty_id);
      out[f.name] = rows.map((r) => ({ value: r.id, label: r.label, data: { faculty: r.faculty_id } }));
    } else if (f.type === 'parent') {
      const params = [existing ? existing.id : 0];
      let sql = `SELECT id, doc_type, number, title, partner_id, partner_name, faculty_id FROM v_agreements
                 WHERE doc_type IN ('MoU','MoA') AND id <> $1`;
      if (isUnit(user)) { params.push(user.faculty_id || 0); sql += ` AND (doc_type='MoU' OR faculty_id=$2)`; }
      sql += ' ORDER BY partner_name, doc_type, start_date DESC NULLS LAST';
      out[f.name] = (await db.all(sql, params)).map((r) => ({ value: r.id, label: agrLabel(r), data: { partner: r.partner_id, type: r.doc_type } }));
    } else if (f.type === 'agreementPicker') {
      const params = [];
      let sql = `SELECT id, doc_type, number, title, partner_id, partner_name, faculty_id, study_program_id FROM v_agreements`;
      if (isUnit(user)) { params.push(user.faculty_id || 0); sql += ` WHERE (level='universitas' OR faculty_id=$1)`; }
      sql += ` ORDER BY partner_name, CASE doc_type WHEN 'MoU' THEN 0 WHEN 'MoA' THEN 1 ELSE 2 END, start_date DESC NULLS LAST LIMIT 2000`;
      out[f.name] = (await db.all(sql, params)).map((r) => ({
        value: r.id, label: agrLabel(r), data: { partner: r.partner_id, type: r.doc_type, faculty: r.faculty_id, prodi: r.study_program_id },
      }));
    }
  }
  return out;
}

// Nilai awal formulir baru (default + isian dari tautan, mis. “+ Tambah PKS turunan”)
async function newDefaults(R, query) {
  const v = {};
  R.fields.forEach((f) => { if (f.default !== undefined) v[f.name] = f.default; });
  const allow = ['doc_type', 'parent_id', 'partner_id', 'agreement_id', 'category', 'direction', 'type', 'name', 'country', 'website'];
  allow.forEach((k) => { if (query[k] && R.fields.some((f) => f.name === k)) v[k] = /^\d+$/.test(query[k]) ? parseInt(query[k], 10) : query[k]; });
  if (R.key === 'agreements' && v.parent_id) {
    const p = await db.one('SELECT * FROM agreements WHERE id=$1', [v.parent_id]);
    if (p) {
      v.partner_id = p.partner_id; v.faculty_id = p.faculty_id; v.study_program_id = p.study_program_id;
      v.level = p.doc_type === 'MoU' ? 'fakultas' : (p.study_program_id ? 'prodi' : 'fakultas');
      if (!query.doc_type) v.doc_type = p.doc_type === 'MoU' ? 'MoA' : 'PKS';
    }
  }
  if (R.key === 'activities' && v.agreement_id) {
    const a = await db.one('SELECT * FROM agreements WHERE id=$1', [v.agreement_id]);
    if (a) { v.partner_id = a.partner_id; v.faculty_id = a.faculty_id; v.study_program_id = a.study_program_id; }
  }
  if (R.key === 'partners' && query.from_submission) {
    // calon mitra dari usulan: isi nama, negara, dan website instansi tujuan
    const s = await db.one('SELECT * FROM submissions WHERE id=$1', [parseInt(query.from_submission, 10) || 0]);
    if (s) {
      v.name = s.org_name; v.country = s.org_country || (s.request_kind === 'initiative' ? '' : 'Indonesia');
      v.website = s.target_org_website || ''; v.category = v.country && !/^indonesia$/i.test(v.country) ? 'pt_internasional' : 'pt_nasional';
    }
  }
  if (R.key === 'agreements' && query.from_submission) {
    const s = await db.one('SELECT * FROM submissions WHERE id=$1', [parseInt(query.from_submission, 10) || 0]);
    if (s) {
      v.doc_type = s.proposed_type; v.title = s.title; v.description = s.description ? `<p>${H.stripHtml(s.description)}</p>` : '';
      v.status = 'proses'; v.faculty_id = s.faculty_id; v.parent_id = v.parent_id || s.parent_agreement_id;
      v.from_submission = s.id; v.pic_name = s.contact_name; v.pic_email = s.contact_email;
      const p = await db.one('SELECT id FROM partners WHERE lower(name)=lower($1)', [s.org_name]);
      if (p) v.partner_id = p.id;
    }
  }
  return v;
}

// ---------- DAFTAR ----------
router.get('/r/:key', loadResource, async (req, res, next) => {
  try {
    const R = req.R;
    const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const params = []; const where = scopeConds(R, req.user, params);
    const q = String(req.query.q || '').trim();
    if (q && R.search) {
      params.push(`%${q}%`);
      where.push('(' + R.search.map((c) => `${c}::text ILIKE $${params.length}`).join(' OR ') + ')');
    }
    const active = {};
    for (const f of R.filters || []) {
      const val = req.query[f.name];
      if (val === undefined || val === '') continue;
      if (!f.options.some((o) => String(o[0]) === String(val))) continue;
      active[f.name] = val;
      params.push(f.bool ? val === 'true' : val);
      where.push(`t.${f.name} = $${params.length}`);
    }
    if (R.key === 'agreements' && req.query.orphan === '1') where.push(`t.doc_type <> 'MoU' AND t.parent_id IS NULL`);
    if (R.key === 'activities' && req.query.orphan === '1') where.push('t.agreement_id IS NULL');
    const from = R.from || `${R.table} t`;
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = (await db.one(`SELECT count(*)::int AS n FROM ${from} ${w}`, params)).n;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const rows = await db.all(
      `SELECT ${R.select || 't.*'} FROM ${from} ${w} ORDER BY ${R.orderBy || 't.id DESC'} LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`, params);
    res.render('admin/list', { title: R.title, rows, total, page, pages, q, active, orphan: req.query.orphan === '1',
      qs: (extra) => new URLSearchParams({ ...(q ? { q } : {}), ...active, ...(req.query.orphan ? { orphan: '1' } : {}), ...extra }).toString() });
  } catch (e) { next(e); }
});

// ---------- FORMULIR BARU / UBAH ----------
async function renderForm(req, res, R, { values, existing, errors = [], status = 200 }) {
  const options = await loadOptions(R, req.user, existing);
  let chain = null;
  if (existing && R.key === 'agreements') chain = await chainFor(existing.id);
  if (existing && R.key === 'activities' && existing.agreement_id) chain = await chainFor(existing.agreement_id);
  if (!existing && R.key === 'agreements' && values.parent_id) chain = await chainFor(values.parent_id);
  res.status(status).render('admin/form', {
    title: existing ? `Ubah ${R.singular}` : `Tambah ${R.singular}`, R, values, existing, errors, options, chain,
    trInfo: tr.status(), hiddenFields: (f) => f.hideForUnit && isUnit(req.user) || (isUnit(req.user) && f.name === 'study_program_id' && req.user.study_program_id),
  });
}

router.get('/r/:key/new', loadResource, async (req, res, next) => {
  try {
    if (req.R.noCreate) return deny(res, 403, 'Konten jenis ini tidak dapat ditambah.');
    await renderForm(req, res, req.R, { values: await newDefaults(req.R, req.query), existing: null });
  } catch (e) { next(e); }
});

router.get('/r/:key/:id/edit', loadResource, async (req, res, next) => {
  try {
    const R = req.R;
    const existing = await db.one(`SELECT * FROM ${R.table} WHERE id=$1`, [req.params.id]);
    if (!existing) return deny(res, 404, 'Data tidak ditemukan.');
    if (isUnit(req.user) && !inUnitScope(req.user, existing)) return deny(res, 403, 'Data ini berada di luar cakupan unit Anda.');
    const readOnly = !canModify(req.user, R, existing);
    await renderForm(req, res, R, { values: { ...existing }, existing: { ...existing, readOnly } });
  } catch (e) { next(e); }
});

// ---------- PENYIMPANAN ----------
function parseField(f, raw, errors) {
  const label = f.label;
  const s = raw === undefined || raw === null ? '' : String(raw);
  switch (f.type) {
    case 'text': case 'textarea': case 'url': case 'email': {
      const v = s.trim();
      const max = f.type === 'textarea' ? 10000 : 600;
      if (v.length > max) { errors.push(`${label}: terlalu panjang (maks ${max} karakter).`); return v.slice(0, max); }
      if (v && f.type === 'url' && !H.safeUrl(v)) { errors.push(`${label}: harus diawali http:// atau https://`); return ''; }
      if (v && f.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { errors.push(`${label}: format email tidak valid.`); return ''; }
      return v;
    }
    case 'richtext': return H.cleanRich(s);
    case 'number': {
      if (s.trim() === '') return (typeof f.default === 'number' ? f.default : null);
      const n = Number(s.replace(',', '.'));
      if (!Number.isFinite(n)) { errors.push(`${label}: harus berupa angka.`); return null; }
      if (f.min !== undefined && n < f.min) errors.push(`${label}: minimal ${f.min}.`);
      if (f.max !== undefined && n > f.max) errors.push(`${label}: maksimal ${f.max}.`);
      return n;
    }
    case 'date': {
      if (!s) return null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(new Date(s))) { errors.push(`${label}: tanggal tidak valid.`); return null; }
      return s;
    }
    case 'datetime': {
      if (!s) return f.default === 'now' ? new Date().toISOString() : null;
      const d = new Date(s);
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) || isNaN(d)) { errors.push(`${label}: tanggal/waktu tidak valid.`); return null; }
      return d;
    }
    case 'select': {
      if (s === '') return (f.default !== undefined && f.default !== '' ? f.default : null);
      if (!f.options.some((o) => String(o[0]) === s)) { errors.push(`${label}: pilihan tidak valid.`); return null; }
      return s;
    }
    case 'checkbox': return s === 'on' || s === 'true' || s === '1';
    case 'rel': case 'parent': case 'agreementPicker': {
      if (s === '') return null;
      if (!/^\d+$/.test(s)) { errors.push(`${label}: pilihan tidak valid.`); return null; }
      return parseInt(s, 10);
    }
    default: return s.trim();
  }
}

async function handleSave(req, res, next, R, id) {
  try {
    const user = req.user;
    let existing = null;
    if (id) {
      existing = await db.one(`SELECT * FROM ${R.table} WHERE id=$1`, [id]);
      if (!existing) { sec.discardUploads(req); return deny(res, 404, 'Data tidak ditemukan.'); }
      if (!canModify(user, R, existing)) { sec.discardUploads(req); return deny(res, 403, 'Anda tidak dapat mengubah data ini.'); }
    } else if (R.noCreate) { sec.discardUploads(req); return deny(res, 403, 'Konten jenis ini tidak dapat ditambah.'); }

    const errors = [];
    if (req.uploadError) errors.push(req.uploadError);
    const body = req.body || {};
    const vals = {};
    const hasTr = R.fields.some((f) => f.tr);

    for (const f of R.fields) {
      if (f.section || f.readonly || f.virtual) continue;
      if (f.hideForUnit && isUnit(user)) continue;
      if (f.type === 'image' || f.type === 'file') continue;
      if (f.type === 'slug') { const raw = String(body[f.name] || '').trim(); vals[f.name] = raw ? H.makeSlug(raw) : ''; continue; }
      if (f.name === 'study_program_id' && isUnit(user) && user.study_program_id) continue;
      vals[f.name] = parseField(f, body[f.name], errors);
      if (f.tr) vals[`${f.name}_en`] = parseField({ ...f, label: `${f.label} (EN)` }, body[`${f.name}_en`], errors);
    }
    // berkas
    const newFiles = []; const replaced = [];
    for (const f of R.fields) {
      if (f.type !== 'image' && f.type !== 'file') continue;
      const up = (req.files || []).find((x) => x.fieldname === f.name);
      if (up) {
        const ext = require('path').extname(up.originalname).toLowerCase();
        if (f.type === 'image' && !sec.IMAGE_EXT.includes(ext)) errors.push(`${f.label}: harus berupa gambar (JPG, PNG, WebP, GIF).`);
        else if (!sec.magicOk(up)) errors.push(`${f.label}: isi berkas tidak sesuai dengan ekstensinya.`);
        else { vals[f.name] = sec.toPublicPath(up); newFiles.push(up); if (existing && existing[f.name]) replaced.push(existing[f.name]); continue; }
      }
      if (existing) {
        if (body[`remove_${f.name}`]) { vals[f.name] = null; if (existing[f.name]) replaced.push(existing[f.name]); } else vals[f.name] = existing[f.name];
      } else vals[f.name] = null;
      if (f.required && !vals[f.name] && !up) errors.push(`${f.label} wajib diisi.`);
    }
    // wajib isi (untuk kolom dwi bahasa cukup salah satu)
    for (const f of R.fields) {
      if (!f.required || f.section || f.readonly || f.virtual || f.type === 'image' || f.type === 'file') continue;
      if (f.hideForUnit && isUnit(user)) continue;
      const has = (v) => v !== null && v !== undefined && String(v).trim() !== '' && !(f.type === 'richtext' && tr.isEmpty(v, true));
      if (!has(vals[f.name]) && !(f.tr && has(vals[`${f.name}_en`]))) errors.push(`${f.label} wajib diisi.`);
    }
    // aturan bisnis
    const hook = hooks[R.key];
    if (hook && hook.before) await hook.before({ user, vals, existing, errors, body, R });

    const fail = async (msgs, code = 422) => {
      sec.discardUploads(req);
      const display = { ...(existing || {}), ...vals };
      await renderForm(req, res, R, { values: display, existing: existing && { ...existing, readOnly: false }, errors: msgs, status: code });
    };
    if (errors.length) return fail(errors);

    // terjemahan otomatis
    let auto = (existing && existing.i18n_auto) || {};
    let notes = [];
    if (hasTr) {
      const trFields = R.fields.filter((f) => f.tr).map((f) => ({ name: f.name, label: f.label, html: f.type === 'richtext' }));
      const mode = ['auto', 'force_en', 'force_id', 'off'].includes(body._tmode) ? body._tmode : 'auto';
      const r = await tr.reconcile({ fields: trFields, oldRow: existing, vals, mode });
      Object.assign(vals, r.vals); auto = r.auto; notes = r.notes;
    }
    // slug unik
    for (const f of R.fields.filter((x) => x.type === 'slug')) {
      const base = vals[f.name] || vals[f.from] || vals[`${f.from}_en`] || (existing && existing[f.name]) || 'item';
      vals[f.name] = (!vals[f.name] && existing && existing[f.name]) ? existing[f.name] : await H.uniqueSlug(R.table, base, existing && existing.id);
    }

    // simpan
    const cols = []; const pv = []; const ph = [];
    const add = (c, v, cast = '') => { pv.push(v); cols.push(c); ph.push(`$${pv.length}${cast}`); };
    for (const f of R.fields) {
      if (f.section || f.readonly || f.virtual) continue;
      if (f.name in vals) add(f.name, vals[f.name]);
      if (f.tr && `${f.name}_en` in vals) add(`${f.name}_en`, vals[`${f.name}_en`]);
    }
    (R.extraColumns || []).forEach((c) => { if (c in vals) add(c, vals[c]); });
    if (hasTr) add('i18n_auto', JSON.stringify(auto), '::jsonb');
    if (!existing && HAS_CREATED_BY.has(R.table)) add('created_by', user.id);
    let savedId = id;
    try {
      if (existing) {
        const set = cols.map((c, i) => `${c}=${ph[i]}`).concat(HAS_UPDATED_AT.has(R.table) ? ['updated_at=now()'] : []);
        await db.query(`UPDATE ${R.table} SET ${set.join(', ')} WHERE id=$${pv.length + 1}`, [...pv, id]);
      } else {
        savedId = (await db.one(`INSERT INTO ${R.table} (${cols.join(',')}) VALUES (${ph.join(',')}) RETURNING id`, pv)).id;
      }
    } catch (e) {
      const msg = e.code === '23505' ? 'Data dengan nilai yang sama sudah ada (nomor dokumen, slug, kode, atau email harus unik).'
        : e.code === '23503' ? 'Salah satu pilihan terkait tidak valid.'
          : e.code === 'P0001' ? e.message.replace(/^.*?: /, '')
            : e.code === '23514' ? 'Data tidak memenuhi aturan basis data (periksa tanggal dan pilihan).' : null;
      if (!msg) throw e;
      return fail([msg]);
    }
    replaced.forEach(sec.removeUploaded);
    if (body._from_submission && R.key === 'agreements') {
      const sid = parseInt(body._from_submission, 10);
      if (sid) {
        await db.query('UPDATE submissions SET agreement_id=$1, updated_at=now() WHERE id=$2', [savedId, sid]);
        await db.query(`INSERT INTO submission_logs(submission_id,status,note,is_public,user_id) VALUES ($1,'penandatanganan',$2,true,$3)`,
          [sid, 'Dokumen kerjasama dibuat dan sedang diproses.', user.id]);
      }
    }
    await audit(req, existing ? 'update' : 'create', R.key, savedId, vals.title || vals.name || vals.label || '');

    const msgs = [];
    let warn = [...notes];
    if (R.key === 'agreements') {
      const c = await chainFor(savedId);
      if (c) warn = warn.concat(c.warnings);
    }
    flash(req, warn.length ? 'warn' : 'ok', [`${R.singular} berhasil disimpan.`, ...warn]);
    if (R.key === 'agreements' || R.key === 'activities') return res.redirect(`/admin/r/${R.key}/${savedId}/edit`);
    return res.redirect(`/admin/r/${R.key}`);
  } catch (e) { sec.discardUploads(req); next(e); }
}

const upload = sec.runUpload(sec.adminUpload.any());
router.post('/r/:key', loadResource, sec.csrfCheck, upload, (req, res, next) => handleSave(req, res, next, req.R, null));
router.post('/r/:key/:id', loadResource, sec.csrfCheck, upload, (req, res, next) => handleSave(req, res, next, req.R, parseInt(req.params.id, 10)));

// ---------- HAPUS ----------
router.post('/r/:key/:id/delete', loadResource, sec.csrfCheck, async (req, res, next) => {
  try {
    const R = req.R; const user = req.user;
    if (R.noDelete) return deny(res, 403, 'Konten jenis ini tidak dapat dihapus.');
    const row = await db.one(`SELECT * FROM ${R.table} WHERE id=$1`, [req.params.id]);
    if (!row) return deny(res, 404, 'Data tidak ditemukan.');
    if (!canModify(user, R, row)) return deny(res, 403, 'Anda tidak dapat menghapus data ini.');
    const hook = hooks[R.key];
    if (hook && hook.beforeDelete) {
      const msg = await hook.beforeDelete({ user, row });
      if (msg) { flash(req, 'err', msg); return res.redirect(req.get('referer') && req.get('referer').startsWith(`${req.protocol}://${req.get('host')}/admin`) ? req.get('referer') : `/admin/r/${R.key}`); }
    }
    try { await db.query(`DELETE FROM ${R.table} WHERE id=$1`, [row.id]); } catch (e) {
      if (e.code === '23503') { flash(req, 'err', 'Data tidak dapat dihapus karena masih dipakai oleh data lain.'); return res.redirect(`/admin/r/${R.key}`); }
      throw e;
    }
    R.fields.filter((f) => f.type === 'image' || f.type === 'file').forEach((f) => sec.removeUploaded(row[f.name]));
    await audit(req, 'delete', R.key, row.id, row.title || row.name || row.label || '');
    flash(req, 'ok', `${R.singular} dihapus.`);
    res.redirect(`/admin/r/${R.key}`);
  } catch (e) { next(e); }
});

module.exports = { router, audit, flash, deny, buildNav };

function buildNav(user) {
  const ok = (R) => R.roles.includes(user.role);
  const link = (R) => ({ href: `/admin/r/${R.key}`, label: R.title });
  const items = (group) => resources.filter((r) => r.group === group && ok(r)).map(link);
  const isEditor = user.role !== 'unit';
  const nav = [{ title: null, items: [{ href: '/admin', label: 'Dashboard' }] }];
  nav.push({
    title: 'Dokumen & Kegiatan',
    items: [
      { href: '/admin/r/agreements', label: 'Dokumen Kerjasama' },
      { href: '/admin/tree', label: 'Pohon Rantai Dokumen' },
      { href: '/admin/r/activities', label: 'Realisasi Kegiatan' },
      ...(isEditor ? [{ href: '/admin/r/mobility', label: 'Data Mobilitas' }, { href: '/admin/submissions', label: 'Pengajuan Kerjasama' }] : []),
    ],
  });
  if (isEditor) {
    nav.push({ title: 'Mitra & Program', items: items('Mitra & Program') });
    nav.push({ title: 'Konten Website', items: items('Konten Website') });
    nav.push({ title: 'Referensi', items: items('Referensi') });
    nav.push({
      title: 'Sistem',
      items: [
        { href: '/admin/settings', label: 'Pengaturan Situs' },
        { href: '/admin/messages', label: 'Pesan Masuk' },
        { href: '/admin/translate', label: 'Terjemahan Otomatis' },
        ...items('Sistem'),
        ...(user.role === 'superadmin' ? [{ href: '/admin/audit', label: 'Log Aktivitas' }] : []),
      ],
    });
  }
  return nav;
}
