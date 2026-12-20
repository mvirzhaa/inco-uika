# INCO UIKA — Website Database Kerjasama

Website publik + CMS admin untuk **International & National Collaboration Office (INCO)** Universitas Ibn Khaldun Bogor.
Node.js 22 · Express 5 · PostgreSQL 16 · EJS. Dwibahasa **Indonesia / English**, tema warna UIKA.

## Isi
**Website publik (8 menu):** Beranda · Tentang Kami · Mitra Kerjasama (6 kategori + peta + filter) · Dokumen & Implementasi
(repositori MoU/MoA/PKS-IA, rantai dokumen, realisasi, **pengajuan dari mitra**, **usulan kerjasama dengan instansi luar oleh sivitas/masyarakat**,
template, tracking status) · Program Internasional & Mobilitas · Layanan & Panduan · Berita, Agenda & Media · Kontak.

**Admin CMS** (`/admin`): semua konten dikelola dinamis; peran *Superadmin*, *Editor*, *Operator Unit* (dibatasi fakultas/prodi sendiri, tidak bisa
mempublikasikan sebelum diverifikasi editor); log aktivitas; pengaturan situs; kotak pesan; kelola pengajuan.

**Keterhubungan dokumen** (dijaga di basis data lewat trigger):
`MoU → MoA → PKS/IA → Kegiatan realisasi`. MoA hanya boleh berinduk pada MoU; PKS/IA pada MoA (atau MoU); mitra harus sama dengan induknya;
dokumen yang masih punya turunan tidak bisa dihapus. Halaman **Pohon Rantai Dokumen** dan dashboard menandai data yang rantainya belum lengkap.

**Dwibahasa & terjemahan otomatis:** setiap konten punya kolom Indonesia dan English berdampingan. Isi salah satu → yang lain diterjemahkan otomatis
(dua arah). Terjemahan manual tidak pernah ditimpa mesin; hasil mesin diberi tanda "otomatis" dan diperbarui bila sumbernya diubah.
Penyedia: **LibreTranslate** (bawaan, sumber terbuka, tanpa kunci API, dijalankan sendiri), **OpenAI** (opsional), atau `none`.

**API publik & widget** untuk website lain: lihat bagian di bawah.

## Menjalankan (lokal)
```bash
npm install
cp .env.example .env          # isi DATABASE_URL, SESSION_SECRET, dst.
npm run seed                  # migrasi + pengaturan awal + admin pertama (sandi acak ditampilkan SEKALI, atau set ADMIN_PASSWORD)
npm run seed:demo             # (opsional) data contoh fiktif berlabel "(Contoh)"; hapus dengan: npm run seed:demo:clear
npm start                     # http://localhost:3000   | admin: /admin
```
Tambah admin lain: `ADMIN_PASSWORD='…' node scripts/create-admin.js email@kampus.ac.id "Nama" editor`.

## Docker (aplikasi + PostgreSQL + LibreTranslate)
```bash
cp .env.example .env     # isi SESSION_SECRET dan tambahkan POSTGRES_PASSWORD=…
docker compose up -d --build
docker compose exec app node scripts/seed.js
```
Aplikasi ada di `127.0.0.1:3000`; pasang nginx/Caddy + HTTPS di depannya (`TRUST_PROXY=1`).
Backup: volume `dbdata` (database) dan `uploads` (berkas unggahan).

## Terjemahan otomatis
| `TRANSLATE_PROVIDER` | Keterangan |
|---|---|
| `libretranslate` (bawaan) | Layanan LibreTranslate di `LIBRETRANSLATE_URL` (sudah ada di docker-compose, model en+id). Tanpa kunci API. |
| `openai` | Isi `OPENAI_API_KEY` (dan opsional `OPENAI_MODEL`, `OPENAI_BASE_URL`). |
| `none` | Tanpa terjemahan; isi kedua bahasa manual. |

Menu **Terjemahan Otomatis** di admin: uji koneksi, lihat pemakaian, dan isi massal konten yang baru satu bahasa.
Teks antarmuka (tombol, label) memakai kamus `src/i18n/en.js`; cek kelengkapan: `npm run check:i18n`.

## API publik (tanpa kunci, CORS terbuka, 120 permintaan/menit)
Dokumentasi interaktif: **`/api/docs`** · OpenAPI 3: **`/api/v1/openapi.json`**. Hanya data berstatus aktif/kedaluwarsa yang ditandai publik.

| Endpoint | Fungsi |
|---|---|
| `GET /api/v1/agreements` | Daftar MoU/MoA/PKS/IA. Filter: `type`, `status`, `faculty`, `prodi`, `partner`, `year`, `parent`, `q`, `updated_since`, `page`, `limit`, `lang` |
| `GET /api/v1/agreements/{id}` | Detail + induk (ancestors), turunan (tree), kegiatan, ringkasan |
| `GET /api/v1/activities`, `/partners`, `/faculties`, `/stats`, `/api/map` | Data pendukung |

**Widget tempel (embed)** — cukup dua baris di website fakultas/prodi:
```html
<div data-inco-widget="agreements" data-faculty="FAI" data-type="MoU" data-limit="10" data-lang="id"></div>
<script src="https://INCO-DOMAIN/embed.js" async></script>
```
`data-inco-widget`: `agreements` · `partners` · `activities` · `stats` (Shadow DOM, tidak bentrok dengan CSS situs penyematnya).

## Keamanan (ringkas)
Sesi di PostgreSQL, bcrypt, CSRF pada semua POST, helmet + CSP ketat (tanpa inline script), rate-limit (login, pengajuan, API, terjemahan),
honeypot form publik, unggahan dibatasi jenis + cek isi berkas (magic bytes; SVG ditolak), sanitasi rich-text, akses berbasis peran,
log aktivitas. Di produksi `SESSION_SECRET` wajib diisi dan cookie bersifat `secure`.

## Struktur
`migrations/` skema SQL · `src/config/resources.js` definisi seluruh modul CMS · `src/routes/` (public, api, admin, admin-extra, auth) ·
`src/lib/` (terjemahan, rantai dokumen, keamanan, helper) · `src/views/` (EJS) · `public/` aset · `scripts/` seed, admin, cek i18n.

## Catatan & batasan
- **Email notifikasi belum dikirim otomatis** (pengaturan `contact_notify_email` baru berupa tempat penyimpanan); tindak lanjut dilakukan lewat menu Pengajuan/Pesan.
- Teks halaman statis, kontak, dan seluruh data contoh hanyalah contoh — ganti dengan konten resmi lewat admin.
- Ubah sandi admin awal setelah login pertama (menu Profil).
