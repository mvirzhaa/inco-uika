-- Permintaan kerjasama dengan instansi luar (inisiatif dari sisi publik/sivitas).
-- request_kind: 'proposal'  = pihak luar mengajukan kerjasama ke UIKA
--               'initiative' = pengusul meminta INCO menjalin kerjasama dengan instansi luar yang dituju
-- Pada 'initiative': org_name = nama instansi tujuan; contact_* = data pengusul.
ALTER TABLE submissions
  ADD COLUMN IF NOT EXISTS request_kind TEXT NOT NULL DEFAULT 'proposal',
  ADD COLUMN IF NOT EXISTS requester_role TEXT,
  ADD COLUMN IF NOT EXISTS requester_unit TEXT,
  ADD COLUMN IF NOT EXISTS target_org_website TEXT,
  ADD COLUMN IF NOT EXISTS target_contact_name TEXT,
  ADD COLUMN IF NOT EXISTS target_contact_email TEXT,
  ADD COLUMN IF NOT EXISTS target_contact_phone TEXT,
  ADD COLUMN IF NOT EXISTS scopes TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS expected_benefits TEXT,
  ADD COLUMN IF NOT EXISTS proposed_duration TEXT,
  ADD COLUMN IF NOT EXISTS has_prior_contact BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS prior_contact_note TEXT,
  ADD COLUMN IF NOT EXISTS existing_partner_id INT REFERENCES partners(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS consent BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_request_kind_check;
ALTER TABLE submissions ADD CONSTRAINT submissions_request_kind_check CHECK (request_kind IN ('proposal','initiative'));

ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_status_check;
ALTER TABLE submissions ADD CONSTRAINT submissions_status_check CHECK (status IN
  ('diterima','review_administrasi','kajian_kelayakan','penjajakan','review_hukum','revisi','penandatanganan','selesai','ditolak'));

CREATE INDEX IF NOT EXISTS idx_submissions_kind ON submissions(request_kind, status);
