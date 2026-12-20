// Definisi semua konten yang bisa dikelola lewat admin. Satu definisi = daftar, formulir, validasi, dan penyimpanan.
// field.tr = true  -> punya pasangan kolom <nama>_en (diisi salah satu, sisanya diterjemahkan otomatis)
const L = require('../lib/labels');

const opt = (obj) => Object.entries(obj).map(([v, l]) => [v, typeof l === 'string' ? l : l.label || l.long]);
const list = (arr) => arr.map((v) => [v, v]);
const yesNo = [['true', 'Ya'], ['false', 'Tidak']];

const ADMIN = ['superadmin', 'editor'];
const ALL = ['superadmin', 'editor', 'unit'];

const text = (name, label, x = {}) => ({ name, label, type: 'text', ...x });
const trText = (name, label, x = {}) => text(name, label, { tr: true, ...x });
const rich = (name, label, x = {}) => ({ name, label, type: 'richtext', tr: true, ...x });
const area = (name, label, x = {}) => ({ name, label, type: 'textarea', tr: true, rows: 3, ...x });
const sel = (name, label, options, x = {}) => ({ name, label, type: 'select', options, ...x });
const date = (name, label, x = {}) => ({ name, label, type: 'date', ...x });
const check = (name, label, x = {}) => ({ name, label, type: 'checkbox', ...x });
const num = (name, label, x = {}) => ({ name, label, type: 'number', ...x });
const img = (name, label, x = {}) => ({ name, label, type: 'image', ...x });
const file = (name, label, x = {}) => ({ name, label, type: 'file', ...x });
const rel = (name, label, table, labelCol, x = {}) => ({ name, label, type: 'rel', rel: { table, label: labelCol, orderBy: x.orderBy || labelCol }, ...x });
const url = (name, label, x = {}) => text(name, label, { type: 'url', ...x });
const sortField = () => num('sort_order', 'Urutan tampil', { default: 0, help: 'Angka kecil tampil lebih dulu.' });
const activeField = () => check('active', 'Tampilkan di website', { default: true });

const allTypesOptions = Object.entries(L.ACTIVITY_TYPES).flatMap(([cat, arr]) => arr.map((t) => [t, t, cat]));

const resources = [
  // ===================== DOKUMEN & KEGIATAN =====================
  {
    key: 'agreements', table: 'agreements', from: 'v_agreements t', title: 'Dokumen Kerjasama', singular: 'Dokumen Kerjasama',
    group: 'Dokumen & Kegiatan', roles: ALL, scope: 'faculty', orderBy: 't.created_at DESC, t.id DESC',
    search: ['t.title', 't.number', 't.partner_name', 't.scope'],
    filters: [
      { name: 'doc_type', label: 'Jenis', options: opt(Object.fromEntries(Object.keys(L.DOC_TYPES).map((k) => [k, k]))) },
      { name: 'eff_status', label: 'Status', options: opt(L.AGREEMENT_STATUS) },
      { name: 'level', label: 'Tingkat', options: opt(L.AGREEMENT_LEVELS) },
    ],
    list: [
      { name: 'doc_type', label: 'Jenis', type: 'doctype' },
      { name: 'title', label: 'Nomor / Judul', type: 'agreement' },
      { name: 'partner_name', label: 'Mitra' },
      { name: 'faculty_name', label: 'Unit', type: 'unit' },
      { name: 'end_date', label: 'Masa berlaku', type: 'period' },
      { name: 'eff_status', label: 'Status', type: 'status' },
    ],
    fields: [
      { section: 'Identitas dokumen' },
      sel('doc_type', 'Jenis dokumen', opt(Object.fromEntries(Object.entries(L.DOC_TYPES).map(([k, v]) => [k, `${k} — ${v.long}`]))), { required: true, col: 'half', default: 'MoU' }),
      rel('partner_id', 'Mitra', 'partners', 'name', { required: true, col: 'half' }),
      { name: 'parent_id', label: 'Dokumen induk (rantai dokumen)', type: 'parent', col: 'full',
        help: 'MoA berinduk pada MoU. PKS/IA berinduk pada MoA (atau langsung MoU). Pilihan otomatis disaring menurut jenis dokumen dan mitra.' },
      text('number', 'Nomor dokumen', { col: 'half' }),
      trText('title', 'Judul / tentang', { required: true, col: 'full' }),
      { section: 'Tingkat & unit pelaksana' },
      sel('level', 'Tingkat', opt(L.AGREEMENT_LEVELS), { required: true, col: 'third', default: 'universitas' }),
      rel('faculty_id', 'Fakultas', 'faculties', 'name', { col: 'third', hideForUnit: true, orderBy: 'sort_order, name', blank: '— Seluruh universitas —' }),
      { ...rel('study_program_id', 'Program studi', 'study_programs', 'name', { col: 'third', orderBy: 'name', blank: '— Tidak spesifik —' }), dependsOn: { field: 'faculty_id', attr: 'faculty' } },
      text('unit_name', 'Unit / lembaga lain (bila bukan fakultas/prodi)', { col: 'full' }),
      { section: 'Masa berlaku & status' },
      date('signed_date', 'Tanggal penandatanganan', { col: 'third' }),
      date('start_date', 'Mulai berlaku', { col: 'third' }),
      date('end_date', 'Berakhir', { col: 'third', help: 'Kosongkan bila tanpa batas waktu.' }),
      sel('status', 'Status', [['draft', 'Draft'], ['proses', 'Dalam proses'], ['aktif', 'Aktif'], ['dibatalkan', 'Dibatalkan']], { required: true, col: 'half', default: 'aktif',
        help: 'Status “Kedaluwarsa” dihitung otomatis dari tanggal berakhir.' }),
      check('is_public', 'Tampilkan di repositori publik', { col: 'half', default: true }),
      { section: 'Isi' },
      area('scope', 'Ruang lingkup (ringkas)', { col: 'full', rows: 2 }),
      rich('description', 'Deskripsi'),
      num('budget_amount', 'Anggaran (khusus PKS/IA)', { col: 'half', step: '0.01', min: 0 }),
      text('budget_currency', 'Mata uang', { col: 'half', default: 'IDR' }),
      text('pic_name', 'Penanggung jawab (PIC)', { col: 'half' }),
      text('pic_email', 'Email PIC', { col: 'half', type: 'email' }),
      file('file', 'Berkas dokumen (PDF)', { col: 'full' }),
    ],
  },
  {
    key: 'activities', table: 'activities',
    from: 'activities t LEFT JOIN partners p ON p.id=t.partner_id LEFT JOIN agreements a ON a.id=t.agreement_id',
    select: 't.*, p.name AS partner_name, a.doc_type AS agr_type, a.number AS agr_number, a.title AS agr_title',
    title: 'Realisasi Kegiatan', singular: 'Kegiatan', group: 'Dokumen & Kegiatan', roles: ALL, scope: 'faculty',
    orderBy: 'COALESCE(t.start_date, t.created_at::date) DESC, t.id DESC', search: ['t.title', 't.type', 'p.name'],
    filters: [{ name: 'category', label: 'Kategori', options: opt(L.ACTIVITY_CATEGORIES) }, { name: 'status', label: 'Status', options: opt(L.ACTIVITY_STATUS) }],
    list: [
      { name: 'category', label: 'Kategori', type: 'label', group: 'ACTIVITY_CATEGORIES' },
      { name: 'title', label: 'Kegiatan', type: 'activity' },
      { name: 'partner_name', label: 'Mitra' },
      { name: 'agr_type', label: 'Dasar kerjasama', type: 'basis' },
      { name: 'start_date', label: 'Tanggal', type: 'date' },
      { name: 'status', label: 'Status', type: 'label', group: 'ACTIVITY_STATUS' },
    ],
    fields: [
      { section: 'Dasar kerjasama' },
      { name: 'agreement_id', label: 'Dasar kerjasama (PKS / IA / MoA / MoU)', type: 'agreementPicker', col: 'full',
        help: 'Pilih dokumen yang menjadi dasar kegiatan ini, idealnya PKS atau IA. Mitra dan unit akan terisi otomatis.' },
      rel('partner_id', 'Mitra', 'partners', 'name', { col: 'half', blank: '— Ikuti dokumen dasar —' }),
      { section: 'Kegiatan' },
      sel('category', 'Kategori', opt(L.ACTIVITY_CATEGORIES), { required: true, col: 'half', default: 'pendidikan' }),
      { name: 'type', label: 'Jenis kegiatan', type: 'select', options: allTypesOptions, required: true, col: 'half', dependsOnCategory: true },
      trText('title', 'Judul kegiatan', { required: true, col: 'full' }),
      { name: 'slug', label: 'Slug URL', type: 'slug', from: 'title', col: 'full' },
      rel('faculty_id', 'Fakultas', 'faculties', 'name', { col: 'half', hideForUnit: true, orderBy: 'sort_order, name', blank: '— Tidak spesifik —' }),
      { ...rel('study_program_id', 'Program studi', 'study_programs', 'name', { col: 'half', orderBy: 'name', blank: '— Tidak spesifik —' }), dependsOn: { field: 'faculty_id', attr: 'faculty' } },
      date('start_date', 'Mulai', { col: 'third' }), date('end_date', 'Selesai', { col: 'third' }),
      sel('status', 'Status', opt(L.ACTIVITY_STATUS), { col: 'third', default: 'selesai' }),
      text('location', 'Lokasi', { col: 'half' }),
      num('participants', 'Jumlah peserta', { col: 'half', min: 0 }),
      area('output', 'Luaran (publikasi, sertifikat, laporan, dll.)', { rows: 2 }),
      rich('description', 'Deskripsi'),
      img('image', 'Foto kegiatan'),
      check('is_public', 'Tampilkan di website publik', { default: true }),
    ],
  },
  {
    key: 'mobility', table: 'mobility_records', from: 'mobility_records t LEFT JOIN partners p ON p.id=t.partner_id',
    select: 't.*, p.name AS partner_name', title: 'Data Mobilitas (Statistik)', singular: 'Data Mobilitas', group: 'Dokumen & Kegiatan',
    roles: ADMIN, orderBy: 't.year DESC, t.id DESC', search: ['p.name', 't.note'],
    filters: [{ name: 'direction', label: 'Arah', options: opt(L.DIRECTIONS) }, { name: 'participant_type', label: 'Peserta', options: opt(L.PARTICIPANT_TYPES) }],
    list: [
      { name: 'year', label: 'Tahun' }, { name: 'direction', label: 'Arah', type: 'label', group: 'DIRECTIONS' },
      { name: 'participant_type', label: 'Peserta', type: 'label', group: 'PARTICIPANT_TYPES' },
      { name: 'count', label: 'Jumlah' }, { name: 'partner_name', label: 'Mitra' },
    ],
    fields: [
      num('year', 'Tahun', { required: true, col: 'third', min: 1990, max: 2100, default: new Date().getFullYear() }),
      sel('direction', 'Arah', opt(L.DIRECTIONS), { required: true, col: 'third' }),
      sel('participant_type', 'Jenis peserta', opt(L.PARTICIPANT_TYPES), { required: true, col: 'third', default: 'mahasiswa' }),
      num('count', 'Jumlah orang', { required: true, min: 0, col: 'third' }),
      rel('partner_id', 'Mitra (opsional)', 'partners', 'name', { col: 'third', blank: '— Tidak spesifik —' }),
      rel('faculty_id', 'Fakultas (opsional)', 'faculties', 'name', { col: 'third', orderBy: 'sort_order, name', blank: '— Tidak spesifik —' }),
      { name: 'agreement_id', label: 'Dasar kerjasama (opsional)', type: 'agreementPicker', col: 'full' },
      text('note', 'Catatan'),
    ],
  },
  // ===================== MITRA =====================
  {
    key: 'partners', table: 'partners', title: 'Mitra Kerjasama', singular: 'Mitra', group: 'Mitra & Program', roles: ADMIN,
    orderBy: 't.name', search: ['t.name', 't.country', 't.city'],
    filters: [{ name: 'category', label: 'Kategori', options: opt(L.PARTNER_CATEGORIES) }, { name: 'active', label: 'Aktif', options: yesNo, bool: true }],
    list: [
      { name: 'logo', label: 'Logo', type: 'image' }, { name: 'name', label: 'Nama' },
      { name: 'category', label: 'Kategori', type: 'label', group: 'PARTNER_CATEGORIES' },
      { name: 'country', label: 'Negara' }, { name: 'featured', label: 'Slider', type: 'bool' }, { name: 'active', label: 'Aktif', type: 'bool' },
    ],
    fields: [
      trText('name', 'Nama mitra', { required: true, col: 'full', help: 'Nama resmi; isi nama Inggris bila ada (mis. University of …).' }),
      { name: 'slug', label: 'Slug URL', type: 'slug', from: 'name', col: 'full' },
      sel('category', 'Kategori mitra', opt(L.PARTNER_CATEGORIES), { required: true, col: 'half' }),
      sel('org_type', 'Jenis institusi', list(L.ORG_TYPES), { col: 'half', blank: '—' }),
      trText('country', 'Negara', { required: true, col: 'third', default: 'Indonesia' }),
      sel('continent', 'Benua', list(L.CONTINENTS), { col: 'third', blank: '—' }),
      text('city', 'Kota', { col: 'third' }),
      text('province', 'Provinsi (mitra nasional)', { col: 'third' }),
      sel('island', 'Pulau (mitra nasional)', list(L.ISLANDS), { col: 'third', blank: '—' }),
      sel('sector', 'Sektor industri', list(L.INDUSTRY_SECTORS), { col: 'third', blank: '—' }),
      num('lat', 'Lintang (latitude)', { col: 'third', step: 'any', min: -90, max: 90, help: 'Untuk titik di peta, mis. -6.5944' }),
      num('lng', 'Bujur (longitude)', { col: 'third', step: 'any', min: -180, max: 180, help: 'Mis. 106.7892' }),
      num('since_year', 'Bermitra sejak (tahun)', { col: 'third', min: 1950, max: 2100 }),
      url('website', 'Website', { col: 'full' }),
      img('logo', 'Logo'),
      area('description', 'Deskripsi singkat', { rows: 4 }),
      check('featured', 'Tampilkan di slider logo beranda'), activeField(),
    ],
  },
  {
    key: 'programs', table: 'programs', from: 'programs t LEFT JOIN partners p ON p.id=t.partner_id', select: 't.*, p.name AS partner_name',
    title: 'Program Mobilitas', singular: 'Program', group: 'Mitra & Program', roles: ADMIN, orderBy: 't.sort_order, t.id DESC',
    search: ['t.title', 't.country', 'p.name'],
    filters: [{ name: 'direction', label: 'Arah', options: opt(L.DIRECTIONS) }, { name: 'type', label: 'Jenis', options: opt(L.PROGRAM_TYPES) }],
    list: [
      { name: 'direction', label: 'Arah', type: 'label', group: 'DIRECTIONS' }, { name: 'title', label: 'Program' },
      { name: 'type', label: 'Jenis', type: 'label', group: 'PROGRAM_TYPES' }, { name: 'partner_name', label: 'Mitra' },
      { name: 'deadline', label: 'Batas', type: 'date' }, { name: 'status', label: 'Status', type: 'label', group: 'PROGRAM_STATUS' },
    ],
    fields: [
      sel('direction', 'Arah', opt(L.DIRECTIONS), { required: true, col: 'half' }),
      { name: 'type', label: 'Jenis program', type: 'select', options: opt(Object.fromEntries(Object.entries(L.PROGRAM_TYPES).map(([k, v]) => [k, `${v.direction === 'outbound' ? 'Outbound' : 'Inbound'} — ${v.label}`]))), required: true, col: 'half' },
      trText('title', 'Nama program', { required: true, col: 'full' }),
      { name: 'slug', label: 'Slug URL', type: 'slug', from: 'title', col: 'full' },
      area('summary', 'Ringkasan', { rows: 3 }),
      rich('body', 'Deskripsi lengkap (skema, konversi SKS, kampus tujuan, dll.)'),
      rich('requirements', 'Persyaratan administrasi'),
      rel('partner_id', 'Mitra', 'partners', 'name', { col: 'half', blank: '— Beberapa / tidak spesifik —' }),
      text('country', 'Negara tujuan/asal', { col: 'half' }),
      { name: 'agreement_id', label: 'Dasar kerjasama', type: 'agreementPicker', col: 'full', help: 'Dokumen kerjasama yang mendasari program ini.' },
      date('deadline', 'Batas pendaftaran', { col: 'third' }), num('quota', 'Kuota', { col: 'third', min: 0 }),
      sel('status', 'Status', opt(L.PROGRAM_STATUS), { col: 'third', default: 'buka' }),
      url('link_url', 'Tautan pendaftaran'), img('image', 'Gambar'),
      check('open_call', 'Tandai sebagai Open Call (sorotan di beranda)'), sortField(), activeField(),
    ],
  },
  // ===================== KONTEN WEBSITE =====================
  {
    key: 'hero', table: 'hero_slides', title: 'Slider Beranda (Hero Banner)', singular: 'Slide', group: 'Konten Website', roles: ADMIN,
    orderBy: 't.sort_order, t.id', search: ['t.title'],
    list: [{ name: 'image', label: 'Gambar', type: 'image' }, { name: 'title', label: 'Judul' }, { name: 'sort_order', label: 'Urutan' }, { name: 'active', label: 'Aktif', type: 'bool' }],
    fields: [
      trText('title', 'Judul besar', { required: true, col: 'full' }),
      trText('subtitle', 'Sub judul', { col: 'full' }),
      img('image', 'Gambar latar (disarankan 1920×800 px)'),
      url('video_url', 'Video profil (YouTube, opsional)'),
      trText('cta_label', 'Tombol 1 — teks', { col: 'half' }), url('cta_url', 'Tombol 1 — tautan', { col: 'half' }),
      trText('cta2_label', 'Tombol 2 — teks', { col: 'half' }), url('cta2_url', 'Tombol 2 — tautan', { col: 'half' }),
      sortField(), activeField(),
    ],
  },
  {
    key: 'pages', table: 'pages', title: 'Halaman Statis (Profil, Visi Misi, dll.)', singular: 'Halaman', group: 'Konten Website', roles: ADMIN,
    orderBy: 't.slug', search: ['t.title', 't.slug'],
    list: [{ name: 'slug', label: 'Kode halaman' }, { name: 'title', label: 'Judul' }, { name: 'updated_at', label: 'Diubah', type: 'date' }],
    noCreate: true, noDelete: true,
    fields: [
      { name: 'slug', label: 'Kode halaman', type: 'text', readonly: true, col: 'half', help: 'Kode tetap; dipakai oleh website.' },
      trText('title', 'Judul', { required: true, col: 'half' }),
      rich('body', 'Isi halaman'),
    ],
  },
  {
    key: 'org', table: 'org_members', title: 'Struktur Organisasi', singular: 'Anggota', group: 'Konten Website', roles: ADMIN,
    orderBy: `array_position(ARRAY['pimpinan','internasional','nasional','mobilitas'], t.division), t.sort_order, t.id`, search: ['t.name', 't.position'],
    filters: [{ name: 'division', label: 'Divisi', options: opt(L.ORG_DIVISIONS) }],
    list: [{ name: 'photo', label: 'Foto', type: 'image' }, { name: 'name', label: 'Nama' }, { name: 'position', label: 'Jabatan' }, { name: 'division', label: 'Divisi', type: 'label', group: 'ORG_DIVISIONS' }, { name: 'active', label: 'Aktif', type: 'bool' }],
    fields: [
      sel('division', 'Divisi', opt(L.ORG_DIVISIONS), { required: true, col: 'half' }),
      text('name', 'Nama (beserta gelar)', { required: true, col: 'half' }),
      trText('position', 'Jabatan', { required: true, col: 'half' }), text('email', 'Email', { col: 'half', type: 'email' }),
      img('photo', 'Foto'), sortField(), activeField(),
    ],
  },
  {
    key: 'achievements', table: 'achievements', title: 'Capaian Kinerja (Infografis)', singular: 'Capaian', group: 'Konten Website', roles: ADMIN,
    orderBy: 't.year DESC NULLS LAST, t.sort_order, t.id', search: ['t.label'],
    list: [{ name: 'label', label: 'Capaian' }, { name: 'value', label: 'Nilai' }, { name: 'year', label: 'Tahun' }, { name: 'active', label: 'Aktif', type: 'bool' }],
    fields: [
      trText('label', 'Label', { required: true, col: 'half' }), text('value', 'Nilai (mis. 120 atau 85%)', { required: true, col: 'half' }),
      trText('note', 'Keterangan', { col: 'half' }), num('year', 'Tahun', { col: 'half' }), sortField(), activeField(),
    ],
  },
  {
    key: 'news', table: 'news', title: 'Berita & Pengumuman', singular: 'Berita', group: 'Konten Website', roles: ADMIN,
    orderBy: 't.published_at DESC', search: ['t.title', 't.excerpt'],
    filters: [{ name: 'kind', label: 'Jenis', options: opt(L.NEWS_KINDS) }, { name: 'status', label: 'Status', options: [['terbit', 'Terbit'], ['draft', 'Draft']] }],
    list: [{ name: 'title', label: 'Judul' }, { name: 'kind', label: 'Jenis', type: 'label', group: 'NEWS_KINDS' }, { name: 'published_at', label: 'Tanggal', type: 'date' }, { name: 'status', label: 'Status', type: 'badge' }],
    fields: [
      sel('kind', 'Jenis', opt(L.NEWS_KINDS), { required: true, col: 'third' }),
      sel('status', 'Status', [['terbit', 'Terbit'], ['draft', 'Draft']], { col: 'third', default: 'terbit' }),
      { name: 'published_at', label: 'Tanggal terbit', type: 'datetime', col: 'third', default: 'now', help: 'Kosongkan untuk memakai waktu sekarang.' },
      trText('title', 'Judul', { required: true, col: 'full' }),
      { name: 'slug', label: 'Slug URL', type: 'slug', from: 'title', col: 'full' },
      area('excerpt', 'Ringkasan', { rows: 3 }),
      rich('body', 'Isi berita'),
      img('image', 'Gambar utama'),
      { name: 'agreement_id', label: 'Terkait dokumen kerjasama (mis. siaran pers penandatanganan MoU)', type: 'agreementPicker', col: 'full' },
      check('featured', 'Sorot di beranda'),
    ],
  },
  {
    key: 'events', table: 'events', title: 'Kalender Agenda', singular: 'Agenda', group: 'Konten Website', roles: ADMIN,
    orderBy: 't.start_at DESC', search: ['t.title', 't.location'],
    filters: [{ name: 'event_type', label: 'Jenis', options: opt(L.EVENT_TYPES) }],
    list: [{ name: 'title', label: 'Agenda' }, { name: 'event_type', label: 'Jenis', type: 'label', group: 'EVENT_TYPES' }, { name: 'start_at', label: 'Mulai', type: 'date' }, { name: 'location', label: 'Lokasi' }, { name: 'active', label: 'Aktif', type: 'bool' }],
    fields: [
      trText('title', 'Judul agenda', { required: true, col: 'full' }),
      { name: 'slug', label: 'Slug URL', type: 'slug', from: 'title', col: 'full' },
      sel('event_type', 'Jenis', opt(L.EVENT_TYPES), { required: true, col: 'third' }),
      { name: 'start_at', label: 'Mulai', type: 'datetime', required: true, col: 'third' }, { name: 'end_at', label: 'Selesai', type: 'datetime', col: 'third' },
      text('location', 'Lokasi / tautan daring', { col: 'half' }), url('link_url', 'Tautan pendaftaran', { col: 'half' }),
      area('description', 'Deskripsi', { rows: 4 }), img('image', 'Gambar'), activeField(),
    ],
  },
  {
    key: 'gallery', table: 'gallery', title: 'Galeri Multimedia', singular: 'Item galeri', group: 'Konten Website', roles: ADMIN,
    orderBy: 't.sort_order, t.id DESC', search: ['t.title'],
    filters: [{ name: 'category', label: 'Kategori', options: [['kegiatan', 'Kegiatan'], ['testimoni', 'Testimoni alumni']] }],
    list: [{ name: 'file', label: 'Foto', type: 'image' }, { name: 'title', label: 'Judul' }, { name: 'kind', label: 'Tipe', type: 'badge' }, { name: 'category', label: 'Kategori', type: 'badge' }, { name: 'active', label: 'Aktif', type: 'bool' }],
    fields: [
      sel('kind', 'Tipe', [['foto', 'Foto'], ['video', 'Video (YouTube)']], { required: true, col: 'third' }),
      sel('category', 'Kategori', [['kegiatan', 'Kegiatan'], ['testimoni', 'Testimoni alumni']], { required: true, col: 'third' }),
      rel('activity_id', 'Kegiatan terkait (opsional)', 'activities', 'title', { col: 'third', blank: '—', orderBy: 'created_at DESC' }),
      trText('title', 'Judul', { required: true, col: 'full' }), trText('caption', 'Keterangan', { col: 'full' }),
      img('file', 'Foto / gambar sampul'), url('video_url', 'Tautan YouTube (untuk tipe video)'), sortField(), activeField(),
    ],
  },
  {
    key: 'downloads', table: 'downloads', title: 'Pusat Unduhan & Dokumen', singular: 'Berkas', group: 'Konten Website', roles: ADMIN,
    orderBy: 't.category, t.sort_order, t.id DESC', search: ['t.title'],
    filters: [{ name: 'category', label: 'Kategori', options: opt(L.DOWNLOAD_CATEGORIES) }],
    list: [{ name: 'title', label: 'Judul' }, { name: 'category', label: 'Kategori', type: 'label', group: 'DOWNLOAD_CATEGORIES' }, { name: 'year', label: 'Tahun' }, { name: 'download_count', label: 'Unduhan' }, { name: 'active', label: 'Aktif', type: 'bool' }],
    fields: [
      sel('category', 'Kategori', opt(L.DOWNLOAD_CATEGORIES), { required: true, col: 'half' }),
      sel('template_type', 'Untuk template: jenis dokumen', [['MoU', 'MoU'], ['MoA', 'MoA'], ['PKS', 'PKS'], ['IA', 'IA']], { col: 'half', blank: '—' }),
      trText('title', 'Judul', { required: true, col: 'full' }), area('description', 'Deskripsi', { rows: 2 }),
      file('file', 'Berkas', { required: true }), num('year', 'Tahun', { col: 'half' }), sortField(), activeField(),
    ],
  },
  {
    key: 'services', table: 'service_items', title: 'Layanan, Panduan & Beasiswa', singular: 'Layanan', group: 'Konten Website', roles: ADMIN,
    orderBy: 't.section, t.sort_order, t.id', search: ['t.title', 't.provider'],
    filters: [{ name: 'section', label: 'Bagian', options: opt(L.SERVICE_SECTIONS) }],
    list: [{ name: 'title', label: 'Judul' }, { name: 'section', label: 'Bagian', type: 'label', group: 'SERVICE_SECTIONS' }, { name: 'deadline', label: 'Batas', type: 'date' }, { name: 'active', label: 'Aktif', type: 'bool' }],
    fields: [
      sel('section', 'Bagian', opt(L.SERVICE_SECTIONS), { required: true, col: 'half' }), text('provider', 'Penyelenggara (untuk beasiswa/hibah)', { col: 'half' }),
      trText('title', 'Judul', { required: true, col: 'full' }), { name: 'slug', label: 'Slug URL', type: 'slug', from: 'title', col: 'full' },
      area('summary', 'Ringkasan', { rows: 3 }), rich('body', 'Isi / panduan lengkap'),
      date('deadline', 'Batas waktu (bila ada)', { col: 'half' }), url('link_url', 'Tautan resmi', { col: 'half' }),
      img('image', 'Gambar'), sortField(), activeField(),
    ],
  },
  // ===================== REFERENSI =====================
  {
    key: 'faculties', table: 'faculties', title: 'Fakultas', singular: 'Fakultas', group: 'Referensi', roles: ADMIN, orderBy: 't.sort_order, t.name', search: ['t.name', 't.code'],
    list: [{ name: 'code', label: 'Kode' }, { name: 'name', label: 'Nama fakultas' }, { name: 'website', label: 'Website' }, { name: 'active', label: 'Aktif', type: 'bool' }],
    fields: [
      text('code', 'Kode singkat (mis. FAI)', { required: true, col: 'third' }), trText('name', 'Nama fakultas', { required: true, col: 'two-thirds' }),
      url('website', 'Website fakultas', { help: 'Dipakai untuk integrasi widget/API ke website fakultas.' }), sortField(), activeField(),
    ],
  },
  {
    key: 'prodi', table: 'study_programs', from: 'study_programs t JOIN faculties f ON f.id=t.faculty_id', select: 't.*, f.name AS faculty_name',
    title: 'Program Studi', singular: 'Program studi', group: 'Referensi', roles: ADMIN, orderBy: 'f.sort_order, f.name, t.name', search: ['t.name', 'f.name'],
    filters: [], list: [{ name: 'name', label: 'Program studi' }, { name: 'degree_level', label: 'Jenjang' }, { name: 'faculty_name', label: 'Fakultas' }, { name: 'active', label: 'Aktif', type: 'bool' }],
    fields: [
      rel('faculty_id', 'Fakultas', 'faculties', 'name', { required: true, col: 'half', orderBy: 'sort_order, name' }),
      sel('degree_level', 'Jenjang', list(['D3', 'D4', 'S1', 'Profesi', 'S2', 'S3']), { required: true, col: 'half', default: 'S1' }),
      trText('name', 'Nama program studi', { required: true }), url('website', 'Website program studi'), sortField(), activeField(),
    ],
  },
  // ===================== SISTEM =====================
  {
    key: 'users', table: 'users', from: 'users t LEFT JOIN faculties f ON f.id=t.faculty_id', select: 't.*, f.name AS faculty_name',
    title: 'Pengguna Admin', singular: 'Pengguna', group: 'Sistem', roles: ['superadmin'], orderBy: 't.role, t.name', search: ['t.name', 't.email'],
    extraColumns: ['password_hash'],
    list: [{ name: 'name', label: 'Nama' }, { name: 'email', label: 'Email' }, { name: 'role', label: 'Peran', type: 'badge' }, { name: 'faculty_name', label: 'Fakultas' }, { name: 'last_login', label: 'Login terakhir', type: 'date' }, { name: 'active', label: 'Aktif', type: 'bool' }],
    fields: [
      text('name', 'Nama', { required: true, col: 'half' }), text('email', 'Email', { required: true, type: 'email', col: 'half' }),
      sel('role', 'Peran', [['superadmin', 'Superadmin — semua akses'], ['editor', 'Editor — kelola semua konten'], ['unit', 'Operator unit — hanya dokumen & kegiatan fakultas/prodinya']], { required: true, col: 'half', default: 'editor' }),
      { name: 'password', label: 'Kata sandi', type: 'password', virtual: true, col: 'half', help: 'Minimal 10 karakter. Kosongkan saat mengedit bila tidak diganti.' },
      rel('faculty_id', 'Fakultas (untuk operator unit)', 'faculties', 'name', { col: 'half', orderBy: 'sort_order, name', blank: '—' }),
      { ...rel('study_program_id', 'Program studi (opsional, membatasi lebih sempit)', 'study_programs', 'name', { col: 'half', orderBy: 'name', blank: '—' }), dependsOn: { field: 'faculty_id', attr: 'faculty' } },
      check('active', 'Akun aktif', { default: true }),
    ],
  },
];

const byKey = Object.fromEntries(resources.map((r) => [r.key, r]));
module.exports = { resources, byKey, ADMIN, ALL };
