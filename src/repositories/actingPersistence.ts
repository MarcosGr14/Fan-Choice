import type { MusicEngagement } from '../types/musicEngagement';
import type { GameLeague, GameRound, GameVote } from '../types/weeklyGames';
import { bingoIds, bingoSeparator, bingoFrom, bingoPoints, bingoSeasonOn, type BingoAward, type BingoBoard, type BingoLeague } from '../types/bingo';
import type { Pool, PoolClient } from 'pg';
import type { ActingAward, ActingDice, ActingFrozenAward, ActingKind, ActingPerson, ActingSeason, ActingWork } from '../types/acting';

export type ActingCatalogPerson = ActingPerson & { birthday: string };

export type ActingEntry = {
  participantId: string; key: string; seasonId: string; kind: ActingKind;
  watchedOn?: string | null; mode?: import('../types/watch').WatchMode | null;
  day: string; awards: ActingAward[]; dice: ActingDice | null;
};

export type ActingSession = {
  musicEntries(seasonId: string): Promise<MusicEngagement[]>;
  saveMusicEntry(entry: MusicEngagement): Promise<void>;
  load(participantId?: string, since?: string, seasonId?: string): Promise<{ seasons: ActingSeason[]; entries: ActingEntry[]; frozenRanking: ActingFrozenAward[] | null }>;
  activeSeasonId(now: Date): Promise<string | undefined>;
  actingBingoSeasonId(day: string): Promise<string | undefined>;
  gameRound(league: GameLeague, seasonId: string, week: string): Promise<GameRound | undefined>;
  saveGameRound(round: GameRound): Promise<void>;
  gameVotes(league: GameLeague, seasonId: string, week: string, participant?: string): Promise<GameVote[]>;
  saveGameVote(vote: GameVote): Promise<void>;
  bingoBoards(league: BingoLeague, day: string): Promise<BingoBoard[]>;
  saveBingoBoard(board: BingoBoard): Promise<void>;
  bingoAwards(league: BingoLeague, from: string, through: string): Promise<BingoAward[]>;
  participants(): Promise<ActingCatalogPerson[]>;
  addParticipant(person: ActingCatalogPerson): Promise<void>;
  works(): Promise<ActingWork[]>;
  addWork(work: ActingWork): Promise<void>;
  markWeekly(workId: string): Promise<void>;
  save(entry: ActingEntry): Promise<void>;
  claim(entry: ActingEntry): Promise<void>;
  advance(name: string, now: Date, ranking: ActingFrozenAward[]): Promise<void>;
};

type Connection = Pick<PoolClient, 'query'>;

function bingoEntries(awards: BingoAward[], seasons: ActingSeason[], selected?: string | null): ActingEntry[] {
  return awards.flatMap(({ day, id, points }) => {
    const seasonId = bingoSeasonOn(day, seasons);
    return seasonId && seasonId === selected
      ? [{ day, seasonId, kind: 'bingo', key: `bingo:${day}:${id}`, participantId: '', awards: [{ id, points }], dice: null }]
      : [];
  });
}

const bingoAnswersSql = `public.bingo_boards board
  CROSS JOIN LATERAL unnest(board.answers) AS cell(value)
  CROSS JOIN LATERAL unnest(string_to_array(cell.value, '${bingoSeparator}')) AS answer(id)`;

const seasonsSql = `SELECT id, name, started_at::text AS "startedAt",
        closed_at::text AS "closedAt" FROM public.acting_seasons ORDER BY started_at DESC`;
const participantsSql = `SELECT id, name, country, category, birthday::text, portrait,
        portrait_source AS "portraitSource", joined_at AS "joinedAt" FROM public.acting_participants ORDER BY joined_at,id`;
const worksSql = `SELECT id,title,year,country,season,weekly_release AS "weeklyRelease",cast_ids AS "cast",source,
        to_jsonb(work)->>'counted_on' AS "countedOn" FROM public.acting_works AS work ORDER BY title,id`;

export type ActingRead = { participantId: string; since: string; includeWorks?: boolean } | { participantId?: never; since?: never; includeWorks?: never };
export type ActingSnapshot = Awaited<ReturnType<ActingSession['load']>> & {
  participants: ActingCatalogPerson[];
  works: ActingWork[];
};

export async function readActingSession(session: ActingSession, options: ActingRead, seasonId?: string): Promise<ActingSnapshot> {
  const data = await session.load(options.participantId, options.since, seasonId);
  return { ...data, participants: await session.participants(), works: options.participantId && !options.includeWorks ? [] : await session.works() };
}

// One statement gives the active standings and personal status a consistent MVCC
// snapshot without holding a connection while Node calculates the rankings.
export async function readActiveActing(pool: Pool, options: ActingRead): Promise<ActingSnapshot> {
  const personal = Boolean(options.participantId);
  type Row = Omit<ActingSnapshot, 'frozenRanking'> & { bingo: BingoAward[] };
  const { rows: [row] } = await pool.query<Row>(`
    WITH active AS (SELECT id, started_at FROM public.acting_seasons WHERE closed_at IS NULL)
    SELECT
      (SELECT coalesce(json_agg(s), '[]'::json) FROM (${seasonsSql}) s) AS seasons,
      (SELECT coalesce(json_agg(p), '[]'::json) FROM (${participantsSql}) p) AS participants,
      ${personal && !options.includeWorks ? "'[]'::json" : `(SELECT coalesce(json_agg(w), '[]'::json) FROM (${worksSql}) w)`} AS works,
      (SELECT coalesce(json_agg(e), '[]'::json) FROM (
        SELECT participant_id AS "participantId", entry_key AS key, season_id AS "seasonId",
               kind, day::text, watched_on::text AS "watchedOn", watch_mode AS mode, awards, ${personal ? "CASE WHEN participant_id=$2 THEN dice END" : "NULL"} AS dice
        FROM public.acting_entries
        WHERE season_id = (SELECT id FROM active)
          ${personal ? "OR day >= $3 OR (participant_id=$2 AND kind='watch')" : ""}
      ) e) AS entries,
      (SELECT coalesce(json_agg(b), '[]'::json) FROM (
        SELECT board.day::text, id, count(*)::int * $1::int AS points
        FROM ${bingoAnswersSql}
        WHERE league='acting' AND board.day >=
          (SELECT (started_at AT TIME ZONE 'America/Panama')::date - 6 FROM active)
          AND id IS NOT NULL GROUP BY board.day, id
      ) b) AS bingo`, personal ? [bingoPoints, options.participantId, options.since] : [bingoPoints]);
  const { seasons, participants, works, entries, bingo } = row;
  for (const person of participants) person.joinedAt = new Date(person.joinedAt!).toISOString();
  const selected = seasons.find(season => !season.closedAt)?.id;
  return { seasons, participants, works, frozenRanking: null,
    entries: entries.concat(bingoEntries(bingo, seasons, selected)) };
}

const catalogTableChecks = new WeakMap<Pool, { present: boolean; checkedAt: number }>();

function postgresSession(db: Connection, pool: Pool, bingoAvailable: boolean): ActingSession {
  return {
    async musicEntries(seasonId) {
      const { rows: [availability] } = await db.query<{ present: boolean }>("SELECT to_regclass('public.music_engagement') IS NOT NULL AS present");
      if (!availability.present) return [];
      return (await db.query<{ payload: MusicEngagement }>('SELECT payload FROM public.music_engagement WHERE season_id=$1', [seasonId])).rows.map(row => row.payload);
    },
    async saveMusicEntry(entry) {
      await db.query(`INSERT INTO public.music_engagement (season_id,participant_id,kind,period,payload)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (season_id,participant_id,kind,period)
        DO UPDATE SET payload=EXCLUDED.payload`, [entry.seasonId,entry.participantId,entry.kind,entry.period,JSON.stringify(entry)]);
    },
    async load(participantId, since, seasonId) {
      const { rows: seasons } = await db.query<ActingSeason>(seasonsSql);
      const selected = seasonId ?? seasons.find(season => !season.closedAt)?.id ?? null;
      const { rows: entries } = await db.query<ActingEntry>(`SELECT participant_id AS "participantId", entry_key AS key,
        season_id AS "seasonId", kind, day::text, watched_on::text AS "watchedOn", watch_mode AS mode, awards, dice FROM public.acting_entries
        WHERE season_id = $1 OR day >= $2 OR (participant_id = $3 AND kind = 'watch')`,
        [selected, since ?? null, participantId ?? null]);
      const frozenRanking = seasonId && seasons.some(season => season.id === seasonId && season.closedAt) ?
        (await db.query<{ ranking: ActingFrozenAward[] | null }>('SELECT frozen_ranking AS ranking FROM public.acting_seasons WHERE id=$1', [seasonId])).rows[0]?.ranking ?? null :
        null;
      const season = seasons.find(item => item.id === selected);
      const from = season && new Date(Date.parse(season.startedAt) - 5 * 3_600_000).toISOString().slice(0, 10);
      const bingo = from && !frozenRanking ? bingoEntries(await this.bingoAwards('acting', bingoFrom(from), '9999-12-31'), seasons, selected) : [];
      return { seasons, entries: [...entries, ...bingo], frozenRanking };
    },
    async activeSeasonId(now) {
      const { rows } = await db.query<{ id: string }>(
        'SELECT id FROM public.acting_seasons WHERE closed_at IS NULL AND started_at <= $1', [now]);
      return rows[0]?.id;
    },
    async actingBingoSeasonId(day) {
      const { rows } = await db.query<{ id: string }>(`SELECT id FROM public.acting_seasons
        WHERE started_at < $1::timestamptz + interval '168 hours'
        AND (closed_at IS NULL OR closed_at > $1::timestamptz) ORDER BY started_at LIMIT 1`,
        [day + 'T00:00:00-05:00']);
      return rows[0]?.id;
    },
    async gameRound(league, seasonId, week) {
      const { rows } = await db.query<GameRound>(`SELECT league, season_id AS "seasonId", week::text, decks
        FROM public.weekly_game_rounds WHERE league=$1 AND season_id=$2 AND week=$3`, [league, seasonId, week]);
      return rows[0];
    },
    async saveGameRound(round) {
      await db.query('INSERT INTO public.weekly_game_rounds (league,season_id,week,decks) VALUES ($1,$2,$3,$4) ON CONFLICT (league,season_id,week) DO UPDATE SET decks=EXCLUDED.decks',
        [round.league, round.seasonId, round.week, JSON.stringify(round.decks)]);
    },
    async gameVotes(league, seasonId, week, participant) {
      const { rows } = await db.query<GameVote>(`SELECT league, season_id AS "seasonId", week::text, participant_id AS "participantId",
        day::text, category, position, card_id AS "cardId", decision, points FROM public.weekly_game_votes
        WHERE league=$1 AND season_id=$2 AND week=$3 AND ($4::uuid IS NULL OR participant_id=$4)`, [league, seasonId, week, participant ?? null]);
      return rows;
    },
    async saveGameVote(vote) {
      await db.query(`INSERT INTO public.weekly_game_votes
        (league,season_id,week,participant_id,day,category,position,card_id,decision,points)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [vote.league, vote.seasonId, vote.week, vote.participantId, vote.day,
          vote.category, vote.position, vote.cardId, vote.decision, vote.points]);
    },
    async bingoBoards(league, day) {
      const { rows } = await db.query<BingoBoard>(`SELECT league, day::text, participant_id AS "participantId", questions, answers
        FROM public.bingo_boards WHERE league=$1 AND day=$2`, [league, day]);
      return rows;
    },
    async saveBingoBoard(board) {
      await db.query(`INSERT INTO public.bingo_boards (league, day, participant_id, questions, answers)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (league, day, participant_id) DO UPDATE SET answers=EXCLUDED.answers`,
        [board.league, board.day, board.participantId, board.questions, board.answers]);
    },
    async bingoAwards(league, from, through) {
      if (!bingoAvailable) return [];
      const { rows } = await db.query<BingoAward>(`SELECT board.day::text, id, count(*)::int * $4::int AS points
        FROM ${bingoAnswersSql}
        WHERE league=$1 AND board.day BETWEEN $2 AND $3 AND id IS NOT NULL GROUP BY board.day, id`,
        [league, from, through, bingoPoints]);
      return rows;
    },
    async participants() {
      let table = catalogTableChecks.get(pool);
      if (!table || Date.now() - table.checkedAt > 60_000) {
        const { rows: [result] } = await db.query<{ present: boolean }>(
          "SELECT to_regclass('public.acting_participants') IS NOT NULL AS present");
        table = { present: result.present, checkedAt: Date.now() };
        catalogTableChecks.set(pool, table);
      }
      if (!table.present) return [];
      const { rows } = await db.query<ActingCatalogPerson>(participantsSql);
      return rows.map(row => ({ ...row, joinedAt: new Date(row.joinedAt!).toISOString() }));
    },
    async addParticipant(person) {
      await db.query(`INSERT INTO public.acting_participants (id,name,country,category,birthday,portrait,portrait_source,joined_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [person.id, person.name, person.country, person.category, person.birthday,
        person.portrait, person.portraitSource, person.joinedAt]);
      catalogTableChecks.delete(pool);
    },
    async works() {
      const { rows } = await db.query<ActingWork>(worksSql);
      return rows;
    },
    async addWork(work) {
      await db.query(`INSERT INTO public.acting_works (id,title,year,country,season,cast_ids,source,counted_on,weekly_release)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [work.id,work.title,work.year,work.country,work.season,work.cast,work.source,work.countedOn,work.weeklyRelease]);
    },
    async markWeekly(workId) {
      await db.query('UPDATE public.acting_works SET weekly_release=true WHERE id=$1 AND season IS NOT NULL', [workId]);
    },
    async save(entry) {
      await db.query(`INSERT INTO public.acting_entries
        (participant_id, entry_key, season_id, kind, day, awards, dice, watched_on, watch_mode) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT (participant_id, entry_key) DO UPDATE SET awards=EXCLUDED.awards, watched_on=EXCLUDED.watched_on, watch_mode=EXCLUDED.watch_mode
        WHERE EXCLUDED.entry_key LIKE 'watch-extra:%'`,
        [entry.participantId, entry.key, entry.seasonId, entry.kind, entry.day, JSON.stringify(entry.awards), entry.dice, entry.watchedOn, entry.mode]);
    },
    async claim(entry) {
      await db.query(`UPDATE public.acting_entries SET awards=$3, dice=$4
        WHERE participant_id=$1 AND entry_key=$2 AND dice->>'pending'='true'`,
        [entry.participantId, entry.key, JSON.stringify(entry.awards), entry.dice]);
    },
    async advance(name, now, ranking) {
      await db.query('UPDATE public.acting_seasons SET closed_at=$1, frozen_ranking=$2 WHERE closed_at IS NULL', [now, JSON.stringify(ranking)]);
      await db.query('INSERT INTO public.acting_seasons (name,started_at) VALUES ($1,$2)', [name, now]);
    },
  };
}

const poolsWithBingo = new WeakSet<Pool>();

export async function withActingPostgres<T>(pool: Pool, write: boolean, work: (session: ActingSession) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query(write
      ? "BEGIN; SET LOCAL lock_timeout = '5s'; SELECT pg_advisory_xact_lock(726482)"
      : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    let bingoAvailable = poolsWithBingo.has(pool);
    if (!bingoAvailable) {
      const { rows: [row] } = await client.query<{ present: boolean }>(
        "SELECT to_regclass('public.bingo_boards') IS NOT NULL AS present");
      bingoAvailable = row.present;
      if (bingoAvailable) poolsWithBingo.add(pool);
    }
    const result = await work(postgresSession(client, pool, bingoAvailable));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export function createActingDemo(now = new Date()): ActingSession {
  const seasons: ActingSeason[] = [{ id: 'demo', name: 'Temporada inaugural', startedAt: now.toISOString(), closedAt: null }];
  const entries = new Map<string, ActingEntry>();
  const works: ActingWork[] = [];
  const participants: ActingCatalogPerson[] = [];
  const music = new Map<string, MusicEngagement>();
  const gameRounds: GameRound[] = [];
  const gameVotes: GameVote[] = [];
  const bingoBoards = new Map<string, BingoBoard>();
  const history = new Map<string, ActingFrozenAward[]>();
  const key = (entry: ActingEntry) => `${entry.participantId}/${entry.key}`;
  return {
    async musicEntries(seasonId) { return structuredClone([...music.values()].filter(row=>row.seasonId===seasonId)); },
    async saveMusicEntry(entry) { music.set(JSON.stringify([entry.seasonId,entry.participantId,entry.kind,entry.period]),structuredClone(entry)); },
    async load(participantId, since, seasonId) {
      const selected = seasonId ?? seasons.find(season => !season.closedAt)?.id;
      const bingo = bingoEntries(await this.bingoAwards('acting', '0001-01-01', '9999-12-31'), seasons, selected);
      return structuredClone({ seasons, frozenRanking: selected ? history.get(selected) ?? null : null, entries: [...entries.values()].filter(entry =>
        entry.seasonId === selected || (since && entry.day >= since) || (entry.participantId === participantId && entry.kind === 'watch')).concat(bingo) });
    },
    async activeSeasonId(now) {
      return seasons.find(season => !season.closedAt && Date.parse(season.startedAt) <= +now)?.id;
    },
    async actingBingoSeasonId(day) { return bingoSeasonOn(day, seasons); },
    async gameRound(league, seasonId, week) {
      return structuredClone(gameRounds.find(round => round.league === league && round.seasonId === seasonId && round.week === week));
    },
    async saveGameRound(round) {
      const index = gameRounds.findIndex(item => item.league === round.league && item.seasonId === round.seasonId && item.week === round.week);
      if (index === -1) gameRounds.push(structuredClone(round));
      else gameRounds[index] = structuredClone(round);
    },
    async gameVotes(league, seasonId, week, participant) {
      return structuredClone(gameVotes.filter(vote => vote.league === league && vote.seasonId === seasonId &&
        vote.week === week && (!participant || vote.participantId === participant)));
    },
    async saveGameVote(vote) { gameVotes.push(structuredClone(vote)); },
    async bingoBoards(league, day) {
      return structuredClone([...bingoBoards.values()].filter(board => board.league === league && board.day === day));
    },
    async saveBingoBoard(board) { bingoBoards.set(`${board.league}/${board.day}/${board.participantId}`, structuredClone(board)); },
    async bingoAwards(league, from, through) {
      return [...bingoBoards.values()].filter(board => board.league === league && board.day >= from && board.day <= through)
        .flatMap(board => board.answers.flatMap(bingoIds).map(id => ({ day: board.day, id, points: bingoPoints })));
    },
    async participants() { return structuredClone(participants); },
    async addParticipant(person) { participants.push(structuredClone(person)); },
    async works() { return structuredClone(works); },
    async addWork(work) { works.push(structuredClone(work)); },
    async markWeekly(workId) { const work = works.find(item => item.id === workId); if (work) work.weeklyRelease = true; },
    async save(entry) { entries.set(key(entry), structuredClone(entry)); },
    async claim(entry) { entries.set(key(entry), structuredClone(entry)); },
    async advance(name, date, ranking) {
      const active = seasons.find(season => !season.closedAt);
      if (active) {
        active.closedAt = date.toISOString();
        history.set(active.id, structuredClone(ranking));
      }
      seasons.unshift({ id: `demo-${seasons.length}`, name, startedAt: date.toISOString(), closedAt: null });
    },
  };
}
