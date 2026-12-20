-- Dukungan dwi bahasa (Indonesia = kolom utama, Inggris = kolom *_en; bila kosong, tampil bahasa Indonesia)

ALTER TABLE pages            ADD COLUMN IF NOT EXISTS title_en TEXT, ADD COLUMN IF NOT EXISTS body_en TEXT;
ALTER TABLE hero_slides      ADD COLUMN IF NOT EXISTS title_en TEXT, ADD COLUMN IF NOT EXISTS subtitle_en TEXT,
                             ADD COLUMN IF NOT EXISTS cta_label_en TEXT, ADD COLUMN IF NOT EXISTS cta2_label_en TEXT;
ALTER TABLE faculties        ADD COLUMN IF NOT EXISTS name_en TEXT;
ALTER TABLE study_programs   ADD COLUMN IF NOT EXISTS name_en TEXT;
ALTER TABLE partners         ADD COLUMN IF NOT EXISTS name_en TEXT, ADD COLUMN IF NOT EXISTS country_en TEXT,
                             ADD COLUMN IF NOT EXISTS description_en TEXT;
ALTER TABLE agreements       ADD COLUMN IF NOT EXISTS title_en TEXT, ADD COLUMN IF NOT EXISTS scope_en TEXT,
                             ADD COLUMN IF NOT EXISTS description_en TEXT;
ALTER TABLE activities       ADD COLUMN IF NOT EXISTS title_en TEXT, ADD COLUMN IF NOT EXISTS output_en TEXT,
                             ADD COLUMN IF NOT EXISTS description_en TEXT;
ALTER TABLE programs         ADD COLUMN IF NOT EXISTS title_en TEXT, ADD COLUMN IF NOT EXISTS summary_en TEXT,
                             ADD COLUMN IF NOT EXISTS body_en TEXT, ADD COLUMN IF NOT EXISTS requirements_en TEXT;
ALTER TABLE org_members      ADD COLUMN IF NOT EXISTS position_en TEXT;
ALTER TABLE achievements     ADD COLUMN IF NOT EXISTS label_en TEXT, ADD COLUMN IF NOT EXISTS note_en TEXT;
ALTER TABLE downloads        ADD COLUMN IF NOT EXISTS title_en TEXT, ADD COLUMN IF NOT EXISTS description_en TEXT;
ALTER TABLE service_items    ADD COLUMN IF NOT EXISTS title_en TEXT, ADD COLUMN IF NOT EXISTS summary_en TEXT,
                             ADD COLUMN IF NOT EXISTS body_en TEXT;
ALTER TABLE news             ADD COLUMN IF NOT EXISTS title_en TEXT, ADD COLUMN IF NOT EXISTS excerpt_en TEXT,
                             ADD COLUMN IF NOT EXISTS body_en TEXT;
ALTER TABLE events           ADD COLUMN IF NOT EXISTS title_en TEXT, ADD COLUMN IF NOT EXISTS description_en TEXT;
ALTER TABLE gallery          ADD COLUMN IF NOT EXISTS title_en TEXT, ADD COLUMN IF NOT EXISTS caption_en TEXT;

DROP VIEW IF EXISTS v_agreements;
CREATE VIEW v_agreements AS
SELECT a.*,
  CASE WHEN a.status = 'aktif' AND a.end_date IS NOT NULL AND a.end_date < CURRENT_DATE
       THEN 'kedaluwarsa' ELSE a.status END AS eff_status,
  p.name AS partner_name, p.name_en AS partner_name_en, p.slug AS partner_slug,
  p.country AS partner_country, p.country_en AS partner_country_en, p.category AS partner_category,
  f.name AS faculty_name, f.name_en AS faculty_name_en, f.code AS faculty_code,
  sp.name AS prodi_name, sp.name_en AS prodi_name_en,
  EXTRACT(YEAR FROM COALESCE(a.signed_date, a.start_date, a.created_at))::int AS year
FROM agreements a
JOIN partners p ON p.id = a.partner_id
LEFT JOIN faculties f ON f.id = a.faculty_id
LEFT JOIN study_programs sp ON sp.id = a.study_program_id;
