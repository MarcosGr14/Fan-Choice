import { personalEvents } from './specialEvents';
import { modes, validDay, watchBlock, watchPoints, type WatchMode, type WatchRecord } from '../types/watch';
import { selectWeeklyHighlights } from './highlightSelection';
import { greatestClosingClimb } from './seasonGala';
import { createHash, randomInt } from 'node:crypto';
import catalog from '../data/actingCatalog.json' with { type: 'json' };
import works from '../data/actingWorks.json' with { type: 'json' };
import { readActingSession, type ActingSnapshot, type ActingCatalogPerson, type ActingEntry, type ActingSession } from '../repositories/actingPersistence';
import { actingActivityPoints, actingVotePoints, actingCap, actingCountries, actingCountryDate, actingWatchPoints, actingDicePool, actingDiceScopes, discoveryCap, type ActingAward, type ActingFrozenAward, type ActingCategory, type ActingCountry, type ActingDice, type ActingDiceScope,
  type ActingOverview, type ActingPerson, type ActingSeason, type ActingStatus, type ActingWork } from '../types/acting';

const builtInPeople = catalog as ActingCatalogPerson[];

function rosterWithPortraits(additions: ActingCatalogPerson[]) {
  return [...builtInPeople, ...additions.map(person => {
    if (person.id !== 'actor-ca00e100512cfe1e8d1f4919' || person.portrait) return person;
    return { ...person, portrait: '/acting/portraits/daisuke-sakuma.webp',
      portraitSource: 'https://mentrecording.jp/snowman/profile/detail.php?id=1002078' };
  })];
}

export async function actingRoster(session: ActingSession) {
  return rosterWithPortraits(await session.participants());
}

function admittedBy(person: ActingPerson, instant: Date) {
  return !person.joinedAt || Date.parse(person.joinedAt) <= +instant;
}

function openingRoundKey(seasonId: string, batch: string) {
  return `${seasonId}:opening-new:${batch}`;
}

function openingRounds(people: ActingCatalogPerson[], season: ActingSeason, now: Date) {
  const batches = new Map<string, string[]>();
  for (const person of people) {
    const batch = person.joinedAt;
    if (!batch || Date.parse(batch) <= Date.parse(season.startedAt) || !admittedBy(person, now)) continue;
    const ids = batches.get(batch) ?? [];
    ids.push(person.id);
    batches.set(batch, ids);
  }
  return [...batches].sort(([a], [b]) => a.localeCompare(b)).map(([id, ids]) => ({ id, ids }));
}

const workList: ActingWork[] = works.map(work => ({ ...work, countedOn: null })) as ActingWork[];
const byWork = new Map(workList.map(work => [work.id, work]));
const dayMs = 86_400_000;
const panamaOffset = -5;
const offsets = { KR: 9, CN: 8, TH: 7, JP: 9 };
const categories = ['male', 'female'] as const;

function calendarDate(now: Date, offset: number) {
  return new Date(now.getTime() + offset * 3_600_000).toISOString().slice(0, 10);
}

export function actingPeriods(now: Date) {
  const date = calendarDate(now, panamaOffset);
  const midnight = Date.parse(date);
  const weekday = new Date(midnight).getUTCDay();
  const weekStart = midnight - ((weekday + 6) % 7) * dayMs;
  return { date, week: new Date(weekStart).toISOString().slice(0, 10), month: date.slice(0, 7),
    cutoff: new Date(weekStart - 28 * dayMs).toISOString().slice(0, 10) };
}

function birthdayInstant(person: ActingCatalogPerson, year: number) {
  const date = `${year}-${person.birthday.slice(5)}`;
  const utc = new Date(date);
  if (!Number.isFinite(+utc) || utc.toISOString().slice(0, 10) !== date) return NaN;
  return +utc - offsets[person.country] * 3_600_000;
}

function birthdayEligibility(person: ActingCatalogPerson, season: ActingSeason) {
  return Math.max(Date.parse(season.startedAt), person.joinedAt ? Date.parse(person.joinedAt) : -Infinity);
}

function birthdayPoints(person: ActingCatalogPerson, season: ActingSeason, now: Date) {
  const from = birthdayEligibility(person, season);
  const until = Math.min(+now, season.closedAt ? Date.parse(season.closedAt) : Infinity);
  let points = 0;
  for (let year = new Date(from).getUTCFullYear(); year <= new Date(until + dayMs).getUTCFullYear(); year++) {
    const instant = birthdayInstant(person, year);
    if (instant >= from && instant <= until && (!season.closedAt || instant < Date.parse(season.closedAt))) points += 50;
  }
  return points;
}

function actingAwardPoints(kind: ActingEntry['kind'], points: number, season: ActingSeason) {
  if (kind !== 'watch' || season.closedAt) return points;

  // Earlier Vistos entries encode the favorite in the saved award (7 vs. 3).
  if (points === 3) return actingWatchPoints.cast;
  if (points === 7) return actingWatchPoints.cast + actingWatchPoints.favorite;
  return points;
}

function actingRanking(people: ActingCatalogPerson[], entries: ActingEntry[], season: ActingSeason, now: Date): ActingAward[] {
  const bonuses = settledPredictions(people, entries, season, now).filter(result => result.won)
    .map(result => ({ id: result.id, points: actingActivityPoints.prediction }));
  return scoreActingRanking(people, entries, season, now, bonuses);
}

function scoreActingRanking(people: ActingCatalogPerson[], entries: ActingEntry[], season: ActingSeason, now: Date, bonuses: ActingAward[] = []): ActingAward[] {
  const totals = new Map<string, number>();
  const through = season.closedAt ? new Date(Math.min(+now, Date.parse(season.closedAt) - 1)) : now;
  const date = calendarDate(through, panamaOffset);
  for (const { id, points } of bonuses) totals.set(id, (totals.get(id) ?? 0) + points);
  for (const entry of entries) {
    if (entry.seasonId !== season.id || entry.day > date || entry.kind === 'prediction') continue;
    for (const award of entry.awards) {
      totals.set(award.id, (totals.get(award.id) ?? 0) + actingAwardPoints(entry.kind, award.points, season));
    }
  }
  const byId = new Map(people.map(person => [person.id, person]));
  return people.filter(person => admittedBy(person, through)).map(person => ({
    id: person.id, points: (totals.get(person.id) ?? 0) + birthdayPoints(person, season, now),
  })).sort((a, b) => b.points - a.points || byId.get(a.id)!.name.localeCompare(byId.get(b.id)!.name, 'es') || a.id.localeCompare(b.id));
}

const discoveryCountries = Object.keys(actingCountries) as ActingCountry[];
const firstRotation = Date.parse('2026-12-14');

function weekStart(week: string) {
  return Date.parse(week + 'T00:00:00-05:00');
}

function countryOrder(people: ActingCatalogPerson[], ranking: ActingAward[]) {
  const countries = new Map(people.map(person => [person.id, person.country]));
  const order = new Map<ActingCountry, ActingAward[]>();
  for (const award of ranking) {
    const country = countries.get(award.id)!;
    const list = order.get(country) ?? [];
    list.push(award);
    order.set(country, list);
  }
  return order;
}

function predictionBaseline(people: ActingCatalogPerson[], entries: ActingEntry[], season: ActingSeason, week: string) {
  const started = Date.parse(season.startedAt);
  const beforeWeek = weekStart(week) - 1;
  return countryOrder(people, beforeWeek < started
    ? scoreActingRanking(people, [], season, new Date(started))
    : scoreActingRanking(people, entries, season, new Date(beforeWeek)));
}

function settledPredictions(people: ActingCatalogPerson[], entries: ActingEntry[], season: ActingSeason, now: Date) {
  const until = Math.min(+now, season.closedAt ? Date.parse(season.closedAt) : Infinity);
  const winnersByWeek = new Map<string, Set<string>>();
  return entries.flatMap(entry => {
    if (entry.kind !== 'prediction' || entry.seasonId !== season.id || !entry.awards[0]) return [];
    const week = actingPeriods(new Date(entry.day + 'T12:00:00Z')).week;
    const closesAt = weekStart(week) + 7 * dayMs;
    if (closesAt > until) return [];

    let winners = winnersByWeek.get(week);
    if (!winners) {
      const final = new Date(closesAt - 1);
      // Prediction payouts are excluded from both snapshots to avoid circular results.
      const previous = predictionBaseline(people, entries, season, week);
      const current = countryOrder(people, scoreActingRanking(people, entries, season, final));
      winners = new Set<string>();
      for (const [country, order] of current) {
        const startingRanks = new Map(previous.get(country)?.map(({ id }, index) => [id, index]));
        const gains = order.map(({ id }, index) => ({ id, gain: (startingRanks.get(id) ?? index) - index }));
        const best = Math.max(0, ...gains.map(row => row.gain));
        if (best > 0) for (const row of gains) if (row.gain === best) winners.add(row.id);
      }
      winnersByWeek.set(week, winners);
    }
    const id = entry.awards[0].id;
    return [{ id, week, closesAt, won: winners.has(id), participantId: entry.participantId }];
  });
}

function currentActivities(people: ActingCatalogPerson[], season: ActingSeason, entries: ActingEntry[], participant: string, week: string, now: Date) {
  const rotation = Math.floor((Date.parse(week) - firstRotation) / (7 * dayMs));
  const country = discoveryCountries[(rotation % discoveryCountries.length + discoveryCountries.length) % discoveryCountries.length];
  const initialOrder = predictionBaseline(people, entries, season, week);
  const countryRanking = countryOrder(people, actingRanking(people, entries, season, now)).get(country) ?? [];
  const selected = (kind: 'country-discovery' | 'prediction') => entries.find(entry =>
    entry.participantId === participant && entry.key === `${season.id}:${kind}:${week}`)?.awards[0]?.id ?? null;
  const previous = settledPredictions(people, entries, season, now)
    .filter(result => result.participantId === participant).sort((a, b) => b.closesAt - a.closesAt)[0];
  return { week,
    discovery: { country, eligible: countryRanking.slice(10).map(row => row.id), selected: selected('country-discovery') },
    prediction: { eligible: [...initialOrder.values()].flatMap(order => order.map(row => row.id)),
      selected: selected('prediction'), previous: previous ? { id: previous.id, week: previous.week, won: previous.won } : null },
  };
}

function actingGalaRanks(people: ActingCatalogPerson[], ranking: ActingAward[]) {
  const byId = new Map(people.map(person => [person.id, person]));
  return categories.flatMap(category => ranking.filter(row => byId.get(row.id)?.category === category)
    .map((row, index) => {
      const person = byId.get(row.id)!;
      return { league: 'acting' as const, id: row.id, name: person.name, portrait: person.portrait,
        category: category === 'male' ? 'Actores' : 'Actrices', rank: index + 1, points: row.points };
    }));
}

function actingRankingThrough(people: ActingCatalogPerson[], entries: ActingEntry[], season: ActingSeason, instant: Date) {
  if (instant < new Date(season.startedAt)) return [];
  const through = calendarDate(instant, panamaOffset);
  return actingRanking(people, entries.filter(entry => entry.day <= through), season, instant);
}

export async function actingProfilePeriods(session: ActingSession, now: Date, previousDay: string) {
  const people = await actingRoster(session);
  const { seasons, entries } = await session.load();
  const season = seasons.find(item => !item.closedAt);
  if (!season) return { current: [], baseline: [] };
  return { current: actingGalaRanks(people, actingRankingThrough(people, entries, season, now)),
    baseline: actingGalaRanks(people, actingRankingThrough(people, entries, season, new Date(previousDay + 'T23:59:59.999-05:00'))) };
}

export async function actingClosure(session: ActingSession, now: Date, expectedSeason: string) {
  const people = await actingRoster(session);
  const { seasons, entries } = await session.load();
  const season = seasons.find(item => !item.closedAt);
  if (!season || season.id !== expectedSeason) {
    throw new ActingError('ACTING_SEASON_CHANGED', 'La temporada cambió. Recarga Actuación.', 409);
  }
  const ranking: ActingFrozenAward[] = actingRankingThrough(people, entries, season, new Date(+now - 1));
  const previousDay = calendarDate(new Date(+now - 7 * dayMs), panamaOffset);
  const earlier = actingRankingThrough(people, entries, season, new Date(previousDay + 'T23:59:59.999-05:00'));
  if (ranking.length) ranking[0] = { ...ranking[0], gala: {
    closingClimb: greatestClosingClimb(actingGalaRanks(people, ranking), actingGalaRanks(people, earlier)),
  } };
  return ranking;
}

// Adjustments keep the original ledger day intact for historical rankings.
function watchFavorite(entry: ActingEntry) {
  return entry.awards.find(award => award.points === 7 ||
    award.points === watchPoints(actingWatchPoints.cast + actingWatchPoints.favorite, entry.mode ?? 'catalog'))?.id;
}

function watchRecords(entries: ActingEntry[], season?: ActingSeason): WatchRecord[] {
  const adjustments = new Map(entries.filter(e => e.kind === 'watch' && e.key.startsWith('watch-extra:'))
    .map(e => [e.participantId + '/' + e.key.slice('watch-extra:'.length), e]));
  return entries.filter(e => e.kind === 'watch' && e.key.startsWith('watch:')).map(entry => {
    const workId = entry.key.slice('watch:'.length);
    const detail = adjustments.get(entry.participantId + '/' + workId) ?? entry;
    const favoriteId = watchFavorite(entry);
    return { workId, registered: entry.day, favoriteId, cast: entry.awards.map(a => a.id),
      editable: entry.seasonId === season?.id,
      mode: detail.mode ?? null, watchedOn: detail.watchedOn ?? null };
  });
}

export async function actingProfileData(session: ActingSession, id: string, now: Date) {
  const people = await actingRoster(session);
  const person = people.find(person => person.id === id)!;
  const { seasons, entries } = await session.load();
  const active = seasons.find(season => !season.closedAt);
  const ranking = active ? actingRanking(people, entries, active, now) : [];
  const predictions = active ? settledPredictions(people, entries, active, now) : [];
  const archived = [];
  for (const season of seasons.filter(season => season.closedAt)) {
    const { frozenRanking } = await session.load(undefined, undefined, season.id);
    if (frozenRanking) archived.push({ season, ranking: frozenRanking });
  }
  function breakdownThrough(through: string) {
    const totals = new Map<string, number>();
    if (!active || through < calendarDate(new Date(active.startedAt), panamaOffset)) return totals;
    const end = new Date(Math.min(+now, Date.parse(through + 'T23:59:59.999-05:00')));
    for (const entry of entries) {
      if (entry.seasonId !== active.id || entry.day > through) continue;
      const points = entry.awards.find(award => award.id === id)?.points ?? 0;
      const source = entry.key.startsWith('holiday-dice:') || entry.key.includes(':holiday:') ? 'holiday' : entry.kind;
      if (points) totals.set(source, (totals.get(source) ?? 0) + actingAwardPoints(entry.kind, points, active));
    }
    const predictionPoints = predictions.filter(result => result.won && result.id === id && result.closesAt <= +end).length * actingActivityPoints.prediction;
    if (predictionPoints) totals.set('prediction', predictionPoints);
    const celebration = birthdayPoints(person, active, end);
    if (celebration) totals.set('celebration', celebration);
    return totals;
  }
  const today = actingPeriods(now).date;
  const views = watchRecords(entries.filter(e => e.seasonId === active?.id && e.day <= today), active)
    .filter(view => view.cast.includes(id));
  const watchStats = {
    works: new Set(views.map(view => view.workId)).size, views: views.length,
    favorites: views.filter(view => view.favoriteId === id).length,
    air: views.filter(view => view.mode === 'air').length,
    fresh: views.filter(view => view.mode === 'fresh').length,
    points: breakdownThrough(today).get('watch') ?? 0,
  };
  return { person, people, active, ranking, archived, breakdownThrough, watchStats };
}

export async function actingOverview(session: ActingSession, now: Date, seasonId?: string): Promise<ActingOverview> {
  return overviewFromSnapshot(await readActingSession(session, {}, seasonId), now, seasonId);
}

export function overviewFromSnapshot(snapshot: ActingSnapshot, now: Date, seasonId?: string): ActingOverview {
  const people = rosterWithPortraits(snapshot.participants);
  const { seasons, entries, frozenRanking } = snapshot;
  const season = (seasonId ? seasons.find(candidate => candidate.id === seasonId) : seasons.find(candidate => !candidate.closedAt)) ?? null;
  const ranking = frozenRanking ?? (season ? actingRanking(people, entries, season, now) : []);
  // The home page already has the entries for both snapshots in this transaction.
  let weekly: ActingOverview['weekly'];
  if (season && !season.closedAt && !seasonId) {
    const { date, week } = actingPeriods(now);
    const lastSunday = new Date(Date.parse(week + 'T00:00:00-05:00') - 1);
    const baseline = actingRankingThrough(people, entries, season, lastSunday);
    weekly = { from: week, through: date,
      highlights: selectWeeklyHighlights(actingGalaRanks(people, ranking), actingGalaRanks(people, baseline)) };
  }
  const celebrations = season && !season.closedAt ? people.flatMap(person => {
    const date = calendarDate(now, offsets[person.country]);
    return date.slice(5) === person.birthday.slice(5) &&
      birthdayInstant(person, Number(date.slice(0, 4))) >= birthdayEligibility(person, season)
      ? [{ id: person.id, date }] : [];
  }) : [];
  return { available: true, season, seasons, weekly, people: people.filter(person => admittedBy(person, now))
    .map(({ id, name, country, category, portrait, portraitSource, joinedAt, originCountry }) =>
      ({ id, name, country, category, portrait, portraitSource, joinedAt, originCountry })), ranking, closingClimb: frozenRanking?.[0]?.gala?.closingClimb, celebrations, works: [...workList, ...snapshot.works].sort((a, b) => a.title.localeCompare(b.title, 'es')) };
}

type Periods = ReturnType<typeof actingPeriods>;
function currentStatus(people: ActingCatalogPerson[], season: ActingSeason | undefined, entries: ActingEntry[], participant: string, accountBirthday: string | undefined, periods: Periods, now: Date): ActingStatus {
  const { date, week, month, cutoff } = periods;
  const own = entries.filter(entry => entry.participantId === participant);
  const views = watchRecords(own, season);
  const events = season ? personalEvents(date, accountBirthday) : [];
  const holiday = events.find(event => event.id.startsWith('holiday:')) ?? null;
  const dice = own.filter(entry => entry.kind === 'dice' && !entry.key.startsWith('holiday-dice:') && entry.day >= week && entry.day <= date);
  const counts = new Map<string, number>();
  for (const entry of entries) {
    if (!['daily', 'weekly', 'monthly'].includes(entry.kind) || entry.day < cutoff || entry.day >= week) continue;
    for (const { id } of entry.awards) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const discovery = Object.keys(actingCountries).flatMap(country => categories.flatMap(category => {
    const pool = people.filter(person => admittedBy(person, now) && person.country === country && person.category === category);
    const median = pool.map(person => counts.get(person.id) ?? 0).sort((a, b) => a - b)[Math.ceil(pool.length / 2) - 1];
    return pool.filter(person => (counts.get(person.id) ?? 0) <= median).map(person => person.id);
  }));
  const start = season ? calendarDate(new Date(season.startedAt), panamaOffset) : '';
  const ballots = own.filter(entry => entry.seasonId === season?.id &&
    ((entry.kind === 'opening' && !entry.key.startsWith(`${season?.id}:opening-new:`)) || (entry.kind === 'monthly' && entry.key.includes(`:monthly:${month}:`)) ||
      ((entry.kind === 'weekly' || entry.kind === 'ultimate') && entry.day >= week) || ((entry.kind === 'birthday' || entry.kind === 'daily') && entry.day === date)));
  return { date, week, month, seasonId: season?.id ?? null,
    opening: Boolean(season && date >= start && Date.parse(date) < Date.parse(start) + 7 * dayMs),
    birthday: events.some(event => event.id.startsWith('birthday:')),
    holiday, extraHoliday: date === '2026-12-25' && season ? personalEvents('2026-12-24', undefined)[0] : null, holidayDice: own.find(entry => entry.key === `holiday-dice:${date}`)?.dice ?? null,
    openingRounds: season ? openingRounds(people, season, now).filter(round =>
      !own.some(entry => entry.seasonId === season.id && entry.key === openingRoundKey(season.id, round.id))) : [],
    submitted: own.filter(entry => entry.seasonId === season?.id).map(entry => entry.key),
    ballots: Object.fromEntries(ballots.map(entry => [entry.key, entry.awards])),
    watched: views.map(view => view.workId), views,
    dice: dice.find(entry => entry.day === date)?.dice ?? null,
    diceExcluded: dice.flatMap(entry => entry.awards.map(award => award.id)), discovery,
    activities: season ? currentActivities(people, season, entries, participant, week, now) : null };
}

export async function actingStatus(session: ActingSession, participant: string, birthday: string | undefined, now: Date) {
  const snapshot = await readActingSession(session, { participantId: participant, since: actingPeriods(now).cutoff });
  return statusFromSnapshot(snapshot, participant, birthday, now);
}

export function statusFromSnapshot(snapshot: ActingSnapshot, participant: string, birthday: string | undefined, now: Date) {
  const periods = actingPeriods(now);
  const people = rosterWithPortraits(snapshot.participants);
  const { seasons, entries } = snapshot;
  return currentStatus(people, seasons.find(season => !season.closedAt), entries, participant, birthday, periods, now);
}

export class ActingError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}
function validateIds(value: unknown, eligible: readonly string[], limit: number, min = 1): string[] {
  if (!Array.isArray(value) || value.length < min || value.length > limit ||
      value.some(id => typeof id !== 'string' || !eligible.includes(id)) || new Set(value).size !== value.length) {
    throw new ActingError('ACTING_SELECTION', 'Revisa el cupo y elige participantes distintos que pertenezcan a esta categoría.');
  }
  return value;
}

export async function submitActing(session: ActingSession, participantId: string, birthday: string | undefined, now: Date, body: unknown,
  roll = () => randomInt(1, 7)) {
  if (!body || typeof body !== 'object') throw new ActingError('ACTING_ACTION', 'Solicitud de Actuación inválida.');
  const { kind, country, category, ids, discovery, workId, completed, favoriteId, expected, batch, id, week: submittedWeek } = body as Record<string, unknown>;
  const periods = actingPeriods(now);
  const people = await actingRoster(session);
  const { seasons, entries } = await session.load(participantId, periods.cutoff);
  const season = seasons.find(candidate => !candidate.closedAt);
  if (!season) throw new ActingError('ACTING_SEASON', 'Actuación está entre temporadas.', 409);
  const status = currentStatus(people, season, entries, participantId, birthday, periods, now);
  const { date, week, month } = status;
  if (expected !== undefined && expected !== `${season.id}:${date}`) {
    throw new ActingError('ACTING_PERIOD_CHANGED', 'Cambió el día o la temporada. Actualiza la página y revisa tu selección.', 409);
  }
  const entry: ActingEntry = { participantId, key: '', seasonId: season.id, kind: 'dice', day: date, awards: [], dice: null };
  const scope = country as ActingCountry;
  const gender = category as ActingCategory;
  const activePeople = people.filter(person => admittedBy(person, now));
  const pool = activePeople.filter(person => (kind === 'ultimate' || kind === 'holiday' || person.country === scope) && person.category === gender &&
    (kind !== 'opening' || admittedBy(person, new Date(season.startedAt)))).map(person => person.id);
  const festive = (body as Record<string, unknown>).festive === true;
  if (festive && status.holiday?.kind !== 'roll' && status.extraHoliday?.kind !== 'roll') {
    throw new ActingError('ACTING_CLOSED', 'La tirada festiva no está activa.', 409);
  }
  const diceKey = festive ? `holiday-dice:${date}` : `dice:${date}`;
  const activeDice = festive ? status.holidayDice : status.dice;
  const excluded = festive ? [] : status.diceExcluded;
  const dicePoints = festive ? (status.extraHoliday ?? status.holiday)!.points : 15;

  if (kind === 'new-opening') {
    const round = openingRounds(people, season, now).find(item => item.id === batch);
    if (!round) throw new ActingError('ACTING_CLOSED', 'Esta ronda de favoritos nuevos no está disponible.', 409);
    entry.key = openingRoundKey(season.id, round.id);
    if (status.submitted.includes(entry.key)) throw new ActingError('ACTING_DUPLICATE', 'Ya respondiste a esta ronda.', 409);
    entry.kind = 'opening';
    entry.awards = validateIds(ids, round.ids, round.ids.length, 0)
      .map(id => ({ id, points: actingVotePoints('opening', 0, 0) }));
  } else if (kind === 'country-discovery' || kind === 'prediction') {
    if (submittedWeek !== week) throw new ActingError('ACTING_PERIOD_CHANGED', 'La semana cambió. Recarga Actuación.', 409);
    const activity = kind === 'country-discovery' ? status.activities!.discovery : status.activities!.prediction;
    if (activity.selected) throw new ActingError('ACTING_DUPLICATE', 'Ya participaste en esta actividad esta semana.', 409);
    if (typeof id !== 'string' || !activity.eligible.includes(id)) {
      throw new ActingError('ACTING_SELECTION', 'Elige a un intérprete disponible para esta actividad.');
    }
    entry.kind = kind;
    entry.key = `${season.id}:${kind}:${week}`;
    entry.awards = [{ id, points: kind === 'country-discovery' ? actingActivityPoints[kind] : 0 }];
  } else if (kind === 'watch' || kind === 'watch-update') {
    const work = typeof workId === 'string' ? byWork.get(workId) ?? (await session.works()).find(candidate => candidate.id === workId) : undefined;
    if (!work) throw new ActingError('ACTING_WORK', 'No encontramos esa obra en el catálogo.');
    const previous = status.views.find(view => view.workId === work.id);
    if (kind === 'watch-update' ? !previous?.editable : !!previous) {
      throw new ActingError('ACTING_DUPLICATE', 'Esta visualización ya está registrada o no admite ajustes.', 409);
    }
    if (work.countedOn && work.countedOn > actingCountryDate(now, work.country)) {
      throw new ActingError('ACTING_WATCH_NOT_RELEASED', 'La película o el episodio final todavía no se ha estrenado.');
    }
    if (completed !== true) throw new ActingError('ACTING_WATCH_INCOMPLETE', 'Confirma que terminaste la obra.');
    // Old clients only submitted completion. Never infer an old record's viewing date.
    const { watchedOn = previous ? undefined : date, mode = previous ? undefined : 'catalog', followedWeekly } = body as Record<string, unknown>;
    if (!validDay(watchedOn) || typeof mode !== 'string' || !Object.hasOwn(modes, mode)) {
      throw new ActingError('ACTING_WATCH_WINDOW', 'Revisa la fecha y modalidad.');
    }
    const chosen = mode as WatchMode;
    const block = watchBlock(work, watchedOn, previous?.registered ?? date, chosen);
    if (block) throw new ActingError('ACTING_WATCH_WINDOW', block);
    if (chosen === 'air' && followedWeekly !== true) {
      throw new ActingError('ACTING_WATCH_INCOMPLETE', 'Confirma que seguiste la emisión semanal.');
    }
    if (favoriteId !== undefined && (previous || work.cast.length < 2 || typeof favoriteId !== 'string' || !work.cast.includes(favoriteId))) {
      throw new ActingError('ACTING_WATCH_FAVORITE', 'Revisa el favorito. En registros anteriores se conserva la elección original.');
    }
    entry.kind = 'watch';
    entry.mode = chosen;
    entry.watchedOn = watchedOn;
    entry.key = (previous ? 'watch-extra:' : 'watch:') + work.id;
    const favorite = previous ? previous.favoriteId : favoriteId;
    const original = previous ? entries.find(item => item.participantId === participantId && item.key === 'watch:' + work.id) : undefined;
    entry.awards = (previous?.cast ?? work.cast).map(id => {
      const base = actingWatchPoints.cast + (id === favorite ? actingWatchPoints.favorite : 0);
      const oldPoints = original?.awards.find(award => award.id === id)?.points ?? 0;
      return { id, points: watchPoints(base, chosen) - (original ? actingAwardPoints('watch', oldPoints, season) : 0) };
    });
    if (chosen === 'air' && work.weeklyRelease !== true) await session.markWeekly(work.id);
  } else if (kind === 'roll') {
    if (activeDice) return status;
    const scopes: ActingDiceScope[] = (Object.keys(actingCountries) as ActingCountry[]).flatMap(country =>
      categories.map(category => ({ country, category, quota: 2 })));
    const face = roll();
    if (face < 4) {
      const counts = new Map<string, number>();
      for (const old of entries) {
        if (old.kind !== 'dice' || old.key.startsWith('holiday-dice:') !== festive || old.seasonId !== season.id) continue;
        for (const { id } of old.awards) counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      const previouslyAwarded = new Set(excluded);
      entry.awards = scopes.flatMap(scope => actingDicePool(activePeople, scope, excluded, true)
        .map(({ id }) => ({ id, repeat: Number(previouslyAwarded.has(id)), count: counts.get(id) ?? 0, random: randomInt(1_000_000) }))
        .sort((a, b) => a.repeat - b.repeat || a.count - b.count || a.random - b.random).slice(0, scope.quota)
        .map(({ id }) => ({ id, points: dicePoints })));
    }
    entry.key = diceKey;
    entry.dice = { scopes, face, awards: entry.awards, pending: face >= 4 };
  } else if (kind === 'claim') {
    const pending = activeDice;
    if (!pending?.pending) throw new ActingError('ACTING_DICE', 'No hay una tirada pendiente de elegir.', 409);
    const previous = entries.find(old => old.participantId === participantId && old.key === diceKey)!;
    const scopes = actingDiceScopes(pending);
    const quota = scopes.reduce((sum, scope) => sum + scope.quota, 0);
    const byId = new Map(activePeople.map(person => [person.id, person]));
    const chosen = validateIds(ids, [...byId.keys()], quota, quota);
    const awards = scopes.flatMap(scope => {
      const ids = chosen.filter(id => {
        const person = byId.get(id)!;
        return person.country === scope.country && person.category === scope.category;
      });
      const eligible = actingDicePool(activePeople, scope, excluded, 'scopes' in pending).map(person => person.id);
      return validateIds(ids, eligible, scope.quota, scope.quota).map(id => ({ id, points: dicePoints }));
    });
    const dice: ActingDice = { ...pending, pending: false, awards };
    const claimed = { ...previous, awards, dice };
    await session.claim(claimed);
    return currentStatus(people, season, entries.map(old => old === previous ? claimed : old), participantId, birthday, periods, now);
  } else {
    if (kind !== 'daily' && kind !== 'weekly' && kind !== 'ultimate' && kind !== 'monthly' && kind !== 'opening' && kind !== 'birthday' && kind !== 'holiday') {
      throw new ActingError('ACTING_ACTION', 'Tipo de voto desconocido.');
    }
    if (!pool.length) throw new ActingError('ACTING_CATEGORY', 'Elige un país y una categoría.');
    if ((kind === 'opening' && !status.opening) || (kind === 'birthday' && !status.birthday) ||
        (kind === 'holiday' && status.holiday?.kind !== 'gift')) {
      throw new ActingError('ACTING_CLOSED', 'La votación especial no está activa.', 409);
    }
    const period = kind === 'daily' || kind === 'birthday' || kind === 'holiday' ? date : kind === 'weekly' || kind === 'ultimate' ? week : kind === 'monthly' ? month : 'season';
    // The existing birthday ledger stores personal gifts. Distinct keys separate holidays and preserve past awards.
    entry.kind = kind === 'holiday' ? 'birthday' : kind;
    entry.key = `${season.id}:${kind}:${period}:${kind === 'ultimate' || kind === 'holiday' ? 'global' : scope}:${gender}`;
    if (status.submitted.includes(entry.key)) throw new ActingError('ACTING_DUPLICATE', 'Ya guardaste tu selección para esta categoría.', 409);
    const cap = Math.min(pool.length, actingCap(scope, gender, kind, status.holiday));
    const reserve = kind === 'weekly' ? discoveryCap(cap) : 0;
    const main = validateIds(ids, pool, cap - reserve, 0);
    const extra = validateIds(discovery ?? [], pool.filter(id => status.discovery.includes(id) && !main.includes(id)), reserve, 0);
    if (!main.length && !extra.length) throw new ActingError('ACTING_SELECTION', 'Elige al menos una persona.');
    entry.awards = main.map((id, rank) => ({ id, points: actingVotePoints(kind, rank, cap - reserve, status.holiday) }));
    entry.awards.push(...extra.map(id => ({ id, points: 20 })));
  }
  await session.save(entry);
  return currentStatus(people, season, [...entries.filter(old => old.participantId !== participantId || old.key !== entry.key), entry], participantId, birthday, periods, now);
}


export async function addActingWork(session: ActingSession, body: unknown) {
  if (!body || typeof body !== 'object') throw new ActingError('ACTING_WORK', 'Obra inválida.');
  const { title, country, season, cast, source, countedOn } = body as Partial<ActingWork>;
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (!cleanTitle || cleanTitle.length > 120 ||
      !country || !Object.hasOwn(actingCountries, country) ||
      (season !== null && (!Number.isInteger(season) || season! < 1 || season! > 99))) {
    throw new ActingError('ACTING_WORK', 'Revisa el título, país y número de temporada.');
  }
  if (!validDay(countedOn) || countedOn < '1888-01-01' || countedOn > '2200-12-31') {
    throw new ActingError('ACTING_WATCH_WINDOW', 'Introduce una fecha válida de estreno o episodio final.');
  }
  const { weeklyRelease } = body as Partial<ActingWork>;
  if (weeklyRelease !== undefined && (typeof weeklyRelease !== 'boolean' || (!season && weeklyRelease))) {
    throw new ActingError('ACTING_WORK', 'Revisa el tipo de emisión.');
  }
  const year = Number(countedOn.slice(0, 4));
  const normalized = (value: string) => value.normalize('NFKD').toLowerCase().replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{Letter}\p{Number}]+/gu, '');
  if (!normalized(cleanTitle) || typeof source !== 'string' || source.length > 1000 ||
      !URL.canParse(source) || new URL(source).protocol !== 'https:' || new URL(source).username || new URL(source).password) {
    throw new ActingError('ACTING_WORK_SOURCE', 'Incluye un título y un enlace HTTPS al reparto acreditado.');
  }
  const key = (value: string, release: number, part: number | null) => `${normalized(value)}:${part === null ? 'film:' + release : 'season:' + part}`;
  const workKey = key(cleanTitle, year, season!);
  const existing = [...workList, ...await session.works()];
  if (existing.some(work => key(work.title, work.year, work.season) === workKey)) {
    throw new ActingError('ACTING_WORK_DUPLICATE', 'Esta película o temporada ya está en el catálogo.', 409);
  }
  const people = (await actingRoster(session)).filter(person => admittedBy(person, new Date()));
  const castIds = validateIds(cast, people.map(person => person.id), people.length);
  const id = 'work-' + createHash('sha256').update(workKey).digest('hex').slice(0, 32);
  await session.addWork({ id, title: cleanTitle, year, country, season: season!, cast: castIds, source, countedOn, weeklyRelease });
  return { id };
}

export async function addActingParticipant(session: ActingSession, body: unknown, now: Date) {
  const { name, country, category, birthday, portrait, portraitSource } = (body ?? {}) as Record<string, unknown>;
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const normalize = (value: string) => value.normalize('NFKD').toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu, '');
  if (!normalize(cleanName) || cleanName.length > 150 || typeof country !== 'string' ||
      !Object.hasOwn(actingCountries, country) || (category !== 'male' && category !== 'female')) {
    throw new ActingError('ACTING_PARTICIPANT', 'Introduce el nombre, el país y la categoría del participante.');
  }
  if (typeof birthday !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birthday) || !Number.isFinite(Date.parse(birthday)) ||
      new Date(birthday).toISOString().slice(0, 10) !== birthday || birthday > now.toISOString().slice(0, 10) || birthday < '1900-01-01') {
    throw new ActingError('ACTING_PARTICIPANT_BIRTHDAY', 'Introduce una fecha de nacimiento válida.');
  }
  function optionalHttps(value: unknown) {
    if (value === undefined || value === '') return null;
    const url = typeof value === 'string' && value.length <= 1000 && URL.canParse(value) ? new URL(value) : null;
    if (!url || url.protocol !== 'https:' || url.username || url.password) {
      throw new ActingError('ACTING_PARTICIPANT_URL', 'Los enlaces del retrato y de su fuente deben ser HTTPS.');
    }
    return url.href;
  }
  const image = optionalHttps(portrait);
  const source = optionalHttps(portraitSource);
  const people = await actingRoster(session);
  const normalizedName = normalize(cleanName);
  if (people.some(person => person.country === country && person.category === category &&
      person.birthday === birthday && normalize(person.name) === normalizedName)) {
    throw new ActingError('ACTING_PARTICIPANT_DUPLICATE', 'Este participante ya está en el catálogo.', 409);
  }
  const id = 'actor-' + createHash('sha256').update(JSON.stringify([country, category, birthday, normalizedName])).digest('hex').slice(0, 24);
  await session.addParticipant({ id, name: cleanName, country: country as ActingCountry, category, birthday,
    portrait: image, portraitSource: source, joinedAt: now.toISOString() });
  return { id };
}
