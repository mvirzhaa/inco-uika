// API publik (hanya-baca) untuk website fakultas, program studi, dan universitas.
// Hanya data yang berstatus publik dan aktif/kedaluwarsa yang keluar dari sini.
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const db = require('../db');
const L = require('../lib/labels');
const { chainFor } = require('../lib/chain');

const router = express.Router();
router.param('id', (req, res, next, v) => (/^\d+$/.test(v) ? next() : next('route'))); // Express 5: tanpa regex di path
router.use(rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }));
router.use((req, res, next) => { res.set('Cache-Control', 'public, max-age=60'); next(); });

const PUBLIC_AGR = `is_public AND eff_status IN ('aktif','kedaluwarsa')`;
const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => { console.error(e); res.status(500).json({ error: 'server_error' }); });
const lang = (req) => (req.query.lang === 'en' ? 'en' : 'id');
const pick = (row, f, lg) => (lg === 'en' && row[`${f}_en`] ? row[`${f}_en`] : row[f]);
const lim = (req, d = 20, max = 100) => Math.min(Math.max(parseInt(req.query.limit, 10) || d, 1), max);
const pageOf = (req) => Math.max(parseInt(req.query.page, 10) || 1, 1);
const baseOf = (req) => `${req.protocol}://${req.get('host')}${req.app.locals.basePath || ''}`;
const absFile = (req, f) => (f ? `${baseOf(req)}${f}` : null);

// Filter fakultas boleh berupa kode (mis. FAI) atau id
async function facultyId(v) {
  if (!v) return null;
  if (/^\d+$/.test(v)) return parseInt(v, 10);
  const f = await db.one('SELECT id FROM faculties WHERE upper(code)=upper($1)', [String(v).slice(0, 20)]);
  return f ? f.id : 0;
}

router.get('/v1/stats', wrap(async (req, res) => {
  const fid = await facultyId(req.query.faculty);
  const prodi = parseInt(req.query.prodi, 10) || null;
  const params = []; const conds = [PUBLIC_AGR];
  if (fid !== null) { params.push(fid); conds.push(`faculty_id=$${params.length}`); }
  if (prodi) { params.push(prodi); conds.push(`study_program_id=$${params.length}`); }
  const w = conds.join(' AND ');
  const r = await db.one(
    `SELECT count(*) FILTER (WHERE eff_status='aktif')::int AS active_agreements,
            count(*) FILTER (WHERE doc_type='MoU')::int AS mou, count(*) FILTER (WHERE doc_type='MoA')::int AS moa,
            count(*) FILTER (WHERE doc_type IN ('PKS','IA'))::int AS implementation,
            count(DISTINCT partner_id)::int AS partners, count(DISTINCT partner_country)::int AS countries
     FROM v_agreements WHERE ${w}`, params);
  const ap = []; const ac = ['is_public'];
  if (fid !== null) { ap.push(fid); ac.push(`faculty_id=$${ap.length}`); }
  if (prodi) { ap.push(prodi); ac.push(`study_program_id=$${ap.length}`); }
  const a = await db.one(`SELECT count(*)::int AS activities, coalesce(sum(participants),0)::int AS participants FROM activities WHERE ${ac.join(' AND ')}`, ap);
  res.json({ data: { ...r, ...a } });
}));

router.get('/v1/faculties', wrap(async (req, res) => {
  const lg = lang(req);
  const f = await db.all('SELECT id, code, name, name_en, website FROM faculties WHERE active ORDER BY sort_order, name');
  const p = await db.all('SELECT id, faculty_id, name, name_en, degree_level, website FROM study_programs WHERE active ORDER BY name');
  res.json({ data: f.map((x) => ({ id: x.id, code: x.code, name: pick(x, 'name', lg), website: x.website,
    programs: p.filter((y) => y.faculty_id === x.id).map((y) => ({ id: y.id, name: pick(y, 'name', lg), level: y.degree_level, website: y.website })) })) });
}));

router.get('/v1/partners', wrap(async (req, res) => {
  const lg = lang(req);
  const params = []; const where = ['p.active'];
  if (req.query.category && L.PARTNER_CATEGORIES[req.query.category]) { params.push(req.query.category); where.push(`p.category=$${params.length}`); }
  if (req.query.country) { params.push(String(req.query.country).slice(0, 80)); where.push(`(p.country=$${params.length} OR p.country_en=$${params.length})`); }
  const fid = await facultyId(req.query.faculty);
  if (fid !== null) { params.push(fid); where.push(`EXISTS (SELECT 1 FROM v_agreements a WHERE a.partner_id=p.id AND a.is_public AND a.eff_status IN ('aktif','kedaluwarsa') AND a.faculty_id=$${params.length})`); }
  const prodi = parseInt(req.query.prodi, 10);
  if (prodi) { params.push(prodi); where.push(`EXISTS (SELECT 1 FROM v_agreements a WHERE a.partner_id=p.id AND a.is_public AND a.eff_status IN ('aktif','kedaluwarsa') AND a.study_program_id=$${params.length})`); }
  if (req.query.q) { params.push(`%${String(req.query.q).slice(0, 80)}%`); where.push(`(p.name ILIKE $${params.length} OR p.name_en ILIKE $${params.length})`); }
  const size = lim(req, 50, 200); const page = pageOf(req);
  const rows = await db.all(
    `SELECT p.* FROM partners p WHERE ${where.join(' AND ')} ORDER BY p.name LIMIT ${size} OFFSET ${(page - 1) * size}`, params);
  res.json({ data: rows.map((p) => ({
    id: p.id, name: pick(p, 'name', lg), slug: p.slug, category: p.category, category_label: require('../lib/i18n').labelOf(lg, 'PARTNER_CATEGORIES', p.category),
    country: pick(p, 'country', lg), city: p.city, lat: p.lat === null ? null : Number(p.lat), lng: p.lng === null ? null : Number(p.lng),
    website: p.website, logo: absFile(req, p.logo),
  })), page, limit: size });
}));

router.get('/v1/agreements', wrap(async (req, res) => {
  const lg = lang(req);
  const params = []; const where = [PUBLIC_AGR];
  const push = (cond, v) => { params.push(v); where.push(cond.replace(/\?/g, `$${params.length}`)); };
  if (L.DOC_TYPES[req.query.type]) push('doc_type = ?', req.query.type);
  if (['aktif', 'kedaluwarsa'].includes(req.query.status)) push('eff_status = ?', req.query.status);
  const fid = await facultyId(req.query.faculty);
  if (fid !== null) push('faculty_id = ?', fid);
  if (parseInt(req.query.prodi, 10)) push('study_program_id = ?', parseInt(req.query.prodi, 10));
  if (parseInt(req.query.partner, 10)) push('partner_id = ?', parseInt(req.query.partner, 10));
  if (parseInt(req.query.year, 10)) push('year = ?', parseInt(req.query.year, 10));
  if (parseInt(req.query.parent, 10)) push('parent_id = ?', parseInt(req.query.parent, 10));
  if (req.query.q) { params.push(`%${String(req.query.q).slice(0, 80)}%`); where.push(`(title ILIKE $${params.length} OR title_en ILIKE $${params.length} OR number ILIKE $${params.length} OR partner_name ILIKE $${params.length} OR partner_name_en ILIKE $${params.length})`); }
  if (req.query.updated_since && !Number.isNaN(Date.parse(req.query.updated_since))) push('updated_at >= ?', new Date(req.query.updated_since).toISOString());
  const size = lim(req, 20); const page = pageOf(req);
  const total = (await db.one(`SELECT count(*)::int AS n FROM v_agreements WHERE ${where.join(' AND ')}`, params)).n;
  const rows = await db.all(
    `SELECT * FROM v_agreements WHERE ${where.join(' AND ')} ORDER BY COALESCE(start_date, signed_date) DESC NULLS LAST, id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, params);
  res.json({ data: rows.map((a) => shapeAgreement(req, a, lg)), page, limit: size, total });
}));

function shapeAgreement(req, a, lg) {
  const { labelOf } = require('../lib/i18n');
  return {
    id: a.id, type: a.doc_type, number: a.number, title: pick(a, 'title', lg), parent_id: a.parent_id,
    partner: { id: a.partner_id, name: pick({ name: a.partner_name, name_en: a.partner_name_en }, 'name', lg), country: pick({ c: a.partner_country, c_en: a.partner_country_en }, 'c', lg) },
    level: a.level, faculty: a.faculty_name ? { code: a.faculty_code, name: pick({ n: a.faculty_name, n_en: a.faculty_name_en }, 'n', lg) } : null,
    program: a.prodi_name ? pick({ n: a.prodi_name, n_en: a.prodi_name_en }, 'n', lg) : null,
    start_date: a.start_date, end_date: a.end_date, status: a.eff_status, status_label: labelOf(lg, 'AGREEMENT_STATUS', a.eff_status),
    scope: pick(a, 'scope', lg), file: absFile(req, a.file), url: `${baseOf(req)}${lg === 'en' ? '/en' : ''}/kerjasama/dokumen/${a.id}`,
  };
}

router.get('/v1/agreements/:id', wrap(async (req, res) => {
  const lg = lang(req);
  const a = await db.one(`SELECT * FROM v_agreements WHERE id=$1 AND ${PUBLIC_AGR}`, [req.params.id]);
  if (!a) return res.status(404).json({ error: 'not_found' });
  const chain = await chainFor(a.id, { publicOnly: true });
  const node = (n) => ({ ...shapeAgreement(req, n, lg), children: n.children.map(node),
    activities: n.activities.map((x) => ({ title: pick(x, 'title', lg), type: x.type, start_date: x.start_date, status: x.status, participants: x.participants,
      url: `${baseOf(req)}${lg === 'en' ? '/en' : ''}/kerjasama/realisasi/${x.slug}` })) });
  res.json({ data: { ...shapeAgreement(req, a, lg), ancestors: chain.ancestors.map((x) => shapeAgreement(req, x, lg)), tree: node(chain.tree), summary: chain.summary } });
}));

router.get('/v1/activities', wrap(async (req, res) => {
  const lg = lang(req);
  const params = []; const where = ['a.is_public'];
  const fid = await facultyId(req.query.faculty);
  if (fid !== null) { params.push(fid); where.push(`a.faculty_id=$${params.length}`); }
  if (parseInt(req.query.prodi, 10)) { params.push(parseInt(req.query.prodi, 10)); where.push(`a.study_program_id=$${params.length}`); }
  if (L.ACTIVITY_CATEGORIES[req.query.category]) { params.push(req.query.category); where.push(`a.category=$${params.length}`); }
  const size = lim(req, 20); const page = pageOf(req);
  const rows = await db.all(
    `SELECT a.*, p.name AS partner_name, p.name_en AS partner_name_en FROM activities a LEFT JOIN partners p ON p.id=a.partner_id
     WHERE ${where.join(' AND ')} ORDER BY COALESCE(a.start_date, a.created_at::date) DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, params);
  res.json({ data: rows.map((a) => ({ id: a.id, category: a.category, type: a.type, title: pick(a, 'title', lg), start_date: a.start_date, end_date: a.end_date,
    status: a.status, participants: a.participants, partner: a.partner_name ? pick({ n: a.partner_name, n_en: a.partner_name_en }, 'n', lg) : null,
    agreement_id: a.agreement_id, image: absFile(req, a.image), url: `${baseOf(req)}${lg === 'en' ? '/en' : ''}/kerjasama/realisasi/${a.slug}` })), page, limit: size });
}));

// Untuk peta sebaran mitra di beranda
router.get('/map', wrap(async (req, res) => {
  const lg = lang(req);
  const rows = await db.all(
    `SELECT p.id, p.name, p.name_en, p.slug, p.category, p.country, p.country_en, p.city, p.lat, p.lng, p.logo,
       (SELECT count(*) FROM v_agreements a WHERE a.partner_id=p.id AND a.is_public AND a.eff_status='aktif')::int AS active_docs
     FROM partners p WHERE p.active AND p.lat IS NOT NULL AND p.lng IS NOT NULL`);
  res.json({ data: rows.map((p) => ({ id: p.id, name: pick(p, 'name', lg), slug: p.slug, category: p.category,
    category_label: require('../lib/i18n').labelOf(lg, 'PARTNER_CATEGORIES', p.category), country: pick(p, 'country', lg), city: p.city,
    lat: Number(p.lat), lng: Number(p.lng), docs: p.active_docs })) });
}));

// ---- Dokumentasi & spesifikasi (OpenAPI 3) ----
const COMMON = [
  { name: 'lang', in: 'query', schema: { type: 'string', enum: ['id', 'en'] }, description: 'Bahasa konten (bawaan id; jatuh ke id bila terjemahan kosong).' },
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 }, description: 'Maksimum 100 (mitra: 200).' },
];
const FACPR = [
  { name: 'faculty', in: 'query', schema: { type: 'string' }, description: 'Kode fakultas (mis. FAI) atau id. Daftar: /api/v1/faculties.' },
  { name: 'prodi', in: 'query', schema: { type: 'integer' }, description: 'Id program studi.' },
];
function spec(req) {
  const server = baseOf(req);
  const ok = (d) => ({ 200: { description: d } });
  return {
    openapi: '3.0.3',
    info: { title: 'INCO UIKA — API Kerjasama (publik, hanya-baca)', version: '1.0.0',
      description: 'Hanya memuat dokumen yang ditandai publik dan berstatus aktif/kedaluwarsa. Tanpa autentikasi, CORS terbuka, batas 120 permintaan/menit/IP.' },
    servers: [{ url: server }],
    paths: {
      '/api/v1/agreements': { get: { summary: 'Daftar MoU / MoA / PKS / IA', parameters: [
        { name: 'type', in: 'query', schema: { type: 'string', enum: ['MoU', 'MoA', 'PKS', 'IA'] } },
        { name: 'status', in: 'query', schema: { type: 'string', enum: ['aktif', 'kedaluwarsa'] } },
        ...FACPR,
        { name: 'partner', in: 'query', schema: { type: 'integer' }, description: 'Id mitra.' },
        { name: 'year', in: 'query', schema: { type: 'integer' } },
        { name: 'parent', in: 'query', schema: { type: 'integer' }, description: 'Id dokumen induk (mis. daftar MoA/PKS di bawah satu MoU).' },
        { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Cari nomor, judul, atau nama mitra.' },
        { name: 'updated_since', in: 'query', schema: { type: 'string', format: 'date-time' }, description: 'Hanya yang diubah sejak waktu ini (sinkronisasi berkala).' },
        ...COMMON], responses: ok('{ data: [...], page, limit, total }') } },
      '/api/v1/agreements/{id}': { get: { summary: 'Detail satu dokumen beserta induk, turunan, dan kegiatan realisasinya',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }, COMMON[0]], responses: { ...ok('{ data: { ..., ancestors: [...], tree: { children, activities }, summary } }'), 404: { description: 'Tidak ditemukan / tidak publik' } } } },
      '/api/v1/activities': { get: { summary: 'Kegiatan realisasi kerjasama', parameters: [...FACPR, { name: 'category', in: 'query', schema: { type: 'string', enum: ['pendidikan', 'penelitian', 'pkm'] } }, ...COMMON], responses: ok('{ data: [...], page, limit }') } },
      '/api/v1/partners': { get: { summary: 'Mitra kerjasama', parameters: [{ name: 'category', in: 'query', schema: { type: 'string' } }, { name: 'country', in: 'query', schema: { type: 'string' } }, { name: 'q', in: 'query', schema: { type: 'string' } }, ...FACPR, ...COMMON], responses: ok('{ data: [...], page, limit }') } },
      '/api/v1/faculties': { get: { summary: 'Fakultas dan program studi (untuk mengisi filter)', parameters: [COMMON[0]], responses: ok('{ data: [{ code, name, programs: [...] }] }') } },
      '/api/v1/stats': { get: { summary: 'Ringkasan angka (dokumen aktif, MoU, MoA, PKS/IA, mitra, negara, kegiatan)', parameters: FACPR, responses: ok('{ data: {...} }') } },
    },
  };
}
router.get('/v1/openapi.json', (req, res) => res.json(spec(req)));
router.get('/docs', (req, res) => {
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sp = spec(req); const base = sp.servers[0].url;
  const rows = Object.entries(sp.paths).map(([pth, o]) => {
    const g = o.get;
    return `<section><h2><code>GET ${esc(pth)}</code></h2><p>${esc(g.summary)}</p><table><tr><th>Parameter</th><th>Tipe</th><th>Keterangan</th></tr>${
      (g.parameters || []).map((p) => `<tr><td><code>${esc(p.name)}</code>${p.in === 'path' ? ' (path)' : ''}</td><td>${esc(p.schema.enum ? p.schema.enum.join(' | ') : p.schema.type + (p.schema.format ? ' (' + p.schema.format + ')' : ''))}</td><td>${esc(p.description || '')}</td></tr>`).join('')}</table></section>`;
  }).join('');
  const bp = req.app.locals.basePath || '';
  res.type('html').send(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>API INCO UIKA</title><link rel="stylesheet" href="${esc(bp)}/css/site.css"></head>
<body><main class="wrap prose" style="padding:2rem 0 4rem;max-width:960px"><h1>API Kerjasama INCO UIKA</h1>
<p>Data MoU, MoA, PKS/IA dan kegiatan realisasinya untuk website fakultas, program studi, atau situs lain. Hanya-baca, tanpa kunci API, CORS terbuka. Spesifikasi: <a href="${esc(bp)}/api/v1/openapi.json">openapi.json</a>.</p>
<h2>Contoh</h2><pre style="background:#f6f9f8;padding:1rem;border-radius:10px;overflow:auto">curl "${esc(base)}/api/v1/agreements?faculty=FAI&amp;type=MoA&amp;status=aktif&amp;lang=en"</pre>
<h2>Tempel langsung (tanpa coding)</h2>
<pre style="background:#f6f9f8;padding:1rem;border-radius:10px;overflow:auto">&lt;div data-inco-widget="agreements" data-faculty="FAI" data-type="MoA" data-limit="10" data-lang="id"&gt;&lt;/div&gt;
&lt;script src="${esc(base)}/embed.js" async&gt;&lt;/script&gt;</pre>
<p>Nilai <code>data-inco-widget</code>: <code>agreements</code>, <code>partners</code>, <code>activities</code>, <code>stats</code>. Atribut lain: <code>data-faculty</code>, <code>data-prodi</code>, <code>data-type</code>, <code>data-status</code>, <code>data-limit</code>, <code>data-lang</code>. Jika situs Anda memakai CSP, izinkan <code>script-src</code> dan <code>connect-src</code> ke ${esc(base)}.</p>
${rows}</main></body></html>`);
});

router.use((req, res) => res.status(404).json({ error: 'not_found' }));
module.exports = router;
