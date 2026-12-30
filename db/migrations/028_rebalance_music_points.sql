-- Apply before deploying. Only ballots and dice dated today in Panama are repriced.
-- Historical ballots retain their stored scores or scoring version.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.daily_vote_items
  DROP CONSTRAINT IF EXISTS ck_position_points,
  ADD CONSTRAINT ck_position_points CHECK (
    points_awarded = GREATEST(1, 6 - rank_position)
    OR points_awarded = 5 * (11 - rank_position)
    OR points_awarded = 105 - 5 * rank_position
  );

ALTER TABLE public.idol_submissions
  DROP CONSTRAINT IF EXISTS idol_submissions_scoring_version_check,
  ADD CONSTRAINT idol_submissions_scoring_version_check CHECK (scoring_version IN (1, 2, 3)),
  DROP CONSTRAINT IF EXISTS idol_submissions_ballot_size_check,
  ADD CONSTRAINT idol_submissions_ballot_size_check CHECK (
    (kind = 'favorites' AND category = 'all') OR
    (kind = 'daily' AND category IN ('male', 'female') AND jsonb_array_length(idol_ids) BETWEEN 10 AND 35)
  );

ALTER TABLE public.periodic_submissions
  DROP CONSTRAINT IF EXISTS periodic_submissions_scoring_version_check,
  ADD CONSTRAINT periodic_submissions_scoring_version_check CHECK (scoring_version IN (1, 2, 3));

UPDATE public.daily_vote_items AS item
SET points_awarded = 105 - 5 * item.rank_position
FROM public.daily_votes AS vote
WHERE item.daily_vote_id = vote.id
  AND vote.competition_date = (now() AT TIME ZONE 'America/Panama')::date
  AND item.points_awarded <> 105 - 5 * item.rank_position;

UPDATE public.idol_submissions SET scoring_version = 3
WHERE kind = 'daily' AND competition_date = (now() AT TIME ZONE 'America/Panama')::date
  AND scoring_version <> 3;

UPDATE public.periodic_submissions SET scoring_version = 3
WHERE kind IN ('weekly_artists', 'weekly_idols')
  AND submitted_date = (now() AT TIME ZONE 'America/Panama')::date
  AND scoring_version <> 3;

UPDATE public.daily_luck_rolls
SET artist_points = 50, idol_points = 50
WHERE competition_date = (now() AT TIME ZONE 'America/Panama')::date
  AND (artist_points <> 50 OR idol_points <> 50);

COMMIT;
