BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.special_event_settings (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.special_event_settings (singleton) VALUES (TRUE) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.special_event_birthdays (
  participant_id UUID PRIMARY KEY REFERENCES public.participants(id) ON DELETE RESTRICT,
  birthday DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS public.special_event_entries (
  event_id TEXT NOT NULL,
  participant_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE RESTRICT,
  season_id UUID NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  competition_date DATE NOT NULL,
  face SMALLINT CHECK (face BETWEEN 1 AND 6),
  selections JSONB CHECK (selections IS NULL OR jsonb_typeof(selections) = 'object'),
  points SMALLINT NOT NULL CHECK (points > 0),
  PRIMARY KEY (event_id, participant_id),
  CHECK (selections IS NOT NULL OR face >= 4 AND face IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS special_event_entries_season_idx
  ON public.special_event_entries (season_id, competition_date);
ALTER TABLE public.special_event_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.special_event_birthdays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.special_event_entries ENABLE ROW LEVEL SECURITY;

COMMIT;
