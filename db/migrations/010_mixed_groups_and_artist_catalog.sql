-- Apply before publishing support for mixed groups in both rankings.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- A mixed group has one catalog identity and one result per category.
ALTER TABLE public.season_results
  DROP CONSTRAINT IF EXISTS uq_season_artist_result;
CREATE UNIQUE INDEX IF NOT EXISTS uq_season_artist_category
  ON public.season_results (season_id, artist_id, category);

INSERT INTO public.artists_catalog (
  spotify_artist_id, display_name, search_normalized_name, image_url, category,
  artist_type, group_type, music_scene, origin_country, eligibility_effective_date
)
SELECT input.*, (NOW() AT TIME ZONE 'America/Panama')::date
FROM (VALUES
  ('1SIocsqdEefUTE6XKGUiVS', 'BABYMONSTER', 'babymonster baemon', 'https://i.scdn.co/image/ab6761610000e5eb7eed59dfba0a93af631a6654', 'female', 'group', 'girl_group', 'kpop', 'KR'),
  ('5TnQc2N1iKlFjYD7CPGvFc', 'DAY6', 'day6 day 6', 'https://i.scdn.co/image/ab6761610000e5eb6bf26f017d7397f06df7b254', 'male', 'group', 'boy_group', 'kpop', 'KR'),
  ('3z8diLlUCkN1j9N9ZdnfBJ', 'NiziU', 'niziu', 'https://i.scdn.co/image/ab6761610000e5eb9283632c9629771ee3ea5f9a', 'female', 'group', 'girl_group', 'both', 'JP'),
  ('4GgBKgxhc649frZDHcXIEz', 'TWS', 'tws twenty four seven with us', 'https://i.scdn.co/image/ab6761610000e5ebb3ad8fe929217310ad676324', 'male', 'group', 'boy_group', 'kpop', 'KR'),
  ('3kPEBSt7qgVoRZSbIXMr7W', 'GRAY', 'gray lee seong hwa', 'https://i.scdn.co/image/ab6761610000e5eb21cc82b8ba43545933385d70', 'male', 'soloist', NULL, 'kpop', 'KR'),
  ('2JhAlkmukNvarUpGhTFXUQ', 'KARD', 'kard k a r d', 'https://i.scdn.co/image/ab6761610000e5eb57464d1deda078b6f391c51b', 'male', 'group', 'mixed_group', 'kpop', 'KR'),
  ('4XDi67ZENZcbfKnvMnTYsI', 'Jay Park', 'jay park park jaebeom', 'https://i.scdn.co/image/ab6761610000e5eb757456a5ef06ef8ddb9c9d18', 'male', 'soloist', NULL, 'kpop', 'KR'),
  ('7cVZApDoQZpS447nHTsNqu', 'Lee Hi', 'lee hi leehi lee ha yi', 'https://i.scdn.co/image/ab6761610000e5eb3c34da519a773ed07b3d9c44', 'female', 'soloist', NULL, 'kpop', 'KR'),
  ('4gEMn0YPOdotLOygnk0Ng2', 'ALLDAY PROJECT', 'allday project all day project adp', 'https://i.scdn.co/image/ab6761610000e5eb02a20646b10d083ca519b14b', 'male', 'group', 'mixed_group', 'kpop', 'KR'),
  ('0IwZVmMMGE7nNXS7vN9SIo', 'MISAMO', 'misamo twice mina sana momo', 'https://i.scdn.co/image/ab6761610000e5eb5177c8768acaa8f5bd1c22d6', 'female', 'group', 'girl_group', 'jpop', 'JP')
) AS input(spotify_artist_id, display_name, search_normalized_name, image_url,
  category, artist_type, group_type, music_scene, origin_country)
ON CONFLICT (spotify_artist_id) DO NOTHING;

-- Keep the existing IDs and vote history if either mixed group already exists.
UPDATE public.artists_catalog
SET group_type = 'mixed_group', updated_at = NOW()
WHERE spotify_artist_id IN ('2JhAlkmukNvarUpGhTFXUQ', '4gEMn0YPOdotLOygnk0Ng2')
  AND artist_type = 'group' AND group_type IS DISTINCT FROM 'mixed_group';

COMMIT;
