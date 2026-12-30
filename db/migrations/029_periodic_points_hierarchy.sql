-- Apply before deployment. Only periodic ballots submitted today in Panama are repriced.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.periodic_submissions
  DROP CONSTRAINT IF EXISTS periodic_submissions_scoring_version_check,
  ADD CONSTRAINT periodic_submissions_scoring_version_check CHECK (scoring_version IN (1, 2, 3, 4));
UPDATE public.periodic_submissions SET scoring_version = 4
WHERE submitted_date = (now() AT TIME ZONE 'America/Panama')::date
  AND scoring_version <> 4;
COMMIT;
