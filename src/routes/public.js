const express = require('express');
const { rateLimit } = require('express-rate-limit');
const db = require('../db');
const L = require('../lib/labels');
const H = require('../lib/helpers');
const sec = require('../lib/security');
const { chainFor, fullForest } = require('../lib/chain');

const router = express.Router();
router.param('id', (req, res, next, v) => (/^\d+$/.test(v) ? next() : next('route'))); // Express 5: tanpa regex di path
const PUBLIC_AGR = `is_public AND eff_status IN ('aktif','kedaluwarsa')`;
const PAGE = 12;

const notFound = (req, res) => res.status(404).render('error', { code: 404, message: res.locals.t('Halaman tidak ditemukan.') });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const intOr = (v, d = null) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
function paging(req, total, size = PAGE) {
  const page = Math.min(Math.max(1, intOr(req.query.page, 1)), Math.max(1, Math.ceil(total / size)));
  return { page, pages: Math.max(1, Math.ceil(total / size)), offset: (page - 1) * size, size, total };
}
const qs = (req, extra = {}) => {
  const p = new URLSearchParams();
  Object.entries({ ...req.query, ...extra }).forEach(([k, v]) => { if (v !== '' && v !== undefined && k !== 'page') p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}&` : '?';
};
const getPage = async (slug) => db.one('SELECT * FROM pages WHERE slug=$1', [slug]);

// ================= BERANDA =================
router.get('/', wrap(async (req, res) => {
  const [slides, st, mob, programs, openCalls, news, events, logos] = await Promise.all([
    db.all('SELECT * FROM hero_slides WHERE active ORDER BY sort_order, id'),
    db.one(`SELECT
      (SELECT count(*) FROM partners WHERE active AND category IN ('pt_internasional','pt_nasional'))::int AS campus,
      (SELECT count(*) FROM partners WHERE active AND category IN ('industri_internasional','industri_nasional'))::int AS industry,
      (SELECT count(*) FROM v_agreements WHERE ${PUBLIC_AGR} AND eff_status='aktif')::int AS agreements,
      (SELECT count(DISTINCT country) FROM partners WHERE active AND country <> 'Indonesia')::int AS countries`),
    db.one(`SELECT coalesce(sum(count) FILTER (WHERE direction='outbound'),0)::int AS outbound,
                   coalesce(sum(count) FILTER (WHERE direction='inbound'),0)::int AS inbound
            FROM mobility_records WHERE participant_type='mahasiswa'`),
    db.all(`SELECT type, count(*)::int AS n FROM programs WHERE active AND status <> 'tutup' AND type IN ('magang_internasional','student_exchange','program_jangka_pendek') GROUP BY type`),
    db.all(`SELECT * FROM programs WHERE active AND open_call AND status IN ('buka','segera') ORDER BY deadline NULLS LAST, id DESC LIMIT 3`),
    db.all(`SELECT * FROM news WHERE status='terbit' AND published_at <= now() ORDER BY featured DESC, published_at DESC LIMIT 3`),
    db.all(`SELECT * FROM events WHERE active AND start_at >= now() - interval '1 day' ORDER BY start_at LIMIT 3`),
    db.all(`SELECT id, name, name_en, logo, website, slug FROM partners WHERE active AND featured AND logo IS NOT NULL ORDER BY name`),
  ]);
  const progCount = Object.fromEntries(programs.map((p) => [p.type, p.n]));
  res.render('public/home', { title: '', slides, st, mob, progCount, openCalls, news, events, logos });
}));

// ================= TENTANG =================
const ABOUT = {
  profil: { title: 'Profil INCO', page: 'profil' },
  'visi-misi': { title: 'Visi, Misi & Sasaran Mutu', page: 'visi-misi' },
  struktur: { title: 'Struktur Organisasi' },
  kebijakan: { title: 'Kebijakan & Regulasi', page: 'kebijakan' },
  laporan: { title: 'Laporan Kinerja', page: 'laporan' },
};
router.get('/tentang', (req, res) => res.redirect(res.locals.u('/tentang/profil')));
router.get('/tentang/:section', wrap(async (req, res) => {
  const cfg = ABOUT[req.params.section];
  if (!cfg) return notFound(req, res);
  const data = { title: cfg.title, section: req.params.section, page: cfg.page ? await getPage(cfg.page) : null };
  if (req.params.section === 'struktur') {
    const m = await db.all(`SELECT * FROM org_members WHERE active ORDER BY sort_order, id`);
    data.divisions = Object.keys(L.ORG_DIVISIONS).map((k) => ({ key: k, members: m.filter((x) => x.division === k) })).filter((d) => d.members.length);
  }
  if (req.params.section === 'kebijakan') {
    data.docs = await db.all(`SELECT * FROM downloads WHERE active AND category IN ('regulasi','sop','landasan_hukum') ORDER BY category, sort_order, id DESC`);
  }
  if (req.params.section === 'laporan') {
    data.docs = await db.all(`SELECT * FROM downloads WHERE active AND category='laporan' ORDER BY year DESC NULLS LAST, sort_order, id DESC`);
    data.achievements = await db.all(`SELECT * FROM achievements WHERE active ORDER BY year DESC NULLS LAST, sort_order, id`);
  }
  res.render('public/about', data);
}));

// ================= MITRA =================
router.get('/mitra', (req, res) => res.redirect(res.locals.u('/mitra/pt-internasional')));
router.get('/mitra/:cat', wrap(async (req, res, next) => {
  const key = L.CATEGORY_BY_SLUG[req.params.cat];
  if (!key) return partnerDetail(req, res, next);
  const cat = L.PARTNER_CATEGORIES[key];
  const where = ['p.active', 'p.category = $1']; const params = [key];
  const f = { continent: req.query.continent, country: req.query.country, island: req.query.island, org_type: req.query.org_type, sector: req.query.sector, province: req.query.province };
  Object.entries(f).forEach(([col, v]) => { if (v) { params.push(String(v)); where.push(`p.${col} = $${params.length}`); } });
  const faculty = intOr(req.query.faculty);
  if (faculty) { params.push(faculty); where.push(`EXISTS (SELECT 1 FROM v_agreements a WHERE a.partner_id=p.id AND ${PUBLIC_AGR.replace(/\b(is_public|eff_status)\b/g, 'a.$1')} AND a.faculty_id=$${params.length})`); }
  if (req.query.status === 'aktif') where.push(`EXISTS (SELECT 1 FROM v_agreements a WHERE a.partner_id=p.id AND a.is_public AND a.eff_status='aktif')`);
  if (req.query.q) { params.push(`%${String(req.query.q).slice(0, 80)}%`); where.push(`(p.name ILIKE $${params.length} OR p.name_en ILIKE $${params.length})`); }
  const w = where.join(' AND ');
  const total = (await db.one(`SELECT count(*)::int AS n FROM partners p WHERE ${w}`, params)).n;
  const pg = paging(req, total, 24);
  const rows = await db.all(
    `SELECT p.*, (SELECT count(*) FROM v_agreements a WHERE a.partner_id=p.id AND a.is_public AND a.eff_status='aktif')::int AS active_docs
     FROM partners p WHERE ${w} ORDER BY p.name LIMIT ${pg.size} OFFSET ${pg.offset}`, params);
  const opts = await db.one(
    `SELECT coalesce(array_agg(DISTINCT continent) FILTER (WHERE continent IS NOT NULL),'{}') AS continents,
            coalesce(array_agg(DISTINCT country),'{}') AS countries,
            coalesce(array_agg(DISTINCT island) FILTER (WHERE island IS NOT NULL),'{}') AS islands,
            coalesce(array_agg(DISTINCT org_type) FILTER (WHERE org_type IS NOT NULL),'{}') AS org_types,
            coalesce(array_agg(DISTINCT sector) FILTER (WHERE sector IS NOT NULL),'{}') AS sectors,
            coalesce(array_agg(DISTINCT province) FILTER (WHERE province IS NOT NULL),'{}') AS provinces
     FROM partners WHERE active AND category=$1`, [key]);
  const faculties = await db.all('SELECT id, code, name, name_en FROM faculties WHERE active ORDER BY sort_order, name');
  const siblings = Object.entries(L.PARTNER_CATEGORIES).map(([k, v]) => ({ key: k, slug: v.slug }));
  res.render('public/partners', { title: res.locals.label('PARTNER_CATEGORIES', key), key, cat, rows, pg, opts, faculties, siblings, f: { ...f, faculty: faculty || '', status: req.query.status || '', q: req.query.q || '' }, qs: (e) => qs(req, e) });
}));

async function partnerDetail(req, res) {
  const p = await db.one('SELECT * FROM partners WHERE slug=$1 AND active', [req.params.cat]);
  if (!p) return notFound(req, res);
  const [agreements, activities, programs] = await Promise.all([
    db.all(`SELECT * FROM v_agreements WHERE partner_id=$1 AND ${PUBLIC_AGR} ORDER BY CASE doc_type WHEN 'MoU' THEN 0 WHEN 'MoA' THEN 1 ELSE 2 END, start_date DESC NULLS LAST`, [p.id]),
    db.all(`SELECT * FROM activities WHERE partner_id=$1 AND is_public ORDER BY COALESCE(start_date, created_at::date) DESC LIMIT 12`, [p.id]),
    db.all(`SELECT * FROM programs WHERE partner_id=$1 AND active ORDER BY id DESC LIMIT 6`, [p.id]),
  ]);
  res.render('public/partner', { title: res.locals.tr(p, 'name'), p, agreements, activities, programs, cat: L.PARTNER_CATEGORIES[p.category] });
}

// ================= DOKUMEN & KERJASAMA =================
router.get('/kerjasama', (req, res) => res.redirect(res.locals.u('/kerjasama/dokumen')));

router.get('/kerjasama/dokumen', wrap(async (req, res) => {
  const where = [PUBLIC_AGR]; const params = [];
  const push = (cond, v) => { params.push(v); where.push(cond.replace(/\?/g, `$${params.length}`)); };
  if (L.DOC_TYPES[req.query.jenis]) push('doc_type = ?', req.query.jenis);
  if (intOr(req.query.tahun)) push('year = ?', intOr(req.query.tahun));
  if (req.query.negara) push('(partner_country = ? OR partner_country_en = ?)', String(req.query.negara));
  if (intOr(req.query.fakultas)) push('faculty_id = ?', intOr(req.query.fakultas));
  if (intOr(req.query.prodi)) push('study_program_id = ?', intOr(req.query.prodi));
  if (['aktif', 'kedaluwarsa'].includes(req.query.status)) push('eff_status = ?', req.query.status);
  if (req.query.q) {
    params.push(`%${String(req.query.q).slice(0, 80)}%`);
    where.push(`(title ILIKE $${params.length} OR title_en ILIKE $${params.length} OR number ILIKE $${params.length} OR partner_name ILIKE $${params.length} OR partner_name_en ILIKE $${params.length})`);
  }
  const w = where.join(' AND ');
  // PostgreSQL tidak mengizinkan satu parameter dipakai di dua tempat bila tipenya ambigu; ganti ? ganda
  const total = (await db.one(`SELECT count(*)::int AS n FROM v_agreements WHERE ${w}`, params)).n;
  const pg = paging(req, total, 15);
  const rows = await db.all(
    `SELECT * FROM v_agreements WHERE ${w} ORDER BY CASE doc_type WHEN 'MoU' THEN 0 WHEN 'MoA' THEN 1 ELSE 2 END, COALESCE(start_date, signed_date) DESC NULLS LAST, id DESC
     LIMIT ${pg.size} OFFSET ${pg.offset}`, params);
  const [years, countries, faculties, prodi, counts] = await Promise.all([
    db.all(`SELECT DISTINCT year FROM v_agreements WHERE ${PUBLIC_AGR} AND year IS NOT NULL ORDER BY year DESC`),
    db.all(`SELECT DISTINCT partner_country AS c, partner_country_en AS e FROM v_agreements WHERE ${PUBLIC_AGR} ORDER BY 1`),
    db.all('SELECT id, code, name, name_en FROM faculties WHERE active ORDER BY sort_order, name'),
    db.all('SELECT id, faculty_id, name, name_en FROM study_programs WHERE active ORDER BY name'),
    db.all(`SELECT doc_type, count(*)::int AS n FROM v_agreements WHERE ${PUBLIC_AGR} GROUP BY doc_type`),
  ]);
  res.render('public/agreements', { title: 'Repositori Dokumen Kerjasama', rows, pg, years, countries, faculties, prodi, counts: Object.fromEntries(counts.map((c) => [c.doc_type, c.n])),
    f: { jenis: req.query.jenis || '', tahun: req.query.tahun || '', negara: req.query.negara || '', fakultas: req.query.fakultas || '', prodi: req.query.prodi || '', status: req.query.status || '', q: req.query.q || '' }, qs: (e) => qs(req, e) });
}));

router.get('/kerjasama/dokumen/:id', wrap(async (req, res) => {
  const a = await db.one(`SELECT * FROM v_agreements WHERE id=$1 AND ${PUBLIC_AGR}`, [req.params.id]);
  if (!a) return notFound(req, res);
  const chain = await chainFor(a.id, { publicOnly: true });
  const news = await db.all(`SELECT id, title, title_en, slug, published_at FROM news WHERE agreement_id=$1 AND status='terbit' ORDER BY published_at DESC LIMIT 3`, [a.id]);
  res.render('public/agreement', { title: `${a.doc_type} ${a.number || ''}`.trim(), a, chain, news });
}));

router.get('/kerjasama/rantai', wrap(async (req, res) => {
  const { roots } = await fullForest({ publicOnly: true, where: `eff_status IN ('aktif','kedaluwarsa')` });
  const byPartner = new Map();
  roots.forEach((n) => { if (!byPartner.has(n.partner_id)) byPartner.set(n.partner_id, { name: n.partner_name, name_en: n.partner_name_en, slug: n.partner_slug, nodes: [] }); byPartner.get(n.partner_id).nodes.push(n); });
  res.render('public/chain', { title: 'Rantai Dokumen & Implementasi', groups: [...byPartner.values()] });
}));

router.get('/kerjasama/realisasi', wrap(async (req, res) => {
  const where = ['a.is_public']; const params = [];
  if (L.ACTIVITY_CATEGORIES[req.query.kategori]) { params.push(req.query.kategori); where.push(`a.category=$${params.length}`); }
  if (req.query.jenis) { params.push(String(req.query.jenis)); where.push(`a.type=$${params.length}`); }
  if (intOr(req.query.tahun)) { params.push(intOr(req.query.tahun)); where.push(`EXTRACT(YEAR FROM COALESCE(a.start_date, a.created_at))=$${params.length}`); }
  if (intOr(req.query.fakultas)) { params.push(intOr(req.query.fakultas)); where.push(`a.faculty_id=$${params.length}`); }
  if (req.query.q) { params.push(`%${String(req.query.q).slice(0, 80)}%`); where.push(`(a.title ILIKE $${params.length} OR a.title_en ILIKE $${params.length})`); }
  const w = where.join(' AND ');
  const total = (await db.one(`SELECT count(*)::int AS n FROM activities a WHERE ${w}`, params)).n;
  const pg = paging(req, total, 12);
  const rows = await db.all(
    `SELECT a.*, p.name AS partner_name, p.name_en AS partner_name_en, f.name AS faculty_name, f.name_en AS faculty_name_en
     FROM activities a LEFT JOIN partners p ON p.id=a.partner_id LEFT JOIN faculties f ON f.id=a.faculty_id
     WHERE ${w} ORDER BY COALESCE(a.start_date, a.created_at::date) DESC, a.id DESC LIMIT ${pg.size} OFFSET ${pg.offset}`, params);
  const [years, faculties, tot] = await Promise.all([
    db.all(`SELECT DISTINCT EXTRACT(YEAR FROM COALESCE(start_date, created_at))::int AS y FROM activities WHERE is_public ORDER BY 1 DESC`),
    db.all('SELECT id, code, name, name_en FROM faculties WHERE active ORDER BY sort_order, name'),
    db.all(`SELECT category, count(*)::int AS n FROM activities WHERE is_public GROUP BY category`),
  ]);
  res.render('public/activities', { title: 'Realisasi & Kegiatan Kerjasama', rows, pg, years, faculties, tot: Object.fromEntries(tot.map((t) => [t.category, t.n])),
    f: { kategori: req.query.kategori || '', jenis: req.query.jenis || '', tahun: req.query.tahun || '', fakultas: req.query.fakultas || '', q: req.query.q || '' }, qs: (e) => qs(req, e) });
}));

router.get('/kerjasama/realisasi/:slug', wrap(async (req, res) => {
  const a = await db.one(
    `SELECT a.*, p.name AS partner_name, p.name_en AS partner_name_en, p.slug AS partner_slug, f.name AS faculty_name, f.name_en AS faculty_name_en
     FROM activities a LEFT JOIN partners p ON p.id=a.partner_id LEFT JOIN faculties f ON f.id=a.faculty_id WHERE a.slug=$1 AND a.is_public`, [req.params.slug]);
  if (!a) return notFound(req, res);
  const basis = a.agreement_id ? await chainFor(a.agreement_id, { publicOnly: true }) : null;
  const gallery = await db.all(`SELECT * FROM gallery WHERE active AND activity_id=$1 ORDER BY sort_order, id`, [a.id]);
  res.render('public/activity', { title: res.locals.tr(a, 'title'), a, basis, gallery });
}));

// ---- Pengajuan kerjasama baru ----
const submitLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).render('error', { code: 429, message: res.locals.t('Terlalu banyak permintaan. Silakan coba lagi nanti.') }) });

async function submissionFormData() {
  const [faculties, parents] = await Promise.all([
    db.all('SELECT id, code, name, name_en FROM faculties WHERE active ORDER BY sort_order, name'),
    db.all(`SELECT id, doc_type, number, title, title_en, partner_name FROM v_agreements WHERE ${PUBLIC_AGR} AND eff_status='aktif' AND doc_type IN ('MoU','MoA') ORDER BY partner_name LIMIT 500`),
  ]);
  return { faculties, parents };
}
router.get('/kerjasama/ajukan', wrap(async (req, res) => {
  const d = await submissionFormData();
  const sop = await db.all(`SELECT * FROM downloads WHERE active AND category IN ('sop','template') ORDER BY sort_order, id DESC LIMIT 6`);
  res.render('public/submit', { title: 'Formulir Pengajuan Kerjasama', ...d, sop, v: { applicant_type: 'eksternal', proposed_type: 'MoU' }, errors: [] });
}));

router.post('/kerjasama/ajukan', submitLimiter, sec.csrfCheck, sec.runUpload(sec.submissionUpload.single('file')), wrap(async (req, res) => {
  const b = req.body || {}; const t = res.locals.t; const errors = [];
  const v = {
    applicant_type: ['eksternal', 'internal'].includes(b.applicant_type) ? b.applicant_type : 'eksternal',
    org_name: String(b.org_name || '').trim().slice(0, 200), org_country: String(b.org_country || '').trim().slice(0, 100),
    contact_name: String(b.contact_name || '').trim().slice(0, 150), contact_email: String(b.contact_email || '').trim().slice(0, 200),
    contact_phone: String(b.contact_phone || '').trim().slice(0, 50), proposed_type: L.DOC_TYPES[b.proposed_type] ? b.proposed_type : 'MoU',
    faculty_id: intOr(b.faculty_id), parent_agreement_id: intOr(b.parent_agreement_id),
    title: String(b.title || '').trim().slice(0, 300), description: String(b.description || '').trim().slice(0, 6000),
  };
  if (b.website) { sec.discardUploads(req); return res.redirect(res.locals.u('/kerjasama/ajukan')); } // honeypot
  if (req.uploadError) errors.push(req.uploadError);
  if (!v.org_name) errors.push(t('Nama institusi/unit wajib diisi.'));
  if (!v.contact_name) errors.push(t('Nama kontak wajib diisi.'));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.contact_email)) errors.push(t('Email tidak valid.'));
  if (!v.title) errors.push(t('Judul/rencana kerjasama wajib diisi.'));
  if (v.description.length < 20) errors.push(t('Uraian rencana kerjasama minimal 20 karakter.'));
  let filePath = null;
  if (req.file) {
    if (!sec.magicOk(req.file)) errors.push(t('Isi berkas tidak sesuai dengan ekstensinya.')); else filePath = sec.toPublicPath(req.file);
  }
  if (errors.length) {
    sec.discardUploads(req);
    const d = await submissionFormData();
    const sop = await db.all(`SELECT * FROM downloads WHERE active AND category IN ('sop','template') ORDER BY sort_order, id DESC LIMIT 6`);
    return res.status(422).render('public/submit', { title: 'Formulir Pengajuan Kerjasama', ...d, sop, v, errors });
  }
  let code; let s;
  for (let i = 0; i < 5 && !s; i++) {
    code = H.genCode();
    try {
      s = await db.one(
        `INSERT INTO submissions(code,applicant_type,org_name,org_country,contact_name,contact_email,contact_phone,proposed_type,parent_agreement_id,faculty_id,title,description,file)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [code, v.applicant_type, v.org_name, v.org_country || null, v.contact_name, v.contact_email, v.contact_phone || null, v.proposed_type, v.parent_agreement_id, v.faculty_id, v.title, v.description, filePath]);
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  await db.query(`INSERT INTO submission_logs(submission_id,status,note,is_public) VALUES ($1,'diterima',$2,true)`, [s.id, 'Pengajuan diterima oleh INCO.']);
  res.render('public/submit-done', { title: 'Pengajuan Diterima', code, email: v.contact_email });
}));

// ---- Permintaan kerjasama dengan instansi luar (usulan dari sivitas / publik) ----
async function requestFormData() {
  const faculties = await db.all('SELECT id, code, name, name_en FROM faculties WHERE active ORDER BY sort_order, name');
  return { faculties };
}
router.get('/kerjasama/permintaan', wrap(async (req, res) => {
  res.render('public/request', { title: 'Usulkan Kerjasama dengan Instansi Luar', ...(await requestFormData()), v: { scopes: [], requester_role: 'dosen', proposed_duration: 'Belum ditentukan' }, errors: [] });
}));

router.post('/kerjasama/permintaan', submitLimiter, sec.csrfCheck, sec.runUpload(sec.submissionUpload.single('file')), wrap(async (req, res) => {
  const b = req.body || {}; const t = res.locals.t; const errors = [];
  const str = (k, n) => String(b[k] || '').trim().slice(0, n);
  const email = (s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
  const scopes = [].concat(b.scopes || []).filter((s) => L.COLLAB_SCOPES[s]);
  const v = {
    requester_role: L.REQUESTER_ROLES[b.requester_role] ? b.requester_role : 'dosen',
    contact_name: str('contact_name', 150), contact_email: str('contact_email', 200), contact_phone: str('contact_phone', 50),
    faculty_id: intOr(b.faculty_id), requester_unit: str('requester_unit', 200),
    org_name: str('org_name', 200), org_country: str('org_country', 100), target_org_website: str('target_org_website', 300),
    target_contact_name: str('target_contact_name', 150), target_contact_email: str('target_contact_email', 200), target_contact_phone: str('target_contact_phone', 50),
    proposed_type: L.DOC_TYPES[b.proposed_type] ? b.proposed_type : 'MoU', scopes,
    title: str('title', 300), description: str('description', 6000), expected_benefits: str('expected_benefits', 4000),
    proposed_duration: L.COLLAB_DURATIONS.includes(b.proposed_duration) ? b.proposed_duration : 'Belum ditentukan',
    has_prior_contact: b.has_prior_contact === 'on', prior_contact_note: str('prior_contact_note', 1500), consent: b.consent === 'on',
  };
  if (b.website) { sec.discardUploads(req); return res.redirect(res.locals.u('/kerjasama/permintaan')); } // honeypot
  if (req.uploadError) errors.push(req.uploadError);
  if (!v.contact_name) errors.push(t('Nama pengusul wajib diisi.'));
  if (!email(v.contact_email)) errors.push(t('Email pengusul tidak valid.'));
  if (!v.org_name) errors.push(t('Nama instansi yang dituju wajib diisi.'));
  if (!v.title) errors.push(t('Judul/tujuan kerjasama wajib diisi.'));
  if (!scopes.length) errors.push(t('Pilih minimal satu bidang kerjasama.'));
  if (v.description.length < 30) errors.push(t('Uraian rencana kerjasama minimal 30 karakter.'));
  if (v.target_org_website && !H.safeUrl(v.target_org_website)) errors.push(t('Website instansi harus diawali http:// atau https://'));
  if (v.target_contact_email && !email(v.target_contact_email)) errors.push(t('Email kontak instansi tidak valid.'));
  if (!v.consent) errors.push(t('Anda harus menyetujui pernyataan penggunaan data.'));
  let filePath = null;
  if (req.file) { if (!sec.magicOk(req.file)) errors.push(t('Isi berkas tidak sesuai dengan ekstensinya.')); else filePath = sec.toPublicPath(req.file); }
  if (errors.length) {
    sec.discardUploads(req);
    return res.status(422).render('public/request', { title: 'Usulkan Kerjasama dengan Instansi Luar', ...(await requestFormData()), v, errors });
  }
  const existing = await db.one('SELECT id FROM partners WHERE lower(name)=lower($1) OR lower(name_en)=lower($1) LIMIT 1', [v.org_name]);
  let code; let s;
  for (let i = 0; i < 5 && !s; i++) {
    code = H.genCode();
    try {
      s = await db.one(
        `INSERT INTO submissions(code, request_kind, applicant_type, org_name, org_country, contact_name, contact_email, contact_phone, proposed_type, faculty_id,
           title, description, file, requester_role, requester_unit, target_org_website, target_contact_name, target_contact_email, target_contact_phone,
           scopes, expected_benefits, proposed_duration, has_prior_contact, prior_contact_note, existing_partner_id, consent)
         VALUES ($1,'initiative','internal',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,true) RETURNING id`,
        [code, v.org_name, v.org_country || null, v.contact_name, v.contact_email, v.contact_phone || null, v.proposed_type, v.faculty_id,
          v.title, v.description, filePath, v.requester_role, v.requester_unit || null, v.target_org_website || null, v.target_contact_name || null,
          v.target_contact_email || null, v.target_contact_phone || null, v.scopes, v.expected_benefits || null, v.proposed_duration,
          v.has_prior_contact, v.prior_contact_note || null, existing ? existing.id : null]);
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  await db.query(`INSERT INTO submission_logs(submission_id,status,note,is_public) VALUES ($1,'diterima',$2,true)`,
    [s.id, 'Usulan diterima. INCO akan melakukan kajian kelayakan sebelum menghubungi instansi yang dituju.']);
  res.render('public/submit-done', { title: 'Usulan Diterima', code, email: v.contact_email, kind: 'initiative' });
}));

router.get('/kerjasama/tracking', (req, res) => res.render('public/tracking', { title: 'Tracking Status Pengajuan', result: null, error: null, code: '', email: '' }));
router.post('/kerjasama/tracking', submitLimiter, sec.csrfCheck, wrap(async (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase().slice(0, 40);
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 200);
  const s = code && email ? await db.one('SELECT * FROM submissions WHERE code=$1 AND lower(contact_email)=$2', [code, email]) : null;
  if (!s) return res.status(404).render('public/tracking', { title: 'Tracking Status Pengajuan', result: null, error: res.locals.t('Kode pengajuan dan email tidak cocok.'), code, email });
  const logs = await db.all('SELECT status, note, created_at FROM submission_logs WHERE submission_id=$1 AND is_public ORDER BY created_at, id', [s.id]);
  res.render('public/tracking', { title: 'Tracking Status Pengajuan', result: { s, logs }, error: null, code, email });
}));

router.get('/kerjasama/template', wrap(async (req, res) => {
  const tpl = await db.all(`SELECT * FROM downloads WHERE active AND category='template' ORDER BY template_type, sort_order, id DESC`);
  const sop = await db.all(`SELECT * FROM downloads WHERE active AND category='sop' ORDER BY sort_order, id DESC`);
  res.render('public/templates', { title: 'Template Draf Dokumen', tpl, sop });
}));

// ================= PROGRAM =================
async function programList(req, res, direction) {
  const rows = await db.all(
    `SELECT pr.*, p.name AS partner_name, p.name_en AS partner_name_en FROM programs pr LEFT JOIN partners p ON p.id=pr.partner_id
     WHERE pr.active AND pr.direction=$1 ORDER BY (pr.status='tutup'), pr.sort_order, pr.deadline NULLS LAST, pr.id DESC`, [direction]);
  const types = Object.entries(L.PROGRAM_TYPES).filter(([, v]) => v.direction === direction).map(([k]) => k);
  const active = types.includes(req.query.jenis) ? req.query.jenis : '';
  res.render('public/programs', { title: direction === 'outbound' ? 'Program Outbound' : 'Program Inbound', direction, types, active, rows: active ? rows.filter((r) => r.type === active) : rows, allRows: rows });
}
router.get('/program', (req, res) => res.redirect(res.locals.u('/program/outbound')));
router.get('/program/outbound', wrap((req, res) => programList(req, res, 'outbound')));
router.get('/program/inbound', wrap((req, res) => programList(req, res, 'inbound')));
router.get('/program/:slug', wrap(async (req, res) => {
  const p = await db.one(`SELECT pr.*, pa.name AS partner_name, pa.name_en AS partner_name_en, pa.slug AS partner_slug FROM programs pr LEFT JOIN partners pa ON pa.id=pr.partner_id WHERE pr.slug=$1 AND pr.active`, [req.params.slug]);
  if (!p) return notFound(req, res);
  const basis = p.agreement_id ? await db.one(`SELECT id, doc_type, number, title, title_en FROM v_agreements WHERE id=$1 AND ${PUBLIC_AGR}`, [p.agreement_id]) : null;
  res.render('public/program', { title: res.locals.tr(p, 'title'), p, basis });
}));

// ================= LAYANAN =================
router.get('/layanan', (req, res) => res.redirect(res.locals.u('/layanan/visa')));
router.get('/layanan/:section', wrap(async (req, res) => {
  const key = L.SERVICE_BY_SLUG[req.params.section];
  if (!key) return notFound(req, res);
  const rows = await db.all(`SELECT * FROM service_items WHERE active AND section=$1 ORDER BY sort_order, deadline NULLS LAST, id`, [key]);
  res.render('public/services', { title: res.locals.label('SERVICE_SECTIONS', key), key, slug: req.params.section, rows });
}));
router.get('/layanan/:section/:slug', wrap(async (req, res) => {
  const key = L.SERVICE_BY_SLUG[req.params.section];
  const s = key && await db.one('SELECT * FROM service_items WHERE active AND section=$1 AND slug=$2', [key, req.params.slug]);
  if (!s) return notFound(req, res);
  res.render('public/service', { title: res.locals.tr(s, 'title'), key, slug: req.params.section, s });
}));

// ================= BERITA, AGENDA, MEDIA =================
router.get('/berita', wrap(async (req, res) => {
  const where = [`status='terbit'`, 'published_at <= now()']; const params = [];
  if (L.NEWS_KINDS[req.query.jenis]) { params.push(req.query.jenis); where.push(`kind=$${params.length}`); }
  if (req.query.q) { params.push(`%${String(req.query.q).slice(0, 80)}%`); where.push(`(title ILIKE $${params.length} OR title_en ILIKE $${params.length})`); }
  const total = (await db.one(`SELECT count(*)::int AS n FROM news WHERE ${where.join(' AND ')}`, params)).n;
  const pg = paging(req, total, 9);
  const rows = await db.all(`SELECT * FROM news WHERE ${where.join(' AND ')} ORDER BY published_at DESC LIMIT ${pg.size} OFFSET ${pg.offset}`, params);
  res.render('public/news', { title: 'Berita & Siaran Pers', rows, pg, f: { jenis: req.query.jenis || '', q: req.query.q || '' }, qs: (e) => qs(req, e) });
}));
router.get('/berita/:slug', wrap(async (req, res) => {
  const n = await db.one(`SELECT * FROM news WHERE slug=$1 AND status='terbit' AND published_at <= now()`, [req.params.slug]);
  if (!n) return notFound(req, res);
  const agr = n.agreement_id ? await db.one(`SELECT id, doc_type, number, title, title_en FROM v_agreements WHERE id=$1 AND ${PUBLIC_AGR}`, [n.agreement_id]) : null;
  const more = await db.all(`SELECT * FROM news WHERE status='terbit' AND id<>$1 AND published_at <= now() ORDER BY published_at DESC LIMIT 3`, [n.id]);
  res.render('public/news-item', { title: res.locals.tr(n, 'title'), n, agr, more });
}));
router.get('/agenda', wrap(async (req, res) => {
  const upcoming = await db.all(`SELECT * FROM events WHERE active AND COALESCE(end_at, start_at) >= now() ORDER BY start_at`);
  const past = await db.all(`SELECT * FROM events WHERE active AND COALESCE(end_at, start_at) < now() ORDER BY start_at DESC LIMIT 12`);
  res.render('public/events', { title: 'Kalender Agenda', upcoming, past });
}));
router.get('/galeri', wrap(async (req, res) => {
  const items = await db.all(`SELECT * FROM gallery WHERE active ORDER BY sort_order, id DESC`);
  res.render('public/gallery', { title: 'Galeri Multimedia', photos: items.filter((i) => i.kind === 'foto'), videos: items.filter((i) => i.kind === 'video' && H.youtubeId(i.video_url)) });
}));
router.get('/unduhan', wrap(async (req, res) => {
  const rows = await db.all(`SELECT * FROM downloads WHERE active AND category IN ('brosur','factsheet','logo','panduan') ORDER BY category, sort_order, id DESC`);
  res.render('public/downloads', { title: 'Pusat Unduhan', rows });
}));
router.get('/unduh/:id', wrap(async (req, res) => {
  const d = await db.one('UPDATE downloads SET download_count = download_count + 1 WHERE id=$1 AND active AND file IS NOT NULL RETURNING file', [req.params.id]);
  if (!d) return notFound(req, res);
  res.redirect(d.file);
}));

// ================= KONTAK =================
router.get('/kontak', (req, res) => res.render('public/contact', { title: 'Kontak', errors: [], v: {}, sent: req.query.terkirim === '1' }));
router.post('/kontak', submitLimiter, sec.csrfCheck, wrap(async (req, res) => {
  const b = req.body || {}; const t = res.locals.t; const errors = [];
  const v = { name: String(b.name || '').trim().slice(0, 150), email: String(b.email || '').trim().slice(0, 200), subject: String(b.subject || '').trim().slice(0, 200), message: String(b.message || '').trim().slice(0, 5000) };
  if (b.website) return res.redirect(res.locals.u('/kontak?terkirim=1')); // honeypot
  if (!v.name) errors.push(t('Nama wajib diisi.'));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) errors.push(t('Email tidak valid.'));
  if (v.message.length < 10) errors.push(t('Pesan minimal 10 karakter.'));
  if (errors.length) return res.status(422).render('public/contact', { title: 'Kontak', errors, v, sent: false });
  await db.query('INSERT INTO contact_messages(name,email,subject,message) VALUES ($1,$2,$3,$4)', [v.name, v.email, v.subject || null, v.message]);
  res.redirect(res.locals.u('/kontak?terkirim=1'));
}));

// ================= SEO =================
router.get('/favicon.ico', (req, res) => res.redirect(301, (res.locals.settings && res.locals.settings.logo) || '/img/uika-logo.png'));
router.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nSitemap: ${res.locals.siteUrl}/sitemap.xml\n`);
});
router.get('/sitemap.xml', wrap(async (req, res) => {
  const base = res.locals.siteUrl;
  const urls = ['/', '/tentang/profil', '/tentang/visi-misi', '/tentang/struktur', '/tentang/kebijakan', '/tentang/laporan',
    '/mitra/pt-internasional', '/mitra/pt-nasional', '/mitra/industri-luar-negeri', '/mitra/industri-nasional', '/mitra/pemerintah-lembaga', '/mitra/konsorsium',
    '/kerjasama/dokumen', '/kerjasama/realisasi', '/kerjasama/ajukan', '/kerjasama/template', '/program/outbound', '/program/inbound',
    '/layanan/visa', '/layanan/hidup', '/layanan/buddy', '/layanan/beasiswa', '/layanan/hibah', '/layanan/bahasa', '/berita', '/agenda', '/galeri', '/unduhan', '/kontak'];
  const dyn = [
    ...(await db.all(`SELECT slug FROM news WHERE status='terbit'`)).map((r) => `/berita/${r.slug}`),
    ...(await db.all(`SELECT slug FROM partners WHERE active`)).map((r) => `/mitra/${r.slug}`),
    ...(await db.all(`SELECT slug FROM programs WHERE active`)).map((r) => `/program/${r.slug}`),
    ...(await db.all(`SELECT slug FROM activities WHERE is_public`)).map((r) => `/kerjasama/realisasi/${r.slug}`),
  ];
  const esc = (s) => s.replace(/&/g, '&amp;');
  const xml = [...urls, ...dyn].map((u) => `<url><loc>${esc(base + u)}</loc><xhtml:link rel="alternate" hreflang="id" href="${esc(base + u)}"/><xhtml:link rel="alternate" hreflang="en" href="${esc(base + '/en' + (u === '/' ? '/' : u))}"/></url>`
    + `<url><loc>${esc(base + '/en' + (u === '/' ? '/' : u))}</loc></url>`).join('');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${xml}</urlset>`);
}));

module.exports = router;
