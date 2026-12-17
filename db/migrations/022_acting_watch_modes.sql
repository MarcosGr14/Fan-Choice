BEGIN;
SET LOCAL lock_timeout = '5s';

-- NULL preserves existing works whose release schedule was never recorded.
ALTER TABLE public.acting_works
  ADD COLUMN IF NOT EXISTS weekly_release boolean;

-- Existing views keep their original awards. A one-time adjustment is a
-- separate watch entry protected by the existing participant + entry key.
ALTER TABLE public.acting_entries
  ADD COLUMN IF NOT EXISTS watched_on date,
  ADD COLUMN IF NOT EXISTS watch_mode text
    CHECK (watch_mode IN ('catalog', 'fresh', 'air'));

COMMIT;
