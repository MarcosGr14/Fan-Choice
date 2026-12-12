BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.bingo_boards (
  league text NOT NULL CHECK (league IN ('acting', 'idols')),
  day date NOT NULL CHECK (EXTRACT(ISODOW FROM day) = 3),
  participant_id uuid NOT NULL REFERENCES public.participants(id),
  questions integer[] NOT NULL CHECK (cardinality(questions) = 9),
  answers text[] NOT NULL CHECK (cardinality(answers) = 9),
  PRIMARY KEY (league, day, participant_id)
);

ALTER TABLE public.bingo_boards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bingo_boards FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.bingo_boards FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.bingo_boards FROM authenticated;
  END IF;
END $$;

COMMIT;
