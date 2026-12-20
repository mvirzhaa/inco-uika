#!/usr/bin/env node
// Seed dasar (aman dijalankan berulang): pengaturan bawaan, halaman dasar, slide hero, akun superadmin pertama.
// Kata sandi admin: ADMIN_PASSWORD (env) atau dibuat acak dan dicetak SEKALI. Ganti setelah login pertama.
require('dotenv').config();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../src/db');
const migrate = require('../src/migrate');
const settingsCfg = require('../src/config/settings');

const EN = {
  org_name: 'International & National Collaboration Office (INCO)', univ_name: 'Ibn Khaldun University Bogor',
  site_tagline: 'Building partnership networks for shared progress', address: 'Jl. KH. Sholeh Iskandar Km.2 Kd. Badak, Bogor',
  office_hours: 'Monday–Friday, 08.00–16.00 WIB',
};
const NOTE_ID = '<p><em>Teks awal ini hanya contoh. Ganti melalui Admin → Halaman; versi Inggris akan diterjemahkan otomatis.</em></p>';
const NOTE_EN = '<p><em>This starter text is only a placeholder. Replace it via Admin → Pages; the other language is translated automatically.</em></p>';
const PAGES = [
  ['profil', 'Profil INCO', 'INCO Profile', '<p>INCO mengelola kerjasama internasional dan nasional universitas, mulai dari penjajakan mitra, penyusunan MoU/MoA/PKS/IA, hingga pemantauan realisasinya.</p>' + NOTE_ID, '<p>INCO manages the university’s international and national partnerships, from partner outreach and drafting MoU/MoA/PKS/IA to monitoring their implementation.</p>' + NOTE_EN],
  ['visi-misi', 'Visi, Misi & Sasaran Mutu', 'Vision, Mission & Quality Objectives', '<h2>Visi</h2><p>…</p><h2>Misi</h2><ul><li>…</li></ul><h2>Sasaran Mutu</h2><ul><li>…</li></ul>' + NOTE_ID, '<h2>Vision</h2><p>…</p><h2>Mission</h2><ul><li>…</li></ul><h2>Quality Objectives</h2><ul><li>…</li></ul>' + NOTE_EN],
  ['kebijakan', 'Kebijakan & Regulasi', 'Policies & Regulations', '<p>Kebijakan, regulasi, SOP, dan landasan hukum kerjasama UIKA.</p>' + NOTE_ID, '<p>Policies, regulations, SOPs, and the legal basis of UIKA partnerships.</p>' + NOTE_EN],
  ['laporan', 'Laporan Kinerja', 'Performance Reports', '<p>Laporan kinerja dan capaian tahunan INCO.</p>' + NOTE_ID, '<p>INCO annual performance reports and achievements.</p>' + NOTE_EN],
];

async function main() {
  await migrate();
  // pengaturan bawaan (tidak menimpa yang sudah diubah admin)
  for (const g of settingsCfg.groups) for (const it of g.items) {
    if (it.default !== undefined) await db.query('INSERT INTO settings(key,value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING', [it.key, it.default]);
    if (it.tr && EN[it.key]) await db.query('INSERT INTO settings(key,value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING', [it.key + '_en', EN[it.key]]);
  }
  for (const [slug, title, titleEn, body, bodyEn] of PAGES) {
    await db.query(`INSERT INTO pages(slug,title,title_en,body,body_en) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (slug) DO NOTHING`, [slug, title, titleEn, body, bodyEn]);
  }
  const hero = await db.one('SELECT count(*)::int AS n FROM hero_slides');
  if (!hero.n) {
    await db.query(`INSERT INTO hero_slides(title,title_en,subtitle,subtitle_en,cta_label,cta_label_en,cta_url,cta2_label,cta2_label_en,cta2_url,sort_order)
      VALUES ('Jejaring Kerjasama UIKA','UIKA Partnership Network','Menghubungkan prodi, fakultas, dan universitas dengan mitra dalam dan luar negeri.','Connecting study programs, faculties, and the university with partners at home and abroad.',
              'Lihat Dokumen Kerjasama','View Partnership Documents','/kerjasama/dokumen','Usulkan Kerjasama','Propose a Partnership','/kerjasama/permintaan',1)`);
  }
  const has = await db.one(`SELECT count(*)::int AS n FROM users WHERE role='superadmin'`);
  if (!has.n) {
    const email = (process.env.ADMIN_EMAIL || 'admin@inco.local').toLowerCase();
    const pw = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    await db.query(`INSERT INTO users(name,email,password_hash,role) VALUES ('Administrator',$1,$2,'superadmin')`, [email, await bcrypt.hash(pw, 12)]);
    console.log(`\nAkun superadmin dibuat\n  email    : ${email}\n  password : ${process.env.ADMIN_PASSWORD ? '(dari ADMIN_PASSWORD)' : pw}\n  Segera ganti di Admin → Profil.\n`);
  } else console.log('Superadmin sudah ada — dilewati.');
  console.log('Seed dasar selesai.');
  await db.pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
