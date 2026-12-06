BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.acting_seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  started_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz CHECK (closed_at >= started_at),
  frozen_ranking jsonb CHECK (frozen_ranking IS NULL OR jsonb_typeof(frozen_ranking) = 'array')
);

CREATE UNIQUE INDEX IF NOT EXISTS acting_one_active_season
  ON public.acting_seasons ((closed_at IS NULL)) WHERE closed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.acting_entries (
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE RESTRICT,
  entry_key text NOT NULL,
  season_id uuid NOT NULL REFERENCES public.acting_seasons(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('daily', 'weekly', 'monthly', 'opening', 'birthday', 'dice', 'watch')),
  day date NOT NULL,
  awards jsonb NOT NULL CHECK (jsonb_typeof(awards) = 'array'),
  dice jsonb CHECK (dice IS NULL OR jsonb_typeof(dice) = 'object'),
  PRIMARY KEY (participant_id, entry_key)
);

CREATE INDEX IF NOT EXISTS acting_entries_season ON public.acting_entries (season_id);
CREATE INDEX IF NOT EXISTS acting_entries_day ON public.acting_entries (day);

CREATE TABLE IF NOT EXISTS public.acting_works (
  id text PRIMARY KEY,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  year smallint NOT NULL CHECK (year BETWEEN 1888 AND 2200),
  country text NOT NULL CHECK (country IN ('KR', 'CN', 'TH', 'JP')),
  season smallint CHECK (season BETWEEN 1 AND 99),
  cast_ids text[] NOT NULL CHECK (cardinality(cast_ids) BETWEEN 1 AND 229),
  source text NOT NULL CHECK (char_length(source) <= 1000)
);

ALTER TABLE public.acting_seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acting_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acting_works ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.acting_seasons, public.acting_entries, public.acting_works FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.acting_seasons, public.acting_entries, public.acting_works FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.acting_seasons, public.acting_entries, public.acting_works FROM authenticated;
  END IF;
END $$;

INSERT INTO public.acting_seasons (name)
SELECT 'Temporada inaugural' WHERE NOT EXISTS (SELECT 1 FROM public.acting_seasons)
ON CONFLICT DO NOTHING;

COMMIT;
