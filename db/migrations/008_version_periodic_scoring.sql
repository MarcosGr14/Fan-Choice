-- Apply before deploying the updated weekly and monthly vote rules.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.periodic_submissions
  ADD COLUMN IF NOT EXISTS scoring_version SMALLINT NOT NULL DEFAULT 1
    CHECK (scoring_version IN (1, 2));

COMMIT;
