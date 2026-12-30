BEGIN;
SET LOCAL lock_timeout = '5s';
INSERT INTO public.artists_catalog (spotify_artist_id, display_name, search_normalized_name, image_url, category, music_scene, origin_country, artist_type, eligibility_effective_date)
SELECT spotify_id, name, lower(name), portrait, 'female', 'kpop', 'KR', 'soloist', (NOW() AT TIME ZONE 'America/Panama')::date
FROM (VALUES
  ('1FCug8HMxqearaZB5qwWQj', 'Irene', '/images/solos/irene.webp'),
  ('2QM5S4yO6xHgnNvF0nbZZq', 'Seulgi', '/images/solos/seulgi.webp'),
  ('0sYpJ0nCC8AlDrZFeAA7ub', 'Joy', '/images/solos/joy.webp'),
  ('0FRUZvZNPzM3YJMABJxf2K', 'Wendy', '/images/solos/wendy.webp'),
  ('4xzwjGxzfKglU0cNW4q4l1', 'Yeri', '/images/solos/yeri.webp')
) AS input(spotify_id, name, portrait)
ON CONFLICT (spotify_artist_id) DO NOTHING;
COMMIT;
