BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.music_opening_submissions (
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE RESTRICT,
  batch text NOT NULL CHECK (batch <> ''),
  competition_date date NOT NULL,
  idol_ids jsonb NOT NULL CHECK (jsonb_typeof(idol_ids) = 'array'),
  group_ids jsonb NOT NULL CHECK (jsonb_typeof(group_ids) = 'array'),
  PRIMARY KEY (season_id, participant_id, batch)
);

ALTER TABLE public.music_opening_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.music_opening_submissions FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.music_opening_submissions FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.music_opening_submissions FROM authenticated;
  END IF;
END $$;

INSERT INTO public.artists_catalog (
  spotify_artist_id, display_name, search_normalized_name, image_url, category,
  artist_type, group_type, music_scene, origin_country, eligibility_effective_date
)
SELECT input.*, (NOW() AT TIME ZONE 'America/Panama')::date
FROM (VALUES
  ('0Vkn28k7P4K95Ce3knN0hQ', 'A2O LITE', 'a2o lite a2olite 에이투오 라이트',
    '/images/groups/a2o-lite.webp', 'female', 'group', 'girl_group', 'kpop', 'KR'),
  ('1sqWFSwBcJ6eunJRrCsmYb', 'A2O SOUL', 'a2o soul a2osoul 에이투오 소울',
    '/images/groups/a2o-soul.webp', 'male', 'group', 'boy_group', 'kpop', 'KR')
) AS input(spotify_artist_id, display_name, search_normalized_name, image_url,
  category, artist_type, group_type, music_scene, origin_country)
ON CONFLICT (spotify_artist_id) DO NOTHING;

COMMIT;
