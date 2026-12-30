BEGIN;
SET LOCAL lock_timeout = '5s';

INSERT INTO public.artists_catalog (
  spotify_artist_id, display_name, search_normalized_name, image_url, category,
  music_scene, origin_country, artist_type, eligibility_effective_date
)
SELECT spotify_id, name, normalized, portrait, category, scene, country, 'soloist',
       (NOW() AT TIME ZONE 'America/Panama')::date
FROM (VALUES
  ('1upcOMqQPeePrD1BmZV6vm', 'swetty', 'swetty', '/images/solos/swetty.webp', 'male', 'jpop', 'JP'),
  ('3ZHodgUsqkIUsek6ke65bO', 'Mingi', 'mingi', '/images/solos/mingi.webp', 'male', 'kpop', 'KR'),
  ('3MZLSgcd5kOdhrZasDMecx', 'Hongjoong', 'hongjoong', '/images/solos/hongjoong.webp', 'male', 'kpop', 'KR'),
  ('2pHkxVNynHBwQHhGaoBIXX', 'Minnie', 'minnie', '/images/solos/minnie.webp', 'female', 'kpop', 'TH'),
  ('22aCD8IrQZjcPgZw728QT6', 'Yuqi', 'yuqi', '/images/solos/yuqi.webp', 'female', 'kpop', 'CN'),
  ('2kDbB3BLI5yOgTsVRiLl9C', 'Soyeon', 'soyeon', '/images/solos/soyeon.webp', 'female', 'kpop', 'KR'),
  ('779v40cWIJUUoIDtC1IGaF', 'Miyeon', 'miyeon', '/images/solos/miyeon.webp', 'female', 'kpop', 'KR'),
  ('250b0Wlc5Vk0CoUsaCY84M', 'Jennie', 'jennie', '/images/solos/jennie.webp', 'female', 'kpop', 'KR'),
  ('3ohXmy1PGdB3XgzhPqQ0tY', 'Yugyeom', 'yugyeom', '/images/solos/yugyeom.webp', 'male', 'kpop', 'KR'),
  ('2Mo2yHjmrDRZW7yRuJwR2w', 'Yeonjun', 'yeonjun', '/images/solos/yeonjun.webp', 'male', 'kpop', 'KR'),
  ('6KDLlQYeeqUe5OQ2JrdNzF', 'Jeonghan', 'jeonghan', '/images/solos/jeonghan.webp', 'male', 'kpop', 'KR'),
  ('3rHcBT06Vb1XGVUWhDALZt', 'Wonwoo', 'wonwoo', '/images/solos/wonwoo.webp', 'male', 'kpop', 'KR'),
  ('4TdiASPlU3QdZvGQBothcQ', 'Woozi', 'woozi', '/images/solos/woozi.webp', 'male', 'kpop', 'KR'),
  ('4DqFd6XE3dX4LWXHJVVpLk', 'The8', 'the8', '/images/solos/the8.webp', 'male', 'kpop', 'CN'),
  ('5gUpo0BRmo6EOTbyU3z5Ay', 'Mingyu', 'mingyu', '/images/solos/mingyu.webp', 'male', 'kpop', 'KR'),
  ('5YaeXxzvqGNBCguELlKo6G', 'Dino', 'dino', '/images/solos/dino.webp', 'male', 'kpop', 'KR'),
  ('19lETOCO5Jc7arA9DaLID8', 'Ohyul', 'ohyul', '/images/solos/ohyul.webp', 'male', 'kpop', 'KR'),
  ('7dC5JED2uhOrtxILEGcecT', 'Louis', 'louis', '/images/solos/louis.webp', 'male', 'kpop', 'KR'),
  ('1q86WVZhETqii5kKjEwYuB', 'Chuu', 'chuu', '/images/solos/chuu.webp', 'female', 'kpop', 'KR'),
  ('2krUNMgFZYm5s4Nn0g91W9', 'HAON', 'haon', '/images/solos/haon.webp', 'male', 'kpop', 'KR'),
  ('5B0qfgiKQ1593oBKreR5Fb', 'OSUN', 'osun', '/images/solos/osun.webp', 'male', 'kpop', 'KR'),
  ('66LxteaHD7NvxCnkQoyw2G', 'NOWIMYOUNG', 'nowimyoung', '/images/solos/nowimyoung.webp', 'male', 'kpop', 'KR'),
  ('3xmJpJVeqmCIpcfwoFzNLD', 'Jung Kook', 'jung kook', '/images/solos/jungkook.webp', 'male', 'kpop', 'KR'),
  ('1oSPZhvZMIrWW5I41kPkkY', 'Jimin', 'jimin', '/images/solos/jimin.webp', 'male', 'kpop', 'KR'),
  ('6UbmqUEgjLA6jAcXwbM1Z9', 'BIBI', 'bibi', '/images/solos/bibi.webp', 'female', 'kpop', 'KR'),
  ('6Qhgat07PNOdnJSnCXJigu', 'Yuki Chiba', 'yuki chiba', '/images/solos/yuki-chiba.webp', 'male', 'jpop', 'JP'),
  ('5hHvt7uLGM43gSr3MSFn8x', 'QUAIMO', 'quaimo', '/images/solos/quaimo.webp', 'male', 'kpop', 'KR'),
  ('6HX4Jrnb0WhEv9goeGoh6p', 'majiko', 'majiko', '/images/solos/majiko.webp', 'female', 'jpop', 'JP'),
  ('6iXlk59DNP0FJWQPpUP4zo', 'JMIN', 'jmin', '/images/solos/jmin.webp', 'male', 'kpop', 'US'),
  ('3eP3EbQEnina3kh1UTNvbj', 'Elle Teresa', 'elle teresa', '/images/solos/elle-teresa.webp', 'female', 'jpop', 'JP'),
  ('4dEHIhldHT2U8CMQ6nNgDT', 'LANA', 'lana', '/images/solos/lana.webp', 'female', 'kpop', 'RU'),
  ('2YkhzcYyxJvtl5W6pY0PuF', 'CAMO', 'camo', '/images/solos/camo.webp', 'female', 'kpop', 'KR'),
  ('5jgE1ulvZ7sJpjlTwAOWPd', 'Daichi Yamamoto', 'daichi yamamoto', '/images/solos/daichi-yamamoto.webp', 'male', 'jpop', 'JP'),
  ('1uNnKxEFiPfhNAIPCvGRhG', 'NENE', 'nene', '/images/solos/nene.webp', 'female', 'jpop', 'JP')
) AS input(spotify_id, name, normalized, portrait, category, scene, country)
ON CONFLICT (spotify_artist_id) DO NOTHING;

COMMIT;
