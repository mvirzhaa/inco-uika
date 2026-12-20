-- Penanda kolom mana yang hasil terjemahan otomatis: {"title":"en"} = kolom EN dibuat mesin dari ID, {"title":"id"} = kolom ID dibuat mesin dari EN.
-- Dipakai agar terjemahan mesin boleh diperbarui otomatis, tetapi terjemahan yang diedit manual tidak tertimpa.
ALTER TABLE pages          ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE hero_slides    ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE faculties      ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE study_programs ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE partners       ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE agreements     ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE activities     ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE programs       ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE org_members    ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE achievements   ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE downloads      ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE service_items  ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE news           ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE events         ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE gallery        ADD COLUMN IF NOT EXISTS i18n_auto JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Catatan pemakaian OpenAI (untuk memantau biaya)
CREATE TABLE IF NOT EXISTS translation_usage (
  id            BIGSERIAL PRIMARY KEY,
  model         TEXT,
  direction     TEXT,
  chars_in      INT,
  prompt_tokens INT,
  completion_tokens INT,
  ok            BOOLEAN NOT NULL DEFAULT TRUE,
  error         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
