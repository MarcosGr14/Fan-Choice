BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.acting_works
  ADD COLUMN IF NOT EXISTS counted_on date;

-- Keep the database limit in step with the application body size limit.
ALTER TABLE public.acting_works
  DROP CONSTRAINT IF EXISTS acting_works_cast_ids_check,
  ADD CONSTRAINT acting_works_cast_ids_check CHECK (cardinality(cast_ids) >= 1);

COMMIT;
