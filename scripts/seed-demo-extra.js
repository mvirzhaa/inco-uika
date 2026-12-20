// Data contoh TAMBAHAN (fiktif) agar semua bagian website terisi. Dipanggil dari seed-demo.js.
// Penanda untuk penghapusan: slug 'demo-%', nama berakhiran "(Contoh)", nomor 'DEMO/%', gambar '/img/demo/', catatan 'demo'.
module.exports = async function seedExtra(db) {
  if ((await db.one(`SELECT count(*)::int AS n FROM org_members WHERE name LIKE '%(Contoh)'`)).n) { console.log('Data contoh tambahan sudah ada.'); return; }
  const ins = async (sql, p) => (await db.one(sql + ' RETURNING id', p)).id;
  const y = new Date().getFullYear();
  const D = (m, d, yy = y) => `${yy}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const idOf = async (t, col, v) => (await db.one(`SELECT id FROM ${t} WHERE ${col}=$1`, [v]))?.id || null;

  // ---------- Fakultas & prodi tambahan
  const fc = await ins(`INSERT INTO faculties(code,name,name_en,sort_order) VALUES ('DEMOC','Fakultas Contoh C','Demo Faculty C',3)`);
  const pc = await ins(`INSERT INTO study_programs(faculty_id,name,name_en,degree_level) VALUES ($1,'Program Studi Contoh C1 (Contoh)','Demo Program C1','S1')`, [fc]);
  const fa = await idOf('faculties', 'code', 'DEMOA'), fb = await idOf('faculties', 'code', 'DEMOB');
  const pa = (await db.one(`SELECT id FROM study_programs WHERE name='Program Studi Contoh A1 (Contoh)'`)).id;
  const pb = (await db.one(`SELECT id FROM study_programs WHERE name='Program Studi Contoh B1 (Contoh)'`)).id;

  // ---------- Mitra
  const P = {};
  const partner = async (k, name, nameEn, cat, country, countryEn, city, lat, lng, x = {}) => {
    P[k] = await ins(`INSERT INTO partners(name,name_en,slug,category,country,country_en,city,lat,lng,featured,continent,org_type,sector,province,island,since_year,website,description,description_en)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'https://example.org/','Mitra fiktif untuk contoh tampilan.','Fictional partner used for display examples.')`,
      [name, nameEn, 'demo-' + k, cat, country, countryEn, city, lat, lng, !!x.featured, x.continent || null, x.org_type || null, x.sector || null, x.province || null, x.island || null, x.since || y - 2]);
  };
  await partner('harbourview', 'Harbourview University (Contoh)', 'Harbourview University (Demo)', 'pt_internasional', 'Australia', 'Australia', 'Kota Contoh', -33.87, 151.21, { continent: 'Oseania', featured: true });
  await partner('sakura', 'Sakura Institute of Technology (Contoh)', 'Sakura Institute of Technology (Demo)', 'pt_internasional', 'Jepang', 'Japan', 'Kota Contoh', 35.68, 139.69, { continent: 'Asia', featured: true });
  await partner('atlantic', 'Atlantic State University (Contoh)', 'Atlantic State University (Demo)', 'pt_internasional', 'Amerika Serikat', 'United States', 'Kota Contoh', 40.71, -74.0, { continent: 'Amerika Utara' });
  await partner('alnour', 'Al-Nour University (Contoh)', 'Al-Nour University (Demo)', 'pt_internasional', 'Mesir', 'Egypt', 'Kota Contoh', 30.04, 31.23, { continent: 'Afrika' });
  await partner('kalimantan', 'Universitas Contoh Kalimantan (Contoh)', 'Demo University of Kalimantan', 'pt_nasional', 'Indonesia', 'Indonesia', 'Pontianak (contoh)', -0.02, 109.34, { org_type: 'PTN', province: 'Kalimantan Barat', island: 'Kalimantan', featured: true });
  await partner('sulawesi', 'Universitas Contoh Sulawesi (Contoh)', 'Demo University of Sulawesi', 'pt_nasional', 'Indonesia', 'Indonesia', 'Makassar (contoh)', -5.14, 119.41, { org_type: 'PTS', province: 'Sulawesi Selatan', island: 'Sulawesi' });
  await partner('bali', 'Politeknik Contoh Bali (Contoh)', 'Demo Polytechnic of Bali', 'pt_nasional', 'Indonesia', 'Indonesia', 'Denpasar (contoh)', -8.65, 115.22, { org_type: 'PTN', province: 'Bali', island: 'Bali & Nusa Tenggara' });
  await partner('globalsys', 'Global Demo Systems Ltd (Contoh)', 'Global Demo Systems Ltd (Demo)', 'industri_internasional', 'Singapura', 'Singapore', 'Kota Contoh', 1.35, 103.82, { sector: 'Teknologi Informasi', continent: 'Asia', org_type: 'Multinasional' });
  await partner('agro', 'PT Contoh Agro Lestari (Contoh)', 'Demo Agro Lestari Ltd', 'industri_nasional', 'Indonesia', 'Indonesia', 'Bogor (contoh)', -6.6, 106.8, { sector: 'Pertanian & Kehutanan', org_type: 'Swasta', province: 'Jawa Barat', island: 'Jawa', featured: true });
  await partner('energi', 'PT Contoh Energi Hijau (Contoh)', 'Demo Green Energy Ltd', 'industri_nasional', 'Indonesia', 'Indonesia', 'Kota Contoh', -6.2, 106.85, { sector: 'Energi & Lingkungan', org_type: 'BUMN', province: 'DKI Jakarta', island: 'Jawa' });
  await partner('dinas', 'Dinas Contoh Pemerintah Daerah (Contoh)', 'Demo Local Government Office', 'pemerintah_lembaga', 'Indonesia', 'Indonesia', 'Kota Contoh', -6.59, 106.8, { org_type: 'Pemda', province: 'Jawa Barat', island: 'Jawa' });
  await partner('ngo', 'Yayasan Contoh Lingkungan (Contoh)', 'Demo Environment Foundation', 'pemerintah_lembaga', 'Indonesia', 'Indonesia', 'Kota Contoh', -2.5, 118.0, { org_type: 'Yayasan / NGO', province: 'Sulawesi Tengah', island: 'Sulawesi' });
  await partner('asean', 'Jaringan Universitas Contoh Asia (Contoh)', 'Demo Asian University Network', 'konsorsium', 'Thailand', 'Thailand', 'Kota Contoh', 13.75, 100.5, { continent: 'Asia', org_type: 'Asosiasi / Jaringan' });
  const part = async (slug) => idOf('partners', 'slug', slug);
  P.u1 = await part('demo-universitas-fiktif-nusantara'); P.w1 = await part('demo-northfield-university'); P.i1 = await part('demo-pt-contoh-teknologi'); P.u2 = await part('demo-institut-teknologi-fiktif');

  // ---------- Rantai dokumen
  const agr = async (type, parent, partnerId, number, title, titleEn, level, fac, prodi, start, end, status = 'aktif', extra = {}) => ins(
    `INSERT INTO agreements(doc_type,parent_id,partner_id,number,title,title_en,level,faculty_id,study_program_id,signed_date,start_date,end_date,status,scope,scope_en,budget_amount,budget_currency,pic_name,pic_email,is_public)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11,$12,'Pendidikan, penelitian, dan pengabdian (contoh)','Education, research, and community service (demo)',$13,$14,'Contoh PIC (Contoh)','pic@example.org',$15)`,
    [type, parent, partnerId, number, title, titleEn, level, fac, prodi, start, end, status, extra.budget || null, extra.budget ? 'IDR' : null, extra.pub !== false]);
  const mHarb = await agr('MoU', null, P.harbourview, 'DEMO/MoU/101', 'MoU Kerjasama Akademik dengan Harbourview University (contoh)', 'Academic Cooperation MoU with Harbourview University (demo)', 'universitas', null, null, D(3, 1, y - 1), D(3, 1, y + 4));
  const aHarb = await agr('MoA', mHarb, P.harbourview, 'DEMO/MoA/101', 'MoA Joint Research Fakultas Contoh A (contoh)', 'Faculty A Joint Research MoA (demo)', 'fakultas', fa, null, D(4, 1, y - 1), D(4, 1, y + 2));
  const pHarb = await agr('PKS', aHarb, P.harbourview, 'DEMO/PKS/101', 'PKS Proyek Riset Energi Terbarukan (contoh)', 'Renewable Energy Research Project Agreement (demo)', 'prodi', fa, pa, D(5, 1, y - 1), D(12, 31, y + 1), 'aktif', { budget: 150000000 });
  const mSak = await agr('MoU', null, P.sakura, 'DEMO/MoU/102', 'MoU Pertukaran Mahasiswa & Dosen dengan Sakura Institute (contoh)', 'Student & Staff Exchange MoU with Sakura Institute (demo)', 'universitas', null, null, D(6, 1, y - 2), D(6, 1, y + 3));
  const aSak = await agr('MoA', mSak, P.sakura, 'DEMO/MoA/102', 'MoA Pertukaran Mahasiswa Fakultas Contoh B (contoh)', 'Faculty B Student Exchange MoA (demo)', 'fakultas', fb, null, D(7, 1, y - 2), D(7, 1, y + 1));
  const iSak = await agr('IA', aSak, P.sakura, 'DEMO/IA/102', 'IA Summer Course Prodi B1 (contoh)', 'Summer Course IA, Program B1 (demo)', 'prodi', fb, pb, D(7, 15, y - 1), D(8, 30, y + 1));
  const mAtl = await agr('MoU', null, P.atlantic, 'DEMO/MoU/103', 'MoU Kolaborasi Riset dengan Atlantic State University (contoh)', 'Research Collaboration MoU with Atlantic State University (demo)', 'universitas', null, null, D(9, 1, y - 1), D(9, 1, y + 4));
  await agr('MoA', mAtl, P.atlantic, 'DEMO/MoA/103', 'MoA Visiting Professor (contoh)', 'Visiting Professor MoA (demo)', 'fakultas', fa, null, D(10, 1, y - 1), D(10, 1, y + 2));
  const mKal = await agr('MoU', null, P.kalimantan, 'DEMO/MoU/104', 'MoU Tridharma dengan Universitas Contoh Kalimantan (contoh)', 'Tridharma MoU with Demo University of Kalimantan (demo)', 'universitas', null, null, D(1, 15, y - 1), D(1, 15, y + 4));
  const aKal = await agr('MoA', mKal, P.kalimantan, 'DEMO/MoA/104', 'MoA KKN Tematik Bersama (contoh)', 'Joint Thematic Community Service MoA (demo)', 'fakultas', fc, null, D(2, 1, y - 1), D(2, 1, y + 2));
  const pKal = await agr('PKS', aKal, P.kalimantan, 'DEMO/PKS/104', 'PKS KKN Tematik Desa Contoh (contoh)', 'Thematic Community Service Agreement, Demo Village (demo)', 'prodi', fc, pc, D(3, 1, y), D(12, 31, y));
  const mAgro = await agr('MoU', null, P.agro, 'DEMO/MoU/105', 'MoU Kemitraan Industri dengan PT Contoh Agro Lestari (contoh)', 'Industry Partnership MoU with Demo Agro Lestari (demo)', 'universitas', null, null, D(2, 1, y), D(2, 1, y + 3));
  const aAgro = await agr('MoA', mAgro, P.agro, 'DEMO/MoA/105', 'MoA Magang & Penelitian Terapan (contoh)', 'Internship & Applied Research MoA (demo)', 'fakultas', fb, null, D(3, 1, y), D(3, 1, y + 2));
  const pAgro = await agr('PKS', aAgro, P.agro, 'DEMO/PKS/105', 'PKS Program Magang Semester (contoh)', 'Semester Internship Agreement (demo)', 'prodi', fb, pb, D(8, 1, y), D(12, 31, y), 'aktif', { budget: 40000000 });
  const mDinas = await agr('MoU', null, P.dinas, 'DEMO/MoU/106', 'MoU Pemberdayaan Masyarakat dengan Dinas Contoh (contoh)', 'Community Empowerment MoU with Demo Local Office (demo)', 'universitas', null, null, D(1, 10, y - 1), D(1, 10, y + 2));
  const mAsean = await agr('MoU', null, P.asean, 'DEMO/MoU/107', 'MoU Keanggotaan Jaringan Universitas Contoh Asia (contoh)', 'Membership MoU, Demo Asian University Network (demo)', 'universitas', null, null, D(5, 1, y - 1), D(5, 1, y + 3));
  await agr('MoU', null, P.globalsys, 'DEMO/MoU/108', 'MoU Kolaborasi Teknologi dengan Global Demo Systems (contoh, dalam proses)', 'Technology Collaboration MoU with Global Demo Systems (demo, in process)', 'universitas', null, null, null, null, 'proses', { pub: false });
  await agr('MoU', null, P.energi, 'DEMO/MoU/109', 'MoU Riset Energi dengan PT Contoh Energi Hijau (contoh, kedaluwarsa)', 'Energy Research MoU with Demo Green Energy (demo, expired)', 'universitas', null, null, D(1, 1, y - 5), D(1, 1, y - 1));

  // ---------- Kegiatan realisasi
  const act = (cat, type, title, titleEn, slug, agrId, partnerId, fac, prodi, start, end, status, n, loc) => ins(
    `INSERT INTO activities(category,type,title,title_en,slug,agreement_id,partner_id,faculty_id,study_program_id,start_date,end_date,status,participants,location,description,description_en,is_public)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'<p>Kegiatan contoh yang terhubung ke dokumen kerjasama dasarnya.</p>','<p>Example activity linked to its basis agreement.</p>',true)`,
    [cat, type, title, titleEn, slug, agrId, partnerId, fac, prodi, start, end, status, n, loc]);
  const A = {};
  A.riset = await act('penelitian', 'Joint Research', 'Riset Bersama Energi Terbarukan (contoh)', 'Joint Renewable Energy Research (demo)', 'demo-riset-energi', pHarb, P.harbourview, fa, pa, D(6, 1, y - 1), null, 'berjalan', 8, 'Kampus & daring');
  await act('penelitian', 'Publikasi Bersama', 'Artikel Jurnal Bersama Energi (contoh)', 'Joint Journal Article on Energy (demo)', 'demo-publikasi-energi', pHarb, P.harbourview, fa, pa, D(2, 10), D(2, 10), 'selesai', 5, 'Daring');
  A.summer = await act('pendidikan', 'Double Degree', 'Summer Course Sakura (contoh)', 'Sakura Summer Course (demo)', 'demo-summer-sakura', iSak, P.sakura, fb, pb, D(7, 20), D(8, 20), 'rencana', 15, 'Kampus mitra (contoh)');
  A.vp = await act('pendidikan', 'Visiting Professor', 'Kunjungan Profesor Tamu (contoh)', 'Visiting Professor Residency (demo)', 'demo-visiting-professor', aSak, P.sakura, fb, null, D(3, 5), D(3, 20), 'selesai', 60, 'Aula (contoh)');
  A.kkn = await act('pkm', 'KKN Internasional', 'KKN Tematik Desa Contoh (contoh)', 'Thematic Community Service, Demo Village (demo)', 'demo-kkn-tematik', pKal, P.kalimantan, fc, pc, D(7, 1), D(8, 15), 'berjalan', 40, 'Desa Contoh');
  A.magang = await act('pendidikan', 'Pendidikan Lainnya', 'Magang Semester di Mitra Industri (contoh)', 'Semester Industry Internship (demo)', 'demo-magang-agro', pAgro, P.agro, fb, pb, D(8, 15), D(12, 15), 'berjalan', 12, 'Bogor (contoh)');
  await act('pkm', 'Pelatihan Bersama', 'Pelatihan Pengelolaan Sampah (contoh)', 'Waste Management Training (demo)', 'demo-pelatihan-sampah', mDinas, P.dinas, null, null, D(5, 12), D(5, 14), 'selesai', 80, 'Balai Warga (contoh)');
  await act('penelitian', 'Hibah Internasional', 'Hibah Riset Jaringan Asia (contoh)', 'Asian Network Research Grant (demo)', 'demo-hibah-asia', mAsean, P.asean, null, null, D(9, 1), null, 'rencana', 4, 'Daring');

  // ---------- Mobilitas (statistik beranda)
  const mob = [];
  [[y - 3, 6, 2, 3, 1], [y - 2, 9, 4, 4, 2], [y - 1, 14, 7, 6, 3], [y, 18, 10, 8, 4]].forEach(([yr, om, im, od, id]) => {
    mob.push([yr, 'outbound', 'mahasiswa', om, P.sakura], [yr, 'inbound', 'mahasiswa', im, P.harbourview], [yr, 'outbound', 'dosen', od, P.atlantic], [yr, 'inbound', 'dosen', id, P.asean]);
  });
  for (const [yr, dir, pt, n, pid] of mob) await db.query(`INSERT INTO mobility_records(year,direction,participant_type,count,partner_id,note) VALUES ($1,$2,$3,$4,$5,'demo')`, [yr, dir, pt, n, pid]);

  // ---------- Program mobilitas
  const prog = (dir, type, title, titleEn, slug, sum, sumEn, partner, country, deadlineDays, quota, open, status, img) => db.query(
    `INSERT INTO programs(direction,type,title,title_en,slug,summary,summary_en,body,body_en,requirements,requirements_en,partner_id,country,deadline,quota,open_call,status,link_url,image)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'<p>Uraian program contoh: tujuan, jadwal, biaya, dan tahapan seleksi.</p>','<p>Sample program description: goals, schedule, costs and selection stages.</p>','<ul><li>Mahasiswa aktif (contoh)</li><li>IPK minimal 3,00 (contoh)</li><li>Surat rekomendasi prodi</li></ul>','<ul><li>Active student (demo)</li><li>Minimum GPA 3.00 (demo)</li><li>Program recommendation letter</li></ul>',$8,$9,CASE WHEN $10::int IS NULL THEN NULL ELSE CURRENT_DATE + $10::int END,$11,$12,$13,'https://example.org/',$14)`,
    [dir, type, title, titleEn, slug, sum, sumEn, partner, country, deadlineDays, quota, open, status, img]);
  await prog('outbound', 'magang_internasional', 'Magang Internasional Teknologi (contoh)', 'International Technology Internship (demo)', 'demo-magang-internasional', 'Magang tiga bulan di perusahaan mitra luar negeri.', 'Three-month internship at an overseas partner company.', P.globalsys, 'Singapura', 45, 5, true, 'buka', '/img/demo/foto-6.jpg');
  await prog('outbound', 'program_jangka_pendek', 'Summer Course di Jepang (contoh)', 'Summer Course in Japan (demo)', 'demo-summer-jepang', 'Kursus musim panas selama empat minggu.', 'Four-week summer course.', P.sakura, 'Jepang', 90, 15, true, 'buka', '/img/demo/foto-4.jpg');
  await prog('outbound', 'double_degree', 'Double Degree dengan Harbourview (contoh)', 'Double Degree with Harbourview (demo)', 'demo-double-degree', 'Program gelar ganda S1–S2 (contoh).', 'Sample dual-degree programme.', P.harbourview, 'Australia', 120, 3, false, 'segera', '/img/demo/foto-2.jpg');
  await prog('outbound', 'mobilitas_dosen', 'Mobilitas Dosen Riset (contoh)', 'Staff Research Mobility (demo)', 'demo-mobilitas-dosen', 'Kunjungan riset dosen ke universitas mitra.', 'Research visit for lecturers at partner universities.', P.atlantic, 'Amerika Serikat', 30, 4, true, 'buka', null);
  await prog('inbound', 'full_degree', 'Penerimaan Mahasiswa Internasional S1 (contoh)', 'International Undergraduate Admission (demo)', 'demo-full-degree', 'Pendaftaran mahasiswa internasional penuh waktu.', 'Full-time admission for international students.', null, null, 150, 40, true, 'buka', '/img/demo/foto-1.jpg');
  await prog('inbound', 'exchange_visiting', 'Exchange & Visiting Students (contoh)', 'Exchange & Visiting Students (demo)', 'demo-visiting-students', 'Satu semester sebagai mahasiswa tamu.', 'One semester as a visiting student.', P.w1, 'Malaysia', 75, 20, true, 'buka', '/img/demo/foto-3.jpg');
  await prog('inbound', 'short_program', 'Program BIPA & Budaya (contoh)', 'Indonesian Language & Culture Programme (demo)', 'demo-bipa', 'Belajar bahasa Indonesia dan budaya selama dua minggu.', 'Two-week Indonesian language and culture programme.', null, null, 60, 30, true, 'buka', '/img/demo/foto-5.jpg');
  await prog('inbound', 'research_fellowship', 'Research Fellowship (contoh)', 'Research Fellowship (demo)', 'demo-fellowship', 'Fellowship riset untuk peneliti tamu.', 'Fellowship for visiting researchers.', P.alnour, 'Mesir', -10, 2, false, 'tutup', null);

  // ---------- Layanan & panduan
  const svc = (section, title, titleEn, slug, sum, sumEn, provider, deadlineDays, img = null) => db.query(
    `INSERT INTO service_items(section,title,title_en,slug,summary,summary_en,body,body_en,provider,deadline,link_url,image)
     VALUES ($1,$2,$3,$4,$5,$6,'<p>Isi contoh. Ganti dengan informasi resmi yang berlaku.</p><ul><li>Langkah satu</li><li>Langkah dua</li><li>Langkah tiga</li></ul>','<p>Sample content. Replace with official, current information.</p><ul><li>Step one</li><li>Step two</li><li>Step three</li></ul>',$7,CASE WHEN $8::int IS NULL THEN NULL ELSE CURRENT_DATE + $8::int END,'https://example.org/',$9)`,
    [section, title, titleEn, slug, sum, sumEn, provider, deadlineDays, img]);
  await svc('visa', 'Perpanjangan Izin Tinggal Pelajar (contoh)', 'Student Stay Permit Extension (demo)', 'demo-visa-perpanjangan', 'Alur perpanjangan izin tinggal (contoh).', 'Stay permit extension flow (demo).', null, null);
  await svc('hidup', 'Akomodasi & Transportasi di Sekitar Kampus (contoh)', 'Accommodation & Transport Near Campus (demo)', 'demo-akomodasi', 'Pilihan tempat tinggal dan transportasi (contoh).', 'Housing and transport options (demo).', null, null);
  await svc('hidup', 'Kesehatan, Keamanan & Kontak Darurat (contoh)', 'Health, Safety & Emergency Contacts (demo)', 'demo-kesehatan', 'Informasi penting selama tinggal (contoh).', 'Important information during your stay (demo).', null, null);
  await svc('buddy', 'Program Buddy Mahasiswa (contoh)', 'Student Buddy Programme (demo)', 'demo-buddy', 'Mahasiswa lokal mendampingi mahasiswa asing (contoh).', 'Local students accompany international students (demo).', 'INCO', 30);
  await svc('beasiswa_eksternal', 'Beasiswa Pemerintah Contoh (contoh)', 'Demo Government Scholarship (demo)', 'demo-beasiswa-pemerintah', 'Beasiswa studi lanjut (contoh).', 'Scholarship for further study (demo).', 'Lembaga Contoh', 80);
  await svc('beasiswa_eksternal', 'Beasiswa Pertukaran Asia (contoh)', 'Asian Exchange Scholarship (demo)', 'demo-beasiswa-asia', 'Dukungan biaya pertukaran (contoh).', 'Exchange cost support (demo).', 'Jaringan Contoh', 55);
  await svc('hibah_internal', 'Hibah Kerjasama Internasional Internal (contoh)', 'Internal International Collaboration Grant (demo)', 'demo-hibah-internal', 'Pendanaan awal kerjasama (contoh).', 'Seed funding for collaboration (demo).', 'LPPM (contoh)', 40);
  await svc('bahasa', 'Kelas Persiapan Bahasa Inggris (contoh)', 'English Preparation Class (demo)', 'demo-kelas-inggris', 'Persiapan IELTS/TOEFL (contoh).', 'IELTS/TOEFL preparation (demo).', 'Pusat Bahasa (contoh)', 20);
  await svc('bahasa', 'Orientasi Budaya Lintas Negara (contoh)', 'Cross-Cultural Orientation (demo)', 'demo-orientasi-budaya', 'Persiapan budaya sebelum berangkat (contoh).', 'Cultural readiness before departure (demo).', null, null);

  // ---------- Berita & agenda
  const news = (kind, title, titleEn, slug, ex, exEn, days, img, featured = false) => db.query(
    `INSERT INTO news(kind,title,title_en,slug,excerpt,excerpt_en,body,body_en,status,published_at,featured,image)
     VALUES ($1,$2,$3,$4,$5,$6,'<p>Isi berita contoh. Paragraf kedua menjelaskan latar belakang kerjasama dan manfaatnya.</p><p>Paragraf ketiga memuat langkah selanjutnya.</p>','<p>Sample news body. The second paragraph describes the background and benefits.</p><p>The third paragraph lists next steps.</p>','terbit', now() - ($7 || ' days')::interval,$8,$9)`,
    [kind, title, titleEn, slug, ex, exEn, String(days), featured, img]);
  await news('berita', 'Delegasi Harbourview Kunjungi Kampus (contoh)', 'Harbourview Delegation Visits Campus (demo)', 'demo-kunjungan-harbourview', 'Kunjungan pembahasan riset bersama (contoh).', 'Visit to discuss joint research (demo).', 5, '/img/demo/berita-1.jpg', true);
  await news('siaran_pers', 'UIKA Bergabung dengan Jaringan Universitas Asia (contoh)', 'University Joins Asian Network (demo)', 'demo-gabung-jaringan', 'Siaran pers keanggotaan jaringan (contoh).', 'Press release on network membership (demo).', 12, '/img/demo/berita-2.jpg');
  await news('pengumuman', 'Pendaftaran Summer Course Dibuka (contoh)', 'Summer Course Registration Open (demo)', 'demo-pendaftaran-summer', 'Pendaftaran dibuka sampai batas waktu yang ditentukan (contoh).', 'Registration is open until the deadline (demo).', 3, '/img/demo/berita-3.jpg');
  await news('kisah_sukses', 'Kisah Mahasiswa Pertukaran ke Jepang (contoh)', 'Exchange Student Story from Japan (demo)', 'demo-kisah-jepang', 'Cerita pengalaman mahasiswa pertukaran (contoh).', 'An exchange student shares their experience (demo).', 25, '/img/demo/foto-4.jpg');
  await news('berita', 'Pelatihan Pengelolaan Sampah dengan Dinas Contoh (contoh)', 'Waste Management Training with Demo Office (demo)', 'demo-pelatihan-berita', 'Pelatihan bersama masyarakat (contoh).', 'Joint training for the community (demo).', 40, '/img/demo/foto-6.jpg');
  await news('berita', 'Draf: Rencana Kunjungan Mitra (contoh)', 'Draft: Partner Visit Plan (demo)', 'demo-draf-berita', 'Contoh berita berstatus draft (tidak tampil di publik).', 'Draft-status sample (hidden from public).', 1, null);
  await db.query(`UPDATE news SET status='draft' WHERE slug='demo-draf-berita'`);

  const ev = (title, titleEn, slug, type, days, hours, loc, img) => db.query(
    `INSERT INTO events(title,title_en,slug,event_type,start_at,end_at,location,description,description_en,image,link_url)
     VALUES ($1,$2,$3,$4, now() + ($5 || ' days')::interval, now() + ($5 || ' days')::interval + ($6 || ' hours')::interval,$7,'Agenda contoh dengan uraian singkat acara.','Sample event with a short description.',$8,'https://example.org/')`,
    [title, titleEn, slug, type, String(days), String(hours), loc, img]);
  await ev('Scholarship Fair (contoh)', 'Scholarship Fair (demo)', 'demo-scholarship-fair', 'scholarship_fair', 21, 6, 'Aula Utama (contoh)', '/img/demo/foto-3.jpg');
  await ev('International Day (contoh)', 'International Day (demo)', 'demo-international-day', 'international_day', 45, 8, 'Lapangan Kampus (contoh)', '/img/demo/foto-5.jpg');
  await ev('Webinar Riset Kolaboratif (contoh)', 'Collaborative Research Webinar (demo)', 'demo-webinar-riset', 'lainnya', 7, 2, 'Daring', null);
  await ev('Info Session Summer Course (contoh)', 'Summer Course Info Session (demo)', 'demo-info-summer', 'info_session', 10, 2, 'Ruang Rapat INCO (contoh)', null);
  await ev('Penyambutan Delegasi (contoh, sudah lewat)', 'Delegation Welcome (demo, past)', 'demo-penyambutan', 'lainnya', -20, 3, 'Aula (contoh)', '/img/demo/foto-1.jpg');

  // ---------- Galeri
  const gal = (cat, title, titleEn, cap, capEn, file, act) => db.query(`INSERT INTO gallery(kind,category,title,title_en,caption,caption_en,file,activity_id) VALUES ('foto',$1,$2,$3,$4,$5,$6,$7)`, [cat, title, titleEn, cap, capEn, file, act]);
  await gal('kegiatan', 'Kuliah Tamu (Contoh)', 'Guest Lecture (Demo)', 'Suasana kuliah tamu.', 'Guest lecture session.', '/img/demo/foto-1.jpg', A.vp);
  await gal('kegiatan', 'Pertukaran Mahasiswa (Contoh)', 'Student Exchange (Demo)', 'Mahasiswa pertukaran di kampus mitra.', 'Exchange students at the partner campus.', '/img/demo/foto-2.jpg', A.summer);
  await gal('kegiatan', 'Penandatanganan MoU (Contoh)', 'MoU Signing (Demo)', 'Seremoni penandatanganan.', 'Signing ceremony.', '/img/demo/foto-3.jpg', null);
  await gal('kegiatan', 'Pelatihan Bersama (Contoh)', 'Joint Training (Demo)', 'Pelatihan untuk masyarakat.', 'Training for the community.', '/img/demo/foto-4.jpg', null);
  await gal('kegiatan', 'International Day (Contoh)', 'International Day (Demo)', 'Pentas budaya.', 'Cultural showcase.', '/img/demo/foto-5.jpg', null);
  await gal('kegiatan', 'Kunjungan Mitra (Contoh)', 'Partner Visit (Demo)', 'Kunjungan delegasi.', 'Delegation visit.', '/img/demo/foto-6.jpg', A.kkn);
  await gal('testimoni', 'Testimoni Mahasiswa A (Contoh)', 'Student Testimonial A (Demo)', '“Pengalaman yang mengubah cara pandang saya.” — mahasiswa fiktif', '“An experience that changed my outlook.” — fictional student', '/img/demo/tim-1.jpg', null);
  await gal('testimoni', 'Testimoni Dosen B (Contoh)', 'Lecturer Testimonial B (Demo)', '“Kolaborasi riset berjalan lancar.” — dosen fiktif', '“The research collaboration went smoothly.” — fictional lecturer', '/img/demo/tim-1.jpg', null);

  // ---------- Pusat unduhan
  const dl = (cat, title, titleEn, file, yr, tpl = null) => db.query(`INSERT INTO downloads(category,title,title_en,description,description_en,file,year,template_type) VALUES ($1,$2,$3,'Dokumen contoh.','Sample document.',$4,$5,$6)`, [cat, title, titleEn, file, yr, tpl]);
  await dl('regulasi', 'Kebijakan Kerjasama (Contoh)', 'Cooperation Policy (Demo)', '/files/demo/kebijakan-kerjasama-contoh.pdf', y);
  await dl('sop', 'SOP Pengajuan Kerjasama (Contoh)', 'Cooperation Proposal SOP (Demo)', '/files/demo/sop-pengajuan-kerjasama-contoh.pdf', y);
  await dl('landasan_hukum', 'Daftar Landasan Hukum (Contoh)', 'List of Legal Bases (Demo)', '/files/demo/landasan-hukum-contoh.pdf', y);
  await dl('laporan', `Laporan Kinerja ${y - 1} (Contoh)`, `Performance Report ${y - 1} (Demo)`, '/files/demo/laporan-kinerja-contoh.pdf', y - 1);
  await dl('brosur', 'Brosur Program Pertukaran (Contoh)', 'Exchange Programme Brochure (Demo)', '/files/demo/brosur-program-contoh.pdf', y);
  await dl('factsheet', 'Factsheet Universitas (Contoh)', 'University Factsheet (Demo)', '/files/demo/factsheet-universitas-contoh.pdf', y);
  await dl('panduan', 'Panduan Pengajuan Kerjasama (Contoh)', 'Cooperation Proposal Guide (Demo)', '/files/demo/panduan-pengajuan-contoh.pdf', y);
  for (const t of ['MoU', 'MoA', 'PKS', 'IA']) await dl('template', `Template ${t} (Contoh)`, `${t} Template (Demo)`, `/files/demo/template-${t.toLowerCase()}-contoh.docx`, y, t);

  // ---------- Struktur organisasi (nama fiktif)
  const org = (div, name, pos, posEn, order) => db.query(`INSERT INTO org_members(division,name,position,position_en,photo,email,sort_order) VALUES ($1,$2,$3,$4,'/img/demo/tim-1.jpg','contoh@example.org',$5)`, [div, name, pos, posEn, order]);
  await org('pimpinan', 'Dr. Contoh Pimpinan Satu (Contoh)', 'Kepala INCO', 'Head of INCO', 1);
  await org('pimpinan', 'Contoh Pimpinan Dua, M.Sc. (Contoh)', 'Sekretaris', 'Secretary', 2);
  await org('internasional', 'Contoh Staf Internasional A (Contoh)', 'Koordinator Kerjasama Internasional', 'International Cooperation Coordinator', 1);
  await org('internasional', 'Contoh Staf Internasional B (Contoh)', 'Staf Kemitraan Asia–Pasifik', 'Asia–Pacific Partnerships Officer', 2);
  await org('nasional', 'Contoh Staf Nasional A (Contoh)', 'Koordinator Kerjasama Nasional', 'National Cooperation Coordinator', 1);
  await org('nasional', 'Contoh Staf Nasional B (Contoh)', 'Staf Kemitraan Industri', 'Industry Partnerships Officer', 2);
  await org('mobilitas', 'Contoh Staf Mobilitas A (Contoh)', 'Koordinator Mobilitas', 'Mobility Coordinator', 1);
  await org('mobilitas', 'Contoh Staf Mobilitas B (Contoh)', 'Layanan Mahasiswa Asing', 'International Student Services', 2);

  // ---------- Capaian, hero, halaman, pengaturan
  const ach = (label, labelEn, value, note, noteEn, yr, o) => db.query(`INSERT INTO achievements(label,label_en,value,note,note_en,year,sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [label, labelEn, value, note, noteEn, yr, o]);
  await ach('Negara mitra', 'Partner countries', '9', 'Jumlah negara mitra (contoh)', 'Number of partner countries (demo)', y, 1);
  await ach('Penghargaan kerjasama', 'Cooperation award', 'Terbaik 2', 'Penghargaan fiktif untuk contoh tampilan (contoh)', 'Fictional award for display purposes (demo)', y - 1, 2);
  await ach('Publikasi bersama', 'Joint publications', '14', 'Artikel terindeks bersama mitra (contoh)', 'Articles co-authored with partners (demo)', y, 3);
  await ach('Mahasiswa dikirim', 'Students sent abroad', '48', 'Total 4 tahun terakhir (contoh)', 'Total over the last 4 years (demo)', y, 4);

  const hero = (t, tEn, s, sEn, img, order) => db.query(`INSERT INTO hero_slides(title,title_en,subtitle,subtitle_en,image,cta_label,cta_label_en,cta_url,cta2_label,cta2_label_en,cta2_url,sort_order)
    VALUES ($1,$2,$3,$4,$5,'Lihat Mitra','View Partners','/mitra','Ajukan Kerjasama','Propose Collaboration','/kerjasama/ajukan',$6)`, [t, tEn, s, sEn, img, order]);
  await hero('Jejaring Global untuk Kemajuan Bersama', 'Global Network for Shared Progress', 'Kerjasama dengan perguruan tinggi, industri, dan lembaga di berbagai negara. (contoh)', 'Partnerships with universities, industry and institutions around the world. (demo)', '/img/demo/hero-1.jpg', 2);
  await hero('Kolaborasi Nasional yang Berdampak', 'Impactful National Collaboration', 'Dari riset terapan hingga pengabdian masyarakat bersama mitra di seluruh Indonesia. (contoh)', 'From applied research to community service with partners across Indonesia. (demo)', '/img/demo/hero-2.jpg', 3);

  const pageBody = {
    profil: ['<p>INCO (International &amp; National Collaboration Office) mengelola kerjasama internasional dan nasional universitas, mulai dari penjajakan, penyusunan dokumen MoU, MoA, dan PKS/IA, sampai pemantauan pelaksanaan kegiatan.</p><p>Kantor ini melayani fakultas, program studi, dan unit untuk menjalin kemitraan dengan perguruan tinggi, industri, pemerintah, dan lembaga lain. <em>(Teks contoh — ganti dengan profil resmi.)</em></p>', '<p>INCO (International &amp; National Collaboration Office) manages the university\'s international and national partnerships, from initial outreach and drafting MoUs, MoAs and PKS/IAs through to monitoring implementation.</p><p>The office supports faculties, study programmes and units in building partnerships with universities, industry, government and other institutions. <em>(Sample text — replace with the official profile.)</em></p>'],
    'visi-misi': ['<h2>Visi</h2><p>Menjadi pusat kerjasama yang andal dan berdampak bagi universitas. <em>(contoh)</em></p><h2>Misi</h2><ul><li>Memperluas jejaring mitra internasional dan nasional.</li><li>Menjamin tata kelola dokumen kerjasama yang tertib dan terhubung.</li><li>Mendorong mobilitas mahasiswa dan dosen.</li></ul><h2>Sasaran Mutu</h2><ul><li>Seluruh dokumen kerjasama tercatat dan terpantau.</li><li>Setiap PKS/IA memiliki laporan realisasi.</li></ul>', '<h2>Vision</h2><p>To be a reliable, high-impact cooperation hub for the university. <em>(sample)</em></p><h2>Mission</h2><ul><li>Expand the international and national partner network.</li><li>Ensure orderly, linked management of cooperation documents.</li><li>Promote student and staff mobility.</li></ul><h2>Quality Targets</h2><ul><li>All cooperation documents are recorded and monitored.</li><li>Every PKS/IA has an implementation report.</li></ul>'],
    kebijakan: ['<p>Kebijakan, regulasi, SOP, dan landasan hukum kerjasama universitas tersedia pada daftar dokumen di bawah. <em>(Teks contoh.)</em></p><p>Alur umum: penjajakan → MoU → MoA → PKS/IA → pelaksanaan dan pelaporan.</p>', '<p>The university\'s cooperation policies, regulations, SOPs and legal bases are listed below. <em>(Sample text.)</em></p><p>General flow: outreach → MoU → MoA → PKS/IA → implementation and reporting.</p>'],
    laporan: ['<p>Laporan kinerja dan capaian tahunan INCO tersedia untuk diunduh. <em>(Teks contoh.)</em></p>', '<p>INCO\'s annual performance and achievement reports are available for download. <em>(Sample text.)</em></p>'],
  };
  for (const [slug, [id, en]] of Object.entries(pageBody)) {
    await db.query(`UPDATE pages SET body=$2, body_en=$3, i18n_auto='{}'::jsonb WHERE slug=$1 AND (body LIKE '%…%' OR body LIKE '%Teks awal%')`, [slug, id, en]);
  }
  const setting = async (k, v) => db.query(`INSERT INTO settings(key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2 WHERE settings.value IS NULL OR settings.value=''`, [k, v]);
  await setting('home_intro', 'Pantau jejaring kerjasama, dokumen MoU–MoA–PKS/IA, dan realisasi kegiatan secara terbuka. (contoh)');
  await setting('home_intro_en', 'Explore our partnership network, MoU–MoA–PKS/IA documents and implemented activities openly. (sample)');
  await setting('footer_about', 'INCO melayani kerjasama internasional dan nasional universitas. (contoh)');
  await setting('footer_about_en', 'INCO supports the university\'s international and national partnerships. (sample)');
  await setting('meta_description', 'Database kerjasama internasional dan nasional universitas: mitra, dokumen, program mobilitas, dan layanan. (contoh)');
  await setting('meta_description_en', 'Database of the university\'s international and national partnerships: partners, documents, mobility programmes and services. (sample)');
  for (const [k, v] of [['instagram', 'https://www.instagram.com/'], ['linkedin', 'https://www.linkedin.com/'], ['youtube', 'https://www.youtube.com/'], ['facebook', 'https://www.facebook.com/']]) await setting(k, v);
  console.log('Data contoh tambahan dibuat.');
};
