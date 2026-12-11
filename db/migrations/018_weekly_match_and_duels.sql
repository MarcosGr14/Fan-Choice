BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.weekly_game_rounds (
  league text NOT NULL CHECK (league IN ('acting', 'idols', 'groups')),
  season_id text NOT NULL,
  week date NOT NULL,
  decks jsonb NOT NULL CHECK (jsonb_typeof(decks) = 'object'),
  PRIMARY KEY (league, season_id, week)
);

CREATE TABLE IF NOT EXISTS public.weekly_game_votes (
  league text NOT NULL,
  season_id text NOT NULL,
  week date NOT NULL,
  participant_id uuid NOT NULL REFERENCES public.participants(id),
  day date NOT NULL,
  category text NOT NULL CHECK (category IN ('male', 'female', 'duels')),
  position int NOT NULL CHECK (position BETWEEN 0 AND 24),
  card_id text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('pass', 'match', 'super', 'duel')),
  points int NOT NULL,
  CHECK (day >= week AND day < week + 7),
  CHECK (
    (league = 'groups' AND category = 'duels' AND position < 5 AND decision = 'duel' AND points = 25)
    OR (league IN ('acting', 'idols') AND category IN ('male', 'female') AND
      ((decision = 'pass' AND points = 0) OR (decision = 'match' AND points = 25) OR (decision = 'super' AND points = 50)))
  ),
  PRIMARY KEY (league, season_id, week, participant_id, category, position),
  FOREIGN KEY (league, season_id, week) REFERENCES public.weekly_game_rounds(league, season_id, week)
);

ALTER TABLE public.weekly_game_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_game_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.weekly_game_rounds, public.weekly_game_votes FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.weekly_game_rounds, public.weekly_game_votes FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.weekly_game_rounds, public.weekly_game_votes FROM authenticated;
  END IF;
END $$;

ALTER TABLE public.acting_entries DROP CONSTRAINT IF EXISTS acting_entries_kind_check;
ALTER TABLE public.acting_entries ADD CONSTRAINT acting_entries_kind_check
  CHECK (kind IN ('daily', 'weekly', 'monthly', 'opening', 'birthday', 'dice', 'watch', 'country-discovery', 'prediction', 'match-pass')) NOT VALID;
COMMIT;

ALTER TABLE public.acting_entries VALIDATE CONSTRAINT acting_entries_kind_check;
