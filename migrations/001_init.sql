-- INCO UIKA — skema awal
-- Hierarki dokumen: MoU (universitas) -> MoA (fakultas/prodi/unit) -> PKS/IA (pelaksanaan) -> Kegiatan

CREATE TABLE IF NOT EXISTS faculties (
  id          SERIAL PRIMARY KEY,
  code        TEXT UNIQUE NOT NULL,
  name        TEXT NOT NULL,
  website     TEXT,
  sort_order  INT NOT NULL DEFAULT 0,
  active      BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS study_programs (
  id           SERIAL PRIMARY KEY,
  faculty_id   INT NOT NULL REFERENCES faculties(id) ON DELETE RESTRICT,
  name         TEXT NOT NULL,
  degree_level TEXT NOT NULL DEFAULT 'S1',
  website      TEXT,
  sort_order   INT NOT NULL DEFAULT 0,
  active       BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_prodi_fakultas ON study_programs(faculty_id);

CREATE TABLE IF NOT EXISTS users (
  id               SERIAL PRIMARY KEY,
  name             TEXT NOT NULL,
  email            TEXT UNIQUE NOT NULL,
  password_hash    TEXT NOT NULL,
  role             TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('superadmin','editor','unit')),
  faculty_id       INT REFERENCES faculties(id) ON DELETE SET NULL,
  study_program_id INT REFERENCES study_programs(id) ON DELETE SET NULL,
  active           BOOLEAN NOT NULL DEFAULT TRUE,
  failed_logins    INT NOT NULL DEFAULT 0,
  locked_until     TIMESTAMPTZ,
  last_login       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS session (
  sid    VARCHAR NOT NULL PRIMARY KEY,
  sess   JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_session_expire ON session(expire);

CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pages (
  id         SERIAL PRIMARY KEY,
  slug       TEXT UNIQUE NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hero_slides (
  id         SERIAL PRIMARY KEY,
  title      TEXT NOT NULL,
  subtitle   TEXT,
  image      TEXT,
  video_url  TEXT,
  cta_label  TEXT,
  cta_url    TEXT,
  cta2_label TEXT,
  cta2_url   TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  active     BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS partners (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  slug        TEXT UNIQUE NOT NULL,
  category    TEXT NOT NULL CHECK (category IN
    ('pt_internasional','pt_nasional','industri_internasional','industri_nasional','pemerintah_lembaga','konsorsium')),
  org_type    TEXT,            -- PTN/PTS, BUMN/Swasta/Startup, Kementerian/Pemda/Kedutaan/BRIN/NGO, dll
  country     TEXT NOT NULL DEFAULT 'Indonesia',
  continent   TEXT,
  province    TEXT,
  island      TEXT,
  city        TEXT,
  sector      TEXT,            -- sektor industri
  lat         NUMERIC(9,6),
  lng         NUMERIC(9,6),
  website     TEXT,
  logo        TEXT,
  description TEXT,
  since_year  INT,
  featured    BOOLEAN NOT NULL DEFAULT FALSE,   -- tampil di slider logo beranda
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_partners_cat ON partners(category);
CREATE INDEX IF NOT EXISTS idx_partners_country ON partners(country);

CREATE TABLE IF NOT EXISTS agreements (
  id               SERIAL PRIMARY KEY,
  doc_type         TEXT NOT NULL CHECK (doc_type IN ('MoU','MoA','PKS','IA')),
  parent_id        INT REFERENCES agreements(id) ON DELETE RESTRICT,
  partner_id       INT NOT NULL REFERENCES partners(id) ON DELETE RESTRICT,
  number           TEXT,
  title            TEXT NOT NULL,
  level            TEXT NOT NULL DEFAULT 'universitas' CHECK (level IN ('universitas','fakultas','prodi','unit')),
  faculty_id       INT REFERENCES faculties(id) ON DELETE SET NULL,
  study_program_id INT REFERENCES study_programs(id) ON DELETE SET NULL,
  unit_name        TEXT,
  signed_date      DATE,
  start_date       DATE,
  end_date         DATE,
  status           TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('draft','proses','aktif','dibatalkan')),
  scope            TEXT,             -- ruang lingkup (teks singkat)
  description      TEXT,
  budget_amount    NUMERIC(16,2),
  budget_currency  TEXT DEFAULT 'IDR',
  pic_name         TEXT,
  pic_email        TEXT,
  file             TEXT,
  is_public        BOOLEAN NOT NULL DEFAULT TRUE,
  created_by       INT REFERENCES users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_agr_parent ON agreements(parent_id);
CREATE INDEX IF NOT EXISTS idx_agr_partner ON agreements(partner_id);
CREATE INDEX IF NOT EXISTS idx_agr_faculty ON agreements(faculty_id);
CREATE INDEX IF NOT EXISTS idx_agr_prodi ON agreements(study_program_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_agr_number ON agreements(doc_type, lower(number)) WHERE number IS NOT NULL AND number <> '';

-- Aturan rantai dokumen dijaga di level database (selain di aplikasi)
CREATE OR REPLACE FUNCTION agreements_check_parent() RETURNS trigger AS $$
DECLARE
  p_type TEXT;
  p_partner INT;
BEGIN
  IF NEW.doc_type = 'MoU' THEN
    IF NEW.parent_id IS NOT NULL THEN
      RAISE EXCEPTION 'MoU adalah dokumen payung dan tidak boleh memiliki dokumen induk';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;  -- dokumen lama/berdiri sendiri diperbolehkan, ditandai "belum terhubung" di admin
  END IF;
  IF NEW.parent_id = NEW.id THEN
    RAISE EXCEPTION 'Dokumen tidak boleh menjadi induk bagi dirinya sendiri';
  END IF;
  SELECT doc_type, partner_id INTO p_type, p_partner FROM agreements WHERE id = NEW.parent_id;
  IF p_type IS NULL THEN
    RAISE EXCEPTION 'Dokumen induk tidak ditemukan';
  END IF;
  IF NEW.doc_type = 'MoA' AND p_type <> 'MoU' THEN
    RAISE EXCEPTION 'MoA hanya dapat berinduk pada MoU';
  END IF;
  IF NEW.doc_type IN ('PKS','IA') AND p_type NOT IN ('MoU','MoA') THEN
    RAISE EXCEPTION 'PKS/IA hanya dapat berinduk pada MoA atau MoU';
  END IF;
  IF p_partner <> NEW.partner_id THEN
    RAISE EXCEPTION 'Mitra harus sama dengan mitra pada dokumen induk';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_agreements_parent ON agreements;
CREATE TRIGGER trg_agreements_parent BEFORE INSERT OR UPDATE OF doc_type, parent_id, partner_id ON agreements
  FOR EACH ROW EXECUTE FUNCTION agreements_check_parent();

-- Jenis dokumen induk tidak boleh diubah bila sudah punya turunan
CREATE OR REPLACE FUNCTION agreements_guard_children() RETURNS trigger AS $$
BEGIN
  IF (NEW.doc_type <> OLD.doc_type OR NEW.partner_id <> OLD.partner_id)
     AND EXISTS (SELECT 1 FROM agreements WHERE parent_id = OLD.id) THEN
    RAISE EXCEPTION 'Jenis dokumen/mitra tidak dapat diubah karena sudah memiliki dokumen turunan';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_agreements_guard ON agreements;
CREATE TRIGGER trg_agreements_guard BEFORE UPDATE ON agreements
  FOR EACH ROW EXECUTE FUNCTION agreements_guard_children();

CREATE OR REPLACE VIEW v_agreements AS
SELECT a.*,
  CASE WHEN a.status = 'aktif' AND a.end_date IS NOT NULL AND a.end_date < CURRENT_DATE
       THEN 'kedaluwarsa' ELSE a.status END AS eff_status,
  p.name AS partner_name, p.slug AS partner_slug, p.country AS partner_country, p.category AS partner_category,
  f.name AS faculty_name, f.code AS faculty_code,
  sp.name AS prodi_name,
  EXTRACT(YEAR FROM COALESCE(a.signed_date, a.start_date, a.created_at))::int AS year
FROM agreements a
JOIN partners p ON p.id = a.partner_id
LEFT JOIN faculties f ON f.id = a.faculty_id
LEFT JOIN study_programs sp ON sp.id = a.study_program_id;

CREATE TABLE IF NOT EXISTS activities (
  id               SERIAL PRIMARY KEY,
  category         TEXT NOT NULL CHECK (category IN ('pendidikan','penelitian','pkm')),
  type             TEXT NOT NULL,   -- Joint Degree, Double Degree, Visiting Professor, Kuliah Tamu, Joint Research, ...
  title            TEXT NOT NULL,
  slug             TEXT UNIQUE NOT NULL,
  agreement_id     INT REFERENCES agreements(id) ON DELETE SET NULL,  -- dasar kerjasama (idealnya PKS/IA)
  partner_id       INT REFERENCES partners(id) ON DELETE SET NULL,
  faculty_id       INT REFERENCES faculties(id) ON DELETE SET NULL,
  study_program_id INT REFERENCES study_programs(id) ON DELETE SET NULL,
  start_date       DATE,
  end_date         DATE,
  location         TEXT,
  status           TEXT NOT NULL DEFAULT 'selesai' CHECK (status IN ('rencana','berjalan','selesai')),
  participants     INT,
  output           TEXT,            -- luaran: publikasi, laporan, sertifikat, dll
  description      TEXT,
  image            TEXT,
  is_public        BOOLEAN NOT NULL DEFAULT TRUE,
  created_by       INT REFERENCES users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_act_agr ON activities(agreement_id);
CREATE INDEX IF NOT EXISTS idx_act_cat ON activities(category);
CREATE INDEX IF NOT EXISTS idx_act_faculty ON activities(faculty_id);

CREATE TABLE IF NOT EXISTS programs (
  id           SERIAL PRIMARY KEY,
  direction    TEXT NOT NULL CHECK (direction IN ('outbound','inbound')),
  type         TEXT NOT NULL CHECK (type IN
    ('student_exchange','magang_internasional','program_jangka_pendek','double_degree','mobilitas_dosen',
     'full_degree','exchange_visiting','short_program','research_fellowship')),
  title        TEXT NOT NULL,
  slug         TEXT UNIQUE NOT NULL,
  summary      TEXT,
  body         TEXT,
  requirements TEXT,
  agreement_id INT REFERENCES agreements(id) ON DELETE SET NULL,
  partner_id   INT REFERENCES partners(id) ON DELETE SET NULL,
  country      TEXT,
  deadline     DATE,
  quota        INT,
  open_call    BOOLEAN NOT NULL DEFAULT FALSE,
  status       TEXT NOT NULL DEFAULT 'buka' CHECK (status IN ('segera','buka','tutup')),
  link_url     TEXT,
  image        TEXT,
  sort_order   INT NOT NULL DEFAULT 0,
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mobility_records (
  id               SERIAL PRIMARY KEY,
  year             INT NOT NULL,
  direction        TEXT NOT NULL CHECK (direction IN ('outbound','inbound')),
  participant_type TEXT NOT NULL DEFAULT 'mahasiswa' CHECK (participant_type IN ('mahasiswa','dosen','staf')),
  count            INT NOT NULL CHECK (count >= 0),
  partner_id       INT REFERENCES partners(id) ON DELETE SET NULL,
  agreement_id     INT REFERENCES agreements(id) ON DELETE SET NULL,
  faculty_id       INT REFERENCES faculties(id) ON DELETE SET NULL,
  note             TEXT
);

CREATE TABLE IF NOT EXISTS org_members (
  id         SERIAL PRIMARY KEY,
  division   TEXT NOT NULL CHECK (division IN ('pimpinan','internasional','nasional','mobilitas')),
  name       TEXT NOT NULL,
  position   TEXT NOT NULL,
  photo      TEXT,
  email      TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  active     BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS achievements (
  id         SERIAL PRIMARY KEY,
  label      TEXT NOT NULL,
  value      TEXT NOT NULL,
  note       TEXT,
  year       INT,
  sort_order INT NOT NULL DEFAULT 0,
  active     BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS downloads (
  id             SERIAL PRIMARY KEY,
  category       TEXT NOT NULL CHECK (category IN
    ('regulasi','sop','landasan_hukum','laporan','template','brosur','factsheet','logo','panduan')),
  title          TEXT NOT NULL,
  description    TEXT,
  file           TEXT,
  year           INT,
  template_type  TEXT CHECK (template_type IN ('MoU','MoA','PKS','IA')),
  sort_order     INT NOT NULL DEFAULT 0,
  active         BOOLEAN NOT NULL DEFAULT TRUE,
  download_count INT NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS service_items (
  id         SERIAL PRIMARY KEY,
  section    TEXT NOT NULL CHECK (section IN
    ('visa','hidup','buddy','beasiswa_eksternal','hibah_internal','bahasa')),
  title      TEXT NOT NULL,
  slug       TEXT UNIQUE NOT NULL,
  summary    TEXT,
  body       TEXT,
  provider   TEXT,
  deadline   DATE,
  link_url   TEXT,
  image      TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  active     BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS news (
  id           SERIAL PRIMARY KEY,
  kind         TEXT NOT NULL DEFAULT 'berita' CHECK (kind IN ('berita','pengumuman','siaran_pers','kisah_sukses')),
  title        TEXT NOT NULL,
  slug         TEXT UNIQUE NOT NULL,
  excerpt      TEXT,
  body         TEXT,
  image        TEXT,
  agreement_id INT REFERENCES agreements(id) ON DELETE SET NULL,
  activity_id  INT REFERENCES activities(id) ON DELETE SET NULL,
  featured     BOOLEAN NOT NULL DEFAULT FALSE,
  status       TEXT NOT NULL DEFAULT 'terbit' CHECK (status IN ('draft','terbit')),
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  slug        TEXT UNIQUE NOT NULL,
  event_type  TEXT NOT NULL DEFAULT 'info_session' CHECK (event_type IN
    ('info_session','scholarship_fair','international_day','lainnya')),
  start_at    TIMESTAMPTZ NOT NULL,
  end_at      TIMESTAMPTZ,
  location    TEXT,
  description TEXT,
  link_url    TEXT,
  image       TEXT,
  active      BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS gallery (
  id          SERIAL PRIMARY KEY,
  kind        TEXT NOT NULL DEFAULT 'foto' CHECK (kind IN ('foto','video')),
  category    TEXT NOT NULL DEFAULT 'kegiatan' CHECK (category IN ('kegiatan','testimoni')),
  title       TEXT NOT NULL,
  caption     TEXT,
  file        TEXT,
  video_url   TEXT,
  activity_id INT REFERENCES activities(id) ON DELETE SET NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS submissions (
  id                  SERIAL PRIMARY KEY,
  code                TEXT UNIQUE NOT NULL,
  applicant_type      TEXT NOT NULL CHECK (applicant_type IN ('eksternal','internal')),
  org_name            TEXT NOT NULL,
  org_country         TEXT,
  contact_name        TEXT NOT NULL,
  contact_email       TEXT NOT NULL,
  contact_phone       TEXT,
  proposed_type       TEXT NOT NULL DEFAULT 'MoU' CHECK (proposed_type IN ('MoU','MoA','PKS','IA')),
  parent_agreement_id INT REFERENCES agreements(id) ON DELETE SET NULL,  -- mis. PKS diajukan di bawah MoA tertentu
  faculty_id          INT REFERENCES faculties(id) ON DELETE SET NULL,
  title               TEXT NOT NULL,
  description         TEXT,
  file                TEXT,
  status              TEXT NOT NULL DEFAULT 'diterima' CHECK (status IN
    ('diterima','review_administrasi','review_hukum','revisi','penandatanganan','selesai','ditolak')),
  agreement_id        INT REFERENCES agreements(id) ON DELETE SET NULL,  -- dokumen hasil pengajuan
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS submission_logs (
  id            SERIAL PRIMARY KEY,
  submission_id INT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  status        TEXT NOT NULL,
  note          TEXT,
  is_public     BOOLEAN NOT NULL DEFAULT TRUE,
  user_id       INT REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  subject    TEXT,
  message    TEXT NOT NULL,
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         BIGSERIAL PRIMARY KEY,
  user_id    INT REFERENCES users(id) ON DELETE SET NULL,
  user_name  TEXT,
  action     TEXT NOT NULL,
  resource   TEXT,
  record_id  INT,
  detail     TEXT,
  ip         TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
