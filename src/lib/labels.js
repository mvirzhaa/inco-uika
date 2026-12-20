// Konstanta & label yang dipakai bersama oleh halaman publik, admin, dan seed.

const PARTNER_CATEGORIES = {
  pt_internasional: { label: 'Perguruan Tinggi Internasional', slug: 'pt-internasional', group: 'Mitra Perguruan Tinggi' },
  pt_nasional: { label: 'Perguruan Tinggi Nasional', slug: 'pt-nasional', group: 'Mitra Perguruan Tinggi' },
  industri_internasional: { label: 'Industri Multinasional / Luar Negeri', slug: 'industri-luar-negeri', group: 'Mitra Industri & Korporasi' },
  industri_nasional: { label: 'Industri Nasional (BUMN / Swasta / Startup)', slug: 'industri-nasional', group: 'Mitra Industri & Korporasi' },
  pemerintah_lembaga: { label: 'Pemerintah, Lembaga Riset & NGO', slug: 'pemerintah-lembaga', group: 'Pemerintah & Organisasi' },
  konsorsium: { label: 'Konsorsium & Jaringan Global', slug: 'konsorsium', group: 'Jaringan' },
};
const CATEGORY_BY_SLUG = Object.fromEntries(Object.entries(PARTNER_CATEGORIES).map(([k, v]) => [v.slug, k]));

const DOC_TYPES = {
  MoU: { label: 'MoU', long: 'Memorandum of Understanding', desc: 'Payung hukum kerjasama tingkat universitas', level: 'universitas' },
  MoA: { label: 'MoA', long: 'Memorandum of Agreement', desc: 'Perjanjian teknis tingkat fakultas / prodi / unit', level: 'fakultas' },
  PKS: { label: 'PKS', long: 'Perjanjian Kerja Sama', desc: 'Pelaksanaan teknis kegiatan yang terikat anggaran dan waktu', level: 'prodi' },
  IA: { label: 'IA', long: 'Implementation Arrangement', desc: 'Pelaksanaan teknis kegiatan yang terikat anggaran dan waktu', level: 'prodi' },
};
// Jenis dokumen induk yang diperbolehkan untuk setiap jenis dokumen
const PARENT_TYPES = { MoU: [], MoA: ['MoU'], PKS: ['MoA', 'MoU'], IA: ['MoA', 'MoU'] };
const CHILD_TYPES = { MoU: ['MoA', 'PKS', 'IA'], MoA: ['PKS', 'IA'], PKS: [], IA: [] };

const AGREEMENT_LEVELS = { universitas: 'Universitas', fakultas: 'Fakultas', prodi: 'Program Studi', unit: 'Unit / Lembaga' };
const AGREEMENT_STATUS = { draft: 'Draft', proses: 'Dalam proses', aktif: 'Aktif', kedaluwarsa: 'Kedaluwarsa', dibatalkan: 'Dibatalkan' };

const ACTIVITY_CATEGORIES = { pendidikan: 'Pendidikan', penelitian: 'Penelitian', pkm: 'Pengabdian Masyarakat' };
const ACTIVITY_TYPES = {
  pendidikan: ['Joint Degree', 'Double Degree', 'Visiting Professor', 'Kuliah Tamu', 'Pendidikan Lainnya'],
  penelitian: ['Joint Research', 'Publikasi Bersama', 'Co-authoring', 'Hibah Internasional', 'Penelitian Lainnya'],
  pkm: ['KKN Internasional', 'Pelatihan Bersama', 'PkM Lainnya'],
};
const ACTIVITY_STATUS = { rencana: 'Direncanakan', berjalan: 'Berjalan', selesai: 'Selesai' };

const PROGRAM_TYPES = {
  student_exchange: { label: 'Pertukaran Mahasiswa (Student Exchange)', direction: 'outbound' },
  magang_internasional: { label: 'Magang Internasional', direction: 'outbound' },
  program_jangka_pendek: { label: 'Program Jangka Pendek (Summer/Winter Course, Study Abroad)', direction: 'outbound' },
  double_degree: { label: 'Double Degree / Joint Degree', direction: 'outbound' },
  mobilitas_dosen: { label: 'Mobilitas Dosen & Staf', direction: 'outbound' },
  full_degree: { label: 'Full-Degree Admission', direction: 'inbound' },
  exchange_visiting: { label: 'Exchange & Visiting Students', direction: 'inbound' },
  short_program: { label: 'Short Programs (BIPA / Budaya)', direction: 'inbound' },
  research_fellowship: { label: 'International Research Fellowship', direction: 'inbound' },
};
const PROGRAM_STATUS = { segera: 'Segera dibuka', buka: 'Dibuka', tutup: 'Ditutup' };
const DIRECTIONS = { outbound: 'Outbound', inbound: 'Inbound' };
const PARTICIPANT_TYPES = { mahasiswa: 'Mahasiswa', dosen: 'Dosen', staf: 'Staf' };

const SERVICE_SECTIONS = {
  visa: { label: 'Panduan Visa & Keimigrasian', slug: 'visa', group: 'Layanan Mahasiswa & Tamu Asing' },
  hidup: { label: 'Panduan Hidup (Living in Campus/City)', slug: 'hidup', group: 'Layanan Mahasiswa & Tamu Asing' },
  buddy: { label: 'Program Buddy / Student Ambassador', slug: 'buddy', group: 'Layanan Mahasiswa & Tamu Asing' },
  beasiswa_eksternal: { label: 'Beasiswa Pemerintah & Lembaga Asing', slug: 'beasiswa', group: 'Beasiswa & Pendanaan' },
  hibah_internal: { label: 'Hibah Internal Kampus', slug: 'hibah', group: 'Beasiswa & Pendanaan' },
  bahasa: { label: 'Persiapan Bahasa & Budaya', slug: 'bahasa', group: 'Persiapan' },
};
const SERVICE_BY_SLUG = Object.fromEntries(Object.entries(SERVICE_SECTIONS).map(([k, v]) => [v.slug, k]));

const DOWNLOAD_CATEGORIES = {
  regulasi: 'Kebijakan & Regulasi', sop: 'SOP Pengajuan Kerjasama', landasan_hukum: 'Landasan Hukum',
  laporan: 'Laporan Kinerja / Annual Report', template: 'Template Dokumen Kerjasama',
  brosur: 'Brosur Program', factsheet: 'Factsheet Universitas', logo: 'Logo INCO', panduan: 'Panduan',
};

const SUBMISSION_STATUS = {
  diterima: 'Diterima', review_administrasi: 'Review administrasi', kajian_kelayakan: 'Kajian kelayakan',
  penjajakan: 'Penjajakan dengan calon mitra', review_hukum: 'Review draf hukum',
  revisi: 'Perlu revisi', penandatanganan: 'Proses penandatanganan', selesai: 'Selesai', ditolak: 'Ditolak',
};
// proposal = pihak luar mengajukan ke UIKA; initiative = pengusul meminta INCO menjalin kerjasama dengan instansi luar
const SUBMISSION_KINDS = { proposal: 'Pengajuan dari mitra', initiative: 'Usulan kerjasama dengan instansi luar' };
const SUBMISSION_FLOW = {
  proposal: ['diterima', 'review_administrasi', 'review_hukum', 'revisi', 'penandatanganan', 'selesai'],
  initiative: ['diterima', 'kajian_kelayakan', 'penjajakan', 'review_hukum', 'penandatanganan', 'selesai'],
};
const REQUESTER_ROLES = { dosen: 'Dosen', tendik: 'Tenaga kependidikan', pimpinan: 'Pimpinan fakultas / prodi / unit', mahasiswa: 'Mahasiswa', alumni: 'Alumni', umum: 'Masyarakat umum' };
const COLLAB_SCOPES = { pendidikan: 'Pendidikan (double degree, kuliah tamu, kurikulum)', penelitian: 'Penelitian & publikasi bersama', pkm: 'Pengabdian masyarakat', mobilitas: 'Pertukaran / mobilitas mahasiswa & dosen', magang: 'Magang & penyerapan lulusan', lainnya: 'Lainnya' };
const COLLAB_DURATIONS = ['1 tahun', '2 tahun', '3 tahun', '5 tahun', 'Belum ditentukan'];

const ORG_DIVISIONS = {
  pimpinan: 'Pimpinan', internasional: 'Divisi Kerjasama Internasional',
  nasional: 'Divisi Kerjasama Nasional', mobilitas: 'Divisi Mobilitas & Layanan Mahasiswa Asing',
};
const EVENT_TYPES = { info_session: 'Info Session', scholarship_fair: 'Scholarship Fair', international_day: 'International Day', lainnya: 'Lainnya' };
const NEWS_KINDS = { berita: 'Berita', pengumuman: 'Pengumuman', siaran_pers: 'Siaran Pers', kisah_sukses: 'Kisah Sukses' };

const CONTINENTS = ['Asia', 'Eropa', 'Amerika Utara', 'Amerika Selatan', 'Afrika', 'Oseania'];
const ISLANDS = ['Sumatera', 'Jawa', 'Kalimantan', 'Sulawesi', 'Bali & Nusa Tenggara', 'Maluku', 'Papua'];
const INDUSTRY_SECTORS = ['Teknologi Informasi', 'Manufaktur', 'Kesehatan', 'Keuangan', 'Pendidikan', 'Energi & Lingkungan', 'Pertanian & Kehutanan', 'Media', 'Jasa & Lainnya'];
const ORG_TYPES = ['PTN', 'PTS', 'BUMN', 'Swasta', 'Startup', 'Multinasional', 'Kementerian', 'Pemda', 'Kedutaan Besar', 'Lembaga Riset (BRIN)', 'Yayasan / NGO', 'Asosiasi / Jaringan'];

module.exports = {
  PARTNER_CATEGORIES, CATEGORY_BY_SLUG, DOC_TYPES, PARENT_TYPES, CHILD_TYPES, AGREEMENT_LEVELS, AGREEMENT_STATUS,
  ACTIVITY_CATEGORIES, ACTIVITY_TYPES, ACTIVITY_STATUS, PROGRAM_TYPES, PROGRAM_STATUS, DIRECTIONS, PARTICIPANT_TYPES,
  SERVICE_SECTIONS, SERVICE_BY_SLUG, DOWNLOAD_CATEGORIES, SUBMISSION_STATUS, SUBMISSION_FLOW, SUBMISSION_KINDS,
  REQUESTER_ROLES, COLLAB_SCOPES, COLLAB_DURATIONS, ORG_DIVISIONS,
  EVENT_TYPES, NEWS_KINDS, CONTINENTS, ISLANDS, INDUSTRY_SECTORS, ORG_TYPES,
};
