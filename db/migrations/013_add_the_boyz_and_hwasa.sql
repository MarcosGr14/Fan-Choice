BEGIN;
SET LOCAL lock_timeout = '5s';

INSERT INTO public.artists_catalog (
  spotify_artist_id, display_name, search_normalized_name, image_url, category,
  artist_type, group_type, music_scene, origin_country, eligibility_effective_date
)
SELECT input.*, (NOW() AT TIME ZONE 'America/Panama')::date
FROM (VALUES
  ('0CmvFWTX9zmMNCUi6fHtAx', 'THE BOYZ', 'the boyz theboyz tbz 더보이즈',
    'https://i.scdn.co/image/ab6761610000e5eb38b74fb284d3ab2f98618e89', 'male', 'group', 'boy_group', 'kpop', 'KR'),
  ('7bmYpVgQub656uNTu6qGNQ', 'Hwasa', 'hwasa hwa sa ahn hye jin mamamoo 화사',
    'https://i.scdn.co/image/ab6761610000e5eb0e82a43b4f076a736c515e6f', 'female', 'soloist', NULL, 'kpop', 'KR')
) AS input(spotify_artist_id, display_name, search_normalized_name, image_url,
  category, artist_type, group_type, music_scene, origin_country)
ON CONFLICT (spotify_artist_id) DO NOTHING;

COMMIT;
