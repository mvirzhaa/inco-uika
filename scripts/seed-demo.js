#!/usr/bin/env node
// Data CONTOH (fiktif) agar tampilan bisa dicoba. Semua nama berakhiran "(Contoh)", nomor dokumen berawalan DEMO/.
// Hapus semuanya dengan: node scripts/seed-demo.js --clear
require('dotenv').config();
const db = require('../src/db');
const migrate = require('../src/migrate');

async function clear() {
  await db.query(`DELETE FROM gallery WHERE file LIKE '/img/demo/%'`);
  await db.query(`DELETE FROM downloads WHERE file LIKE '/files/demo/%'`);
  await db.query(`DELETE FROM org_members WHERE name LIKE '%(Contoh)'`);
  await db.query(`DELETE FROM achievements WHERE note LIKE '%(contoh)%' OR note LIKE '%(demo)%'`);
  await db.query(`DELETE FROM hero_slides WHERE image LIKE '/img/demo/%'`);
  await db.query(`DELETE FROM mobility_records WHERE note='demo'`);
  await db.query(`DELETE FROM news WHERE slug LIKE 'demo-%'`);
  await db.query(`DELETE FROM events WHERE slug LIKE 'demo-%'`);
  await db.query(`DELETE FROM programs WHERE slug LIKE 'demo-%'`);
  await db.query(`DELETE FROM service_items WHERE slug LIKE 'demo-%'`);
  await db.query(`DELETE FROM mobility_records WHERE note = 'demo'`);
  await db.query(`DELETE FROM activities WHERE slug LIKE 'demo-%'`);
  await db.query(`DELETE FROM agreements WHERE number LIKE 'DEMO/%' AND doc_type IN ('PKS','IA')`);
  await db.query(`DELETE FROM agreements WHERE number LIKE 'DEMO/%' AND doc_type='MoA'`);
  await db.query(`DELETE FROM agreements WHERE number LIKE 'DEMO/%'`);
  await db.query(`DELETE FROM partners WHERE name LIKE '%(Contoh)'`);
  await db.query(`DELETE FROM study_programs WHERE name LIKE '%(Contoh)'`);
  await db.query(`DELETE FROM faculties WHERE code LIKE 'DEMO%'`);
  console.log('Data contoh dihapus.');
}

async function main() {
  await migrate();
  if (process.argv.includes('--clear')) { await clear(); return; }
  if ((await db.one(`SELECT count(*)::int AS n FROM partners WHERE name LIKE '%(Contoh)'`)).n) { await require('./seed-demo-extra')(db); console.log('Data contoh dasar sudah ada.'); return; }
  const ins = async (sql, p) => (await db.one(sql + ' RETURNING id', p)).id;

  const fa = await ins(`INSERT INTO faculties(code,name,name_en,sort_order) VALUES ('DEMOA','Fakultas Contoh A','Demo Faculty A',1)`);
  const fb = await ins(`INSERT INTO faculties(code,name,name_en,sort_order) VALUES ('DEMOB','Fakultas Contoh B','Demo Faculty B',2)`);
  const pa = await ins(`INSERT INTO study_programs(faculty_id,name,name_en,degree_level) VALUES ($1,'Program Studi Contoh A1 (Contoh)','Demo Program A1','S1')`, [fa]);
  const pb = await ins(`INSERT INTO study_programs(faculty_id,name,name_en,degree_level) VALUES ($1,'Program Studi Contoh B1 (Contoh)','Demo Program B1','S1')`, [fb]);

  const P = {};
  const partner = async (k, name, nameEn, slug, cat, country, countryEn, city, lat, lng, extra = {}) => {
    P[k] = await ins(`INSERT INTO partners(name,name_en,slug,category,country,country_en,city,lat,lng,featured,continent,org_type,sector,province,island,since_year,description,description_en)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,$10,$11,$12,$13,$14,2024,'Mitra fiktif untuk contoh tampilan.','Fictional partner used for display examples.')`,
      [name, nameEn, slug, cat, country, countryEn, city, lat, lng, extra.continent || null, extra.org_type || null, extra.sector || null, extra.province || null, extra.island || null]);
  };
  await partner('u1', 'Universitas Fiktif Nusantara (Contoh)', 'Fictional Nusantara University (Demo)', 'demo-universitas-fiktif-nusantara', 'pt_nasional', 'Indonesia', 'Indonesia', 'Kota Contoh', -7.25, 112.75, { org_type: 'PTS', province: 'Jawa Timur', island: 'Jawa' });
  await partner('u2', 'Institut Teknologi Fiktif (Contoh)', 'Fictional Institute of Technology (Demo)', 'demo-institut-teknologi-fiktif', 'pt_nasional', 'Indonesia', 'Indonesia', 'Kota Contoh', 3.59, 98.67, { org_type: 'PTN', province: 'Sumatera Utara', island: 'Sumatera' });
  await partner('w1', 'Northfield University (Contoh)', 'Northfield University (Demo)', 'demo-northfield-university', 'pt_internasional', 'Malaysia', 'Malaysia', 'Kota Contoh', 3.14, 101.69, { continent: 'Asia' });
  await partner('w2', 'Universität Beispielstadt (Contoh)', 'Example City University (Demo)', 'demo-universitat-beispielstadt', 'pt_internasional', 'Jerman', 'Germany', 'Beispielstadt', 52.52, 13.4, { continent: 'Eropa' });
  await partner('i1', 'PT Contoh Teknologi (Contoh)', 'Demo Technology Ltd (Demo)', 'demo-pt-contoh-teknologi', 'industri_nasional', 'Indonesia', 'Indonesia', 'Kota Contoh', -6.2, 106.82, { sector: 'Teknologi Informasi' });
  await partner('g1', 'Lembaga Riset Contoh (Contoh)', 'Demo Research Agency (Demo)', 'demo-lembaga-riset-contoh', 'pemerintah_lembaga', 'Indonesia', 'Indonesia', 'Kota Contoh', -6.9, 107.6, { org_type: 'Lembaga Riset (BRIN)' });

  const agr = (type, parent, partnerId, number, title, titleEn, level, fac, prodi, start, end, status = 'aktif') => ins(
    `INSERT INTO agreements(doc_type,parent_id,partner_id,number,title,title_en,level,faculty_id,study_program_id,signed_date,start_date,end_date,status,scope,scope_en,is_public)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11,$12,'Pendidikan, penelitian, dan pengabdian (contoh)','Education, research, and community service (demo)',true)`,
    [type, parent, partnerId, number, title, titleEn, level, fac, prodi, start, end, status]);
  const y = new Date().getFullYear();
  const mouN = await agr('MoU', null, P.u1, 'DEMO/MoU/001', 'MoU Kerjasama Tridharma dengan Universitas Fiktif Nusantara (contoh)', 'Tridharma MoU with Fictional Nusantara University (demo)', 'universitas', null, null, `${y - 1}-02-01`, `${y + 4}-02-01`);
  const moaA = await agr('MoA', mouN, P.u1, 'DEMO/MoA/001', 'MoA Pertukaran Dosen Fakultas Contoh A (contoh)', 'Faculty A Lecturer Exchange MoA (demo)', 'fakultas', fa, null, `${y - 1}-03-01`, `${y + 2}-03-01`);
  const pksA = await agr('PKS', moaA, P.u1, 'DEMO/PKS/001', 'PKS Kuliah Tamu Prodi A1 (contoh)', 'Guest Lecture Implementation Agreement, Program A1 (demo)', 'prodi', fa, pa, `${y}-01-10`, `${y}-12-20`);
  await agr('IA', moaA, P.u1, 'DEMO/IA/001', 'IA Penelitian Bersama Prodi A1 (contoh)', 'Joint Research IA, Program A1 (demo)', 'prodi', fa, pa, `${y}-02-01`, `${y + 1}-01-31`);
  const mou2 = await agr('MoU', null, P.w1, 'DEMO/MoU/002', 'MoU Pertukaran Mahasiswa dengan Northfield University (contoh)', 'Student Exchange MoU with Northfield University (demo)', 'universitas', null, null, `${y - 2}-05-01`, `${y + 3}-05-01`);
  const moaB = await agr('MoA', mou2, P.w1, 'DEMO/MoA/002', 'MoA Student Exchange Fakultas Contoh B (contoh)', 'Faculty B Student Exchange MoA (demo)', 'fakultas', fb, null, `${y - 2}-06-01`, `${y + 1}-06-01`);
  await agr('PKS', moaB, P.w1, 'DEMO/PKS/002', 'PKS Semester Exchange Prodi B1 (contoh)', 'Semester Exchange Agreement, Program B1 (demo)', 'prodi', fb, pb, `${y - 1}-08-01`, `${y}-02-28`);
  await agr('MoU', null, P.w2, 'DEMO/MoU/003', 'MoU Penelitian dengan Universität Beispielstadt (contoh)', 'Research MoU with Example City University (demo)', 'universitas', null, null, `${y - 4}-01-01`, `${y - 1}-01-01`);
  await agr('MoA', null, P.i1, 'DEMO/MoA/003', 'MoA Magang Industri (contoh, belum terhubung ke MoU)', 'Industry Internship MoA (demo, not yet linked to an MoU)', 'fakultas', fb, null, `${y}-01-01`, `${y + 2}-01-01`);

  const act = (cat, type, title, titleEn, slug, agrId, partnerId, fac, prodi, start, end, status, n) => ins(
    `INSERT INTO activities(category,type,title,title_en,slug,agreement_id,partner_id,faculty_id,study_program_id,start_date,end_date,status,participants,location,description,description_en,is_public)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'Daring / luring','<p>Kegiatan contoh untuk menunjukkan keterhubungan dokumen dan realisasi.</p>','<p>Example activity showing how documents link to implementation.</p>',true)`,
    [cat, type, title, titleEn, slug, agrId, partnerId, fac, prodi, start, end, status, n]);
  await act('pendidikan', 'Kuliah Tamu', 'Kuliah Tamu Dosen Mitra (contoh)', 'Partner Lecturer Guest Talk (demo)', 'demo-kuliah-tamu', pksA, P.u1, fa, pa, `${y}-03-15`, `${y}-03-15`, 'selesai', 120);
  await act('penelitian', 'Joint Research', 'Penelitian Bersama Topik Contoh (contoh)', 'Joint Research on a Sample Topic (demo)', 'demo-penelitian-bersama', pksA, P.u1, fa, pa, `${y}-04-01`, null, 'berjalan', 6);
  await act('pkm', 'Pelatihan Bersama', 'Pelatihan Masyarakat Contoh (contoh)', 'Community Training Example (demo)', 'demo-pelatihan', moaA, P.u1, fa, null, `${y}-06-10`, `${y}-06-12`, 'rencana', 40);

  await db.query(`INSERT INTO mobility_records(year,direction,participant_type,count,partner_id,note) VALUES ($1,'outbound','mahasiswa',12,$2,'demo'),($1,'inbound','mahasiswa',5,$2,'demo'),($1,'outbound','dosen',4,$3,'demo')`, [y, P.w1, P.u1]);
  await db.query(`INSERT INTO programs(direction,type,title,title_en,slug,summary,summary_en,body,body_en,requirements,requirements_en,partner_id,country,deadline,quota,open_call,status,link_url)
    VALUES ('outbound','student_exchange','Pertukaran Mahasiswa Semester (contoh)','Semester Student Exchange (demo)','demo-student-exchange','Program contoh pertukaran mahasiswa satu semester.','Sample one-semester student exchange program.',
            '<p>Uraian program contoh.</p>','<p>Sample program description.</p>','<ul><li>IPK minimal (contoh)</li></ul>','<ul><li>Minimum GPA (demo)</li></ul>',$1,'Malaysia',(CURRENT_DATE + 60),10,true,'buka','https://example.org/')`, [P.w1]);
  await db.query(`INSERT INTO service_items(section,title,title_en,slug,summary,summary_en,body,body_en) VALUES
    ('visa','Panduan Visa Pelajar (contoh)','Student Visa Guide (demo)','demo-visa','Contoh isi panduan visa.','Example visa guide content.','<p>Isi panduan contoh — ganti dengan informasi resmi.</p>','<p>Example guide — replace with official information.</p>')`);
  await db.query(`INSERT INTO news(kind,title,title_en,slug,excerpt,excerpt_en,body,body_en,status,published_at,featured) VALUES
    ('berita','Penandatanganan MoU (contoh)','MoU Signing (demo)','demo-penandatanganan-mou','Berita contoh.','Sample news.','<p>Isi berita contoh.</p>','<p>Sample news body.</p>','terbit', now() - interval '2 days', true)`);
  await db.query(`INSERT INTO events(title,title_en,slug,event_type,start_at,location,description,description_en) VALUES
    ('Info Session Program Pertukaran (contoh)','Exchange Program Info Session (demo)','demo-info-session','info_session', now() + interval '14 days','Aula (contoh)','Agenda contoh.','Sample event.')`);
  await require('./seed-demo-extra')(db);
  console.log('Data contoh dibuat. Hapus dengan: node scripts/seed-demo.js --clear');
}
main().then(() => db.pool.end()).catch((e) => { console.error(e); process.exit(1); });
