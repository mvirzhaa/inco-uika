// Aturan bisnis per jenis konten: validasi, hak operator unit, dan pemeriksaan sebelum hapus.
const bcrypt = require('bcryptjs');
const db = require('../db');
const L = require('./labels');

const isUnit = (u) => u && u.role === 'unit';

// Apakah baris berada dalam cakupan operator unit?
function inUnitScope(user, row) {
  if (!isUnit(user)) return true;
  if (!user.faculty_id || row.faculty_id !== user.faculty_id) return false;
  if (user.study_program_id && row.study_program_id !== user.study_program_id) return false;
  return true;
}

// Boleh mengubah / menghapus baris ini?
function canModify(user, resource, row) {
  if (!isUnit(user)) return true;
  if (!inUnitScope(user, row)) return false;
  if (resource.key === 'agreements') return ['draft', 'proses'].includes(row.status); // setelah aktif hanya editor
  if (resource.key === 'activities') return !row.is_public || row.created_by === user.id;
  return false;
}

async function checkFacultyProdi(vals, errors) {
  if (vals.study_program_id) {
    const sp = await db.one('SELECT faculty_id FROM study_programs WHERE id=$1', [vals.study_program_id]);
    if (!sp) { errors.push('Program studi tidak ditemukan.'); return; }
    if (!vals.faculty_id) vals.faculty_id = sp.faculty_id;
    else if (vals.faculty_id !== sp.faculty_id) errors.push('Program studi yang dipilih bukan bagian dari fakultas tersebut.');
  }
}

const hooks = {
  agreements: {
    async before({ user, vals, existing, errors }) {
      if (vals.doc_type === 'MoU') vals.parent_id = null;
      if (vals.parent_id) {
        const p = await db.one('SELECT id, doc_type, partner_id, faculty_id FROM agreements WHERE id=$1', [vals.parent_id]);
        if (!p) errors.push('Dokumen induk tidak ditemukan.');
        else {
          if (existing && p.id === existing.id) errors.push('Dokumen tidak boleh menjadi induk bagi dirinya sendiri.');
          const allowed = L.PARENT_TYPES[vals.doc_type] || [];
          if (!allowed.includes(p.doc_type)) {
            errors.push(`${vals.doc_type} tidak dapat berinduk pada ${p.doc_type}. Induk yang diperbolehkan: ${allowed.join(' atau ') || 'tidak ada (MoU adalah dokumen payung)'}.`);
          }
          if (p.partner_id !== vals.partner_id) errors.push('Mitra harus sama dengan mitra pada dokumen induk.');
          if (isUnit(user) && p.doc_type === 'MoA' && p.faculty_id !== user.faculty_id) errors.push('Dokumen induk berada di luar fakultas Anda.');
        }
      }
      if (existing && (existing.doc_type !== vals.doc_type || existing.partner_id !== vals.partner_id)) {
        const c = await db.one('SELECT count(*)::int AS n FROM agreements WHERE parent_id=$1', [existing.id]);
        if (c.n) errors.push('Jenis dokumen/mitra tidak dapat diubah karena dokumen ini sudah memiliki dokumen turunan.');
      }
      if (vals.start_date && vals.end_date && vals.end_date < vals.start_date) errors.push('Tanggal berakhir tidak boleh sebelum tanggal mulai.');
      await checkFacultyProdi(vals, errors);
      if (isUnit(user)) {
        vals.faculty_id = user.faculty_id;
        if (user.study_program_id) vals.study_program_id = user.study_program_id;
        if (!['draft', 'proses'].includes(vals.status)) vals.status = 'proses';
        vals.is_public = false;
        if (vals.level === 'universitas') vals.level = vals.study_program_id ? 'prodi' : 'fakultas';
      }
    },
    async beforeDelete({ row }) {
      const errs = [];
      const c = await db.one('SELECT count(*)::int AS n FROM agreements WHERE parent_id=$1', [row.id]);
      const a = await db.one('SELECT count(*)::int AS n FROM activities WHERE agreement_id=$1', [row.id]);
      const pr = await db.one('SELECT count(*)::int AS n FROM programs WHERE agreement_id=$1', [row.id]);
      if (c.n) errs.push(`masih memiliki ${c.n} dokumen turunan (pindahkan atau hapus dulu)`);
      if (a.n) errs.push(`masih menjadi dasar ${a.n} kegiatan (pindahkan kegiatan ke dokumen lain dulu)`);
      if (pr.n) errs.push(`masih menjadi dasar ${pr.n} program mobilitas`);
      return errs.length ? `Dokumen tidak dapat dihapus karena ${errs.join('; ')}.` : null;
    },
  },

  activities: {
    async before({ user, vals, errors }) {
      const types = L.ACTIVITY_TYPES[vals.category] || [];
      if (vals.type && !types.includes(vals.type)) errors.push(`Jenis kegiatan “${vals.type}” tidak sesuai dengan kategori ${L.ACTIVITY_CATEGORIES[vals.category] || ''}.`);
      if (vals.start_date && vals.end_date && vals.end_date < vals.start_date) errors.push('Tanggal selesai tidak boleh sebelum tanggal mulai.');
      let agr = null;
      if (vals.agreement_id) {
        agr = await db.one('SELECT id, partner_id, faculty_id, study_program_id, level, doc_type FROM agreements WHERE id=$1', [vals.agreement_id]);
        if (!agr) errors.push('Dokumen dasar kerjasama tidak ditemukan.');
        else {
          if (!vals.partner_id) vals.partner_id = agr.partner_id;
          if (vals.partner_id !== agr.partner_id) errors.push('Mitra kegiatan harus sama dengan mitra pada dokumen dasar.');
          if (!vals.faculty_id && !isUnit(user)) { vals.faculty_id = agr.faculty_id; if (!vals.study_program_id) vals.study_program_id = agr.study_program_id; }
          if (isUnit(user) && agr.level !== 'universitas' && agr.faculty_id !== user.faculty_id) errors.push('Dokumen dasar berada di luar fakultas Anda.');
        }
      }
      await checkFacultyProdi(vals, errors);
      if (isUnit(user)) {
        vals.faculty_id = user.faculty_id;
        if (user.study_program_id) vals.study_program_id = user.study_program_id;
        vals.is_public = false; // diterbitkan setelah diverifikasi editor
      }
    },
  },

  partners: {
    async before({ vals, errors }) {
      if (vals.category === 'pt_internasional' && vals.country && /^indonesia$/i.test(vals.country)) {
        errors.push('Perguruan tinggi internasional tidak boleh bernegara Indonesia; pilih kategori Perguruan Tinggi Nasional.');
      }
    },
    async beforeDelete({ row }) {
      const n = await db.one('SELECT count(*)::int AS n FROM agreements WHERE partner_id=$1', [row.id]);
      return n.n ? `Mitra tidak dapat dihapus karena masih memiliki ${n.n} dokumen kerjasama. Nonaktifkan saja (hilangkan centang “Tampilkan di website”).` : null;
    },
  },

  faculties: {
    async beforeDelete({ row }) {
      const n = await db.one('SELECT (SELECT count(*) FROM study_programs WHERE faculty_id=$1)::int AS p', [row.id]);
      return n.p ? `Fakultas masih memiliki ${n.p} program studi.` : null;
    },
  },

  users: {
    async before({ user, vals, existing, errors, body }) {
      const pw = (body.password || '').toString();
      if (!existing && pw.length < 10) errors.push('Kata sandi minimal 10 karakter.');
      if (pw) {
        if (pw.length < 10) errors.push('Kata sandi minimal 10 karakter.');
        else vals.password_hash = await bcrypt.hash(pw, 12);
      }
      vals.email = (vals.email || '').toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(vals.email)) errors.push('Format email tidak valid.');
      if (vals.role === 'unit' && !vals.faculty_id) errors.push('Operator unit wajib dikaitkan dengan fakultas.');
      if (vals.role !== 'unit') { vals.faculty_id = null; vals.study_program_id = null; }
      await checkFacultyProdi(vals, errors);
      if (existing && existing.role === 'superadmin' && (vals.role !== 'superadmin' || !vals.active)) {
        const o = await db.one(`SELECT count(*)::int AS n FROM users WHERE role='superadmin' AND active AND id<>$1`, [existing.id]);
        if (!o.n) errors.push('Harus tersisa minimal satu superadmin aktif.');
      }
      if (existing && existing.id === user.id && !vals.active) errors.push('Anda tidak dapat menonaktifkan akun sendiri.');
    },
    async beforeDelete({ user, row }) {
      if (row.id === user.id) return 'Anda tidak dapat menghapus akun sendiri.';
      if (row.role === 'superadmin') {
        const o = await db.one(`SELECT count(*)::int AS n FROM users WHERE role='superadmin' AND active AND id<>$1`, [row.id]);
        if (!o.n) return 'Harus tersisa minimal satu superadmin aktif.';
      }
      return null;
    },
  },
};

module.exports = { hooks, canModify, inUnitScope, isUnit };
