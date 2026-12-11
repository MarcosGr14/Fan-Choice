BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.acting_entries DROP CONSTRAINT IF EXISTS acting_entries_kind_check;
ALTER TABLE public.acting_entries ADD CONSTRAINT acting_entries_kind_check
  CHECK (kind IN ('daily', 'weekly', 'monthly', 'opening', 'birthday', 'dice', 'watch', 'country-discovery', 'prediction')) NOT VALID;

COMMIT;

ALTER TABLE public.acting_entries VALIDATE CONSTRAINT acting_entries_kind_check;
