BEGIN;
CREATE TABLE IF NOT EXISTS public.music_engagement (
  season_id uuid NOT NULL REFERENCES public.seasons(id),
  participant_id uuid NOT NULL REFERENCES public.participants(id),
  kind text NOT NULL CHECK (kind IN ('listening','presence')),
  period text NOT NULL,
  payload jsonb NOT NULL,
  PRIMARY KEY (season_id, participant_id, kind, period)
);
ALTER TABLE public.music_engagement ENABLE ROW LEVEL SECURITY;
COMMIT;
