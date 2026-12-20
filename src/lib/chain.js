// Rantai dokumen kerjasama: MoU (payung) -> MoA -> PKS/IA -> Kegiatan.
const db = require('../db');

const COLS = `id, doc_type, parent_id, partner_id, partner_name, partner_name_en, partner_slug, number, title, title_en,
  level, faculty_id, faculty_name, faculty_name_en, faculty_code, study_program_id, prodi_name, prodi_name_en, unit_name,
  signed_date, start_date, end_date, status, eff_status, is_public, budget_amount, budget_currency`;

// Dari dokumen ke atas: [MoU, MoA, ..., dokumen itu sendiri]
async function ancestors(id, { publicOnly = false } = {}) {
  const rows = await db.all(
    `WITH RECURSIVE up AS (
       SELECT ${COLS}, 0 AS depth FROM v_agreements WHERE id = $1
       UNION ALL
       SELECT ${COLS.replace(/\b(\w+)\b(?=,|\s*$)/g, 'p.$1')}, up.depth + 1
       FROM v_agreements p JOIN up ON p.id = up.parent_id
     ) SELECT * FROM up ORDER BY depth DESC`, [id]);
  return publicOnly ? rows.filter((r) => r.is_public) : rows;
}

// Dari dokumen ke bawah (semua turunan), datar dengan kedalaman
async function descendants(id, { publicOnly = false } = {}) {
  const rows = await db.all(
    `WITH RECURSIVE down AS (
       SELECT ${COLS}, 0 AS depth FROM v_agreements WHERE parent_id = $1
       UNION ALL
       SELECT ${COLS.replace(/\b(\w+)\b(?=,|\s*$)/g, 'c.$1')}, down.depth + 1
       FROM v_agreements c JOIN down ON c.parent_id = down.id
     ) SELECT * FROM down ORDER BY depth, doc_type, start_date NULLS LAST, id`, [id]);
  return publicOnly ? rows.filter((r) => r.is_public) : rows;
}

function buildForest(rows, rootParent = null) {
  const byId = new Map(rows.map((r) => [r.id, { ...r, children: [], activities: [] }]));
  const roots = [];
  for (const n of byId.values()) {
    const p = n.parent_id && byId.get(n.parent_id);
    if (p) p.children.push(n); else roots.push(n);
  }
  return { roots, byId };
}

async function activitiesFor(ids, { publicOnly = false } = {}) {
  if (!ids.length) return [];
  return db.all(
    `SELECT id, agreement_id, category, type, title, title_en, slug, start_date, end_date, status, participants, is_public
     FROM activities WHERE agreement_id = ANY($1) ${publicOnly ? 'AND is_public' : ''}
     ORDER BY COALESCE(start_date, created_at::date) DESC, id DESC`, [ids]);
}

// Data lengkap satu dokumen: leluhur, pohon turunan, kegiatan, dan ringkasan
async function chainFor(id, opts = {}) {
  const up = await ancestors(id, opts);
  const self = up[up.length - 1];
  if (!self) return null;
  const desc = await descendants(id, opts);
  const { roots } = buildForest([{ ...self, parent_id: null }, ...desc]);
  const tree = roots[0];
  const all = [self, ...desc];
  const acts = await activitiesFor(all.map((d) => d.id), opts);
  const actsBy = new Map();
  acts.forEach((a) => { if (!actsBy.has(a.agreement_id)) actsBy.set(a.agreement_id, []); actsBy.get(a.agreement_id).push(a); });
  (function attach(n) { n.activities = actsBy.get(n.id) || []; n.children.forEach(attach); })(tree);

  const warnings = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const parent = up.length > 1 ? up[up.length - 2] : null;
  const end = (d) => (d ? new Date(d) : null);
  if (parent) {
    if (end(self.end_date) && end(parent.end_date) && end(self.end_date) > end(parent.end_date)) {
      warnings.push(`Masa berlaku dokumen ini melewati masa berlaku induknya (${parent.doc_type} berakhir lebih dulu).`);
    }
    if (parent.eff_status === 'kedaluwarsa' && self.eff_status === 'aktif') {
      warnings.push(`Dokumen induk (${parent.doc_type}) sudah kedaluwarsa, tetapi dokumen ini masih berstatus aktif.`);
    }
    if (parent.eff_status === 'dibatalkan' && self.eff_status !== 'dibatalkan') {
      warnings.push(`Dokumen induk (${parent.doc_type}) dibatalkan.`);
    }
  } else if (self.doc_type !== 'MoU') {
    warnings.push(`Belum terhubung ke dokumen induk (${self.doc_type === 'MoA' ? 'MoU' : 'MoA atau MoU'}).`);
  }
  desc.filter((d) => d.parent_id === id).forEach((c) => {
    if (end(c.end_date) && end(self.end_date) && end(c.end_date) > end(self.end_date)) {
      warnings.push(`${c.doc_type} “${c.number || c.title}” berakhir setelah dokumen ini.`);
    }
  });
  if ((self.doc_type === 'PKS' || self.doc_type === 'IA') && !acts.some((a) => a.agreement_id === id)) {
    warnings.push('Belum ada kegiatan yang tercatat sebagai realisasi dokumen ini.');
  }

  const sum = {
    docs: desc.length,
    moa: desc.filter((d) => d.doc_type === 'MoA').length,
    impl: desc.filter((d) => d.doc_type === 'PKS' || d.doc_type === 'IA').length,
    activities: acts.length,
    participants: acts.reduce((n, a) => n + (a.participants || 0), 0),
    budget: [self, ...desc].filter((d) => d.doc_type === 'PKS' || d.doc_type === 'IA')
      .reduce((n, d) => n + Number(d.budget_amount || 0), 0),
  };
  return { self, ancestors: up.slice(0, -1), tree, descendants: desc, activities: acts, warnings, summary: sum };
}

// Seluruh pohon untuk halaman "Pohon Rantai" (dibatasi oleh fungsi scope bila operator unit)
async function fullForest({ where = '', params = [], partnerId, publicOnly } = {}) {
  const conds = [];
  const p = [...params];
  if (where) conds.push(where);
  if (partnerId) { p.push(partnerId); conds.push(`partner_id = $${p.length}`); }
  if (publicOnly) conds.push('is_public');
  const rows = await db.all(
    `SELECT ${COLS} FROM v_agreements ${conds.length ? 'WHERE ' + conds.join(' AND ') : ''}
     ORDER BY partner_name, CASE doc_type WHEN 'MoU' THEN 0 WHEN 'MoA' THEN 1 ELSE 2 END, start_date NULLS LAST, id`, p);
  const ids = rows.map((r) => r.id);
  const acts = await activitiesFor(ids, { publicOnly });
  const { roots, byId } = buildForest(rows);
  acts.forEach((a) => { const n = byId.get(a.agreement_id); if (n) n.activities.push(a); });
  const orphanActs = await db.all(
    `SELECT id, category, type, title, title_en, slug, start_date, status, participants FROM activities
     WHERE agreement_id IS NULL ${publicOnly ? 'AND is_public' : ''} ORDER BY id DESC LIMIT 200`);
  return { roots, orphanActs };
}

module.exports = { ancestors, descendants, chainFor, fullForest, activitiesFor, buildForest };
