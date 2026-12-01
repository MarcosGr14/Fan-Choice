BEGIN;
SET LOCAL lock_timeout = '5s';

-- Railway accesses Postgres directly with the database owner connection.
-- Keep league tables private to that backend, with no anonymous policies.
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artists_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_vote_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_listening_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

COMMIT;
