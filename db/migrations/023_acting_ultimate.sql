BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.acting_entries
  DROP CONSTRAINT IF EXISTS acting_entries_kind_check,
  ADD CONSTRAINT acting_entries_kind_check
    CHECK (kind IN ('daily', 'weekly', 'monthly', 'opening', 'birthday', 'dice', 'watch',
      'country-discovery', 'prediction', 'match-pass', 'duels', 'ultimate')) NOT VALID;

ALTER TABLE public.acting_entries VALIDATE CONSTRAINT acting_entries_kind_check;
COMMIT;
