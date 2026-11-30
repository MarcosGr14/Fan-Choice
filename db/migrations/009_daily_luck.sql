BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.daily_luck_rolls (
  participant_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE RESTRICT,
  season_id UUID NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  competition_date DATE NOT NULL,
  face SMALLINT NOT NULL CHECK (face BETWEEN 1 AND 6),
  selections JSONB,
  artist_points SMALLINT NOT NULL CHECK (artist_points > 0),
  idol_points SMALLINT NOT NULL CHECK (idol_points > 0),
  PRIMARY KEY (participant_id, competition_date),
  CHECK (face >= 4 OR selections IS NOT NULL),
  CHECK (selections IS NULL OR (
    jsonb_typeof(selections) = 'object'
    AND selections ?& ARRAY['maleArtists', 'femaleArtists', 'maleIdols', 'femaleIdols']
    AND jsonb_array_length(selections->'maleArtists') = 1
    AND jsonb_array_length(selections->'femaleArtists') = 1
    AND jsonb_array_length(selections->'maleIdols') = 2
    AND jsonb_array_length(selections->'femaleIdols') = 2
  ))
);
CREATE INDEX IF NOT EXISTS daily_luck_by_season ON public.daily_luck_rolls (season_id, competition_date);
ALTER TABLE public.daily_luck_rolls ENABLE ROW LEVEL SECURITY;

COMMIT;
