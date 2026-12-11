import type { Pool, PoolClient } from 'pg';
import type { ActingAward, ActingDice, ActingFrozenAward, ActingKind, ActingPerson, ActingSeason, ActingWork } from '../types/acting';

export type ActingCatalogPerson = ActingPerson & { birthday: string };

export type ActingEntry = {
  participantId: string; key: string; seasonId: string; kind: ActingKind;
  day: string; awards: ActingAward[]; dice: ActingDice | null;
};

export type ActingSession = {
  load(participantId?: string, since?: string, seasonId?: string): Promise<{ seasons: ActingSeason[]; entries: ActingEntry[]; frozenRanking: ActingFrozenAward[] | null }>;
  participants(): Promise<ActingCatalogPerson[]>;
  addParticipant(person: ActingCatalogPerson): Promise<void>;
  works(): Promise<ActingWork[]>;
  addWork(work: ActingWork): Promise<void>;
  save(entry: ActingEntry): Promise<void>;
  claim(entry: ActingEntry): Promise<void>;
  advance(name: string, now: Date, ranking: ActingFrozenAward[]): Promise<void>;
};

type Connection = Pick<PoolClient, 'query'>;

const catalogTableChecks = new WeakMap<Pool, { present: boolean; checkedAt: number }>();

function postgresSession(db: Connection, pool: Pool): ActingSession {
  return {
    async load(participantId, since, seasonId) {
      const { rows: seasons } = await db.query<ActingSeason>(`SELECT id, name, started_at::text AS "startedAt",
        closed_at::text AS "closedAt" FROM public.acting_seasons ORDER BY started_at DESC`);
      const selected = seasonId ?? seasons.find(season => !season.closedAt)?.id ?? null;
      const { rows: entries } = await db.query<ActingEntry>(`SELECT participant_id AS "participantId", entry_key AS key,
        season_id AS "seasonId", kind, day::text, awards, dice FROM public.acting_entries
        WHERE season_id = $1 OR day >= $2 OR (participant_id = $3 AND kind = 'watch')`,
        [selected, since ?? null, participantId ?? null]);
      const frozenRanking = seasonId && seasons.some(season => season.id === seasonId && season.closedAt) ?
        (await db.query<{ ranking: ActingFrozenAward[] | null }>('SELECT frozen_ranking AS ranking FROM public.acting_seasons WHERE id=$1', [seasonId])).rows[0]?.ranking ?? null :
        null;
      return { seasons, entries, frozenRanking };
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
      const { rows } = await db.query<ActingCatalogPerson>(`SELECT id, name, country, category, birthday::text, portrait,
        portrait_source AS "portraitSource", joined_at AS "joinedAt" FROM public.acting_participants ORDER BY joined_at,id`);
      return rows.map(row => ({ ...row, joinedAt: new Date(row.joinedAt!).toISOString() }));
    },
    async addParticipant(person) {
      await db.query(`INSERT INTO public.acting_participants (id,name,country,category,birthday,portrait,portrait_source,joined_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [person.id, person.name, person.country, person.category, person.birthday,
        person.portrait, person.portraitSource, person.joinedAt]);
      catalogTableChecks.delete(pool);
    },
    async works() {
      const { rows } = await db.query<ActingWork>(`SELECT id,title,year,country,season,cast_ids AS "cast",source,
        to_jsonb(work)->>'counted_on' AS "countedOn" FROM public.acting_works AS work ORDER BY title,id`);
      return rows;
    },
    async addWork(work) {
      await db.query(`INSERT INTO public.acting_works (id,title,year,country,season,cast_ids,source,counted_on)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [work.id,work.title,work.year,work.country,work.season,work.cast,work.source,work.countedOn]);
    },
    async save(entry) {
      await db.query(`INSERT INTO public.acting_entries
        (participant_id, entry_key, season_id, kind, day, awards, dice) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [entry.participantId, entry.key, entry.seasonId, entry.kind, entry.day, JSON.stringify(entry.awards), entry.dice]);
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

export async function withActingPostgres<T>(pool: Pool, write: boolean, work: (session: ActingSession) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query(write ? 'BEGIN' : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    if (write) {
      await client.query("SET LOCAL lock_timeout = '5s'");
      await client.query('SELECT pg_advisory_xact_lock(726482)');
    }
    const result = await work(postgresSession(client, pool));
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
  const history = new Map<string, ActingFrozenAward[]>();
  const key = (entry: ActingEntry) => `${entry.participantId}/${entry.key}`;
  return {
    async load(participantId, since, seasonId) {
      const selected = seasonId ?? seasons.find(season => !season.closedAt)?.id;
      return structuredClone({ seasons, frozenRanking: selected ? history.get(selected) ?? null : null, entries: [...entries.values()].filter(entry =>
        entry.seasonId === selected || (since && entry.day >= since) || (entry.participantId === participantId && entry.kind === 'watch')) });
    },
    async participants() { return structuredClone(participants); },
    async addParticipant(person) { participants.push(structuredClone(person)); },
    async works() { return structuredClone(works); },
    async addWork(work) { works.push(structuredClone(work)); },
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
