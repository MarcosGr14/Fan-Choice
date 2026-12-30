BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.daily_votes ADD COLUMN IF NOT EXISTS ballot_scope text NOT NULL DEFAULT 'all';
ALTER TABLE public.daily_votes DROP CONSTRAINT IF EXISTS uq_participant_daily_vote;
ALTER TABLE public.daily_votes DROP CONSTRAINT IF EXISTS daily_votes_scope_check;
ALTER TABLE public.daily_votes ADD CONSTRAINT daily_votes_scope_check CHECK (ballot_scope IN ('all','group','soloist'));
ALTER TABLE public.daily_votes ADD CONSTRAINT uq_participant_daily_vote UNIQUE (season_id, participant_id, category, competition_date, ballot_scope);
INSERT INTO public.artists_catalog (spotify_artist_id, display_name, search_normalized_name, image_url, category, music_scene, origin_country, artist_type, eligibility_effective_date)
SELECT spotify_id, name, lower(name), portrait, 'male', 'kpop', 'KR', 'soloist', (NOW() AT TIME ZONE 'America/Panama')::date
FROM (VALUES
  ('6nWKAdMv1BDq1zHfZzkdbR', 'HOSHI', '/images/solos/hoshi.webp'),
  ('74AwWFYdjQ3ER5vHO4H7b0', 'Joshua', '/images/solos/joshua.webp'),
  ('7G1kUsPtQCdolV6CPwHmh2', 'DK', '/images/solos/dk.webp'),
  ('0Vb2DjojEYsasFpc3aTZb6', 'Seungkwan', '/images/solos/seungkwan.webp'),
  ('2Y34b9AOK30zXgL7cAH4NG', 'Vernon', '/images/solos/vernon.webp'),
  ('3fuWHcDaJIqCYoFWh29pCk', 'Ryul', '/images/solos/ryul.webp'),
  ('03EbJpxyuSdoxVkaOr7gKY', 'Woojin', '/images/solos/woojin.webp')
) AS input(spotify_id,name,portrait)
ON CONFLICT (spotify_artist_id) DO NOTHING;
COMMIT;
