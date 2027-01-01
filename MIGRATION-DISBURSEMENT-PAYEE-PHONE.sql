-- Add-only: store an optional payee phone number on staff money requests.
-- Apply manually. This file is not run automatically on deploy.
-- Safe to re-run.

ALTER TABLE disbursement_requests
  ADD COLUMN IF NOT EXISTS payee_phone VARCHAR(30) NULL AFTER qr_code_url;
