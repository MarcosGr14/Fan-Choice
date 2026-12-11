BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.acting_participants (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 150),
  country text NOT NULL CHECK (country IN ('KR', 'CN', 'TH', 'JP')),
  category text NOT NULL CHECK (category IN ('male', 'female')),
  birthday date NOT NULL,
  portrait text,
  portrait_source text,
  joined_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.acting_participants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.acting_participants FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.acting_participants FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.acting_participants FROM authenticated;
  END IF;
END $$;

COMMIT;
