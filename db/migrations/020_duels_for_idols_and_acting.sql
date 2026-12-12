BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.weekly_game_rounds
  DROP CONSTRAINT weekly_game_rounds_league_check,
  ADD CONSTRAINT weekly_game_rounds_league_check
    CHECK (league IN ('acting', 'idols', 'groups', 'acting-duels', 'idol-duels')) NOT VALID;

ALTER TABLE public.weekly_game_votes
  DROP CONSTRAINT weekly_game_votes_check1,
  ADD CONSTRAINT weekly_game_votes_check1 CHECK (
    (league IN ('groups', 'acting-duels', 'idol-duels') AND category = 'duels'
      AND position < 5 AND decision = 'duel' AND points = 25)
    OR (league IN ('acting', 'idols') AND category IN ('male', 'female') AND
      ((decision = 'pass' AND points = 0) OR (decision = 'match' AND points = 25) OR (decision = 'super' AND points = 50)))
  ) NOT VALID;

ALTER TABLE public.acting_entries
  DROP CONSTRAINT acting_entries_kind_check,
  ADD CONSTRAINT acting_entries_kind_check
    CHECK (kind IN ('daily', 'weekly', 'monthly', 'opening', 'birthday', 'dice', 'watch',
      'country-discovery', 'prediction', 'match-pass', 'duels')) NOT VALID;

COMMIT;
