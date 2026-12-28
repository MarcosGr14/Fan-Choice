import actingCatalog from '../data/actingCatalog.json' with { type: 'json' };
import { IDOLS } from '../data/idols';
import { actingIdolLinks, artistIdolLinks, misamoMembers } from '../data/profileLinks';
import type { LeagueStore } from '../repositories/leagueStore';
import { intakeGroups } from '../data/musicIntake';
import { actingCountries, actingOriginLabel, type ActingAward, type ActingPerson, type ActingSeason } from '../types/acting';
import type { PointSource, CompetitorProfile, ProfileParticipation, ProfileSeason, ProfileTarget } from '../types/competitorProfile';
import type { Artist, Category, Season } from '../types';
import { actingPeriods, actingProfileData, actingRoster } from './actingLeague';
import { rankIdols } from './idolService';
import type { BingoAward } from '../types/bingo';

const actingPeople = actingCatalog as ActingPerson[];
const idByActing = new Map(actingPeople.map(person => [person.id, person]));
const idByIdol = new Map(IDOLS.map(person => [person.id, person]));
const identityName = (name: string) => name.normalize('NFKD').toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu, '');
const categoryLabel = (category: Category) => category === 'male' ? 'Hombres' : 'Mujeres';
const categories = ['male', 'female'] as const;

function artistIdol(artist: Artist) {
  if (artist.artistType !== 'soloist') return undefined;
  const idol = idByIdol.get(artistIdolLinks[artist.spotifyArtistId]);
  return idol?.category === artist.category ? idol : undefined;
}

function resolveProfile(artists: Artist[], target: ProfileTarget, addedActor?: ActingPerson) {
  let artist = target.league === 'artist' ? artists.find(item => item.id === target.id) : undefined;
  const actingEntry = target.league === 'acting' ? idByActing.get(target.id) ?? addedActor : undefined;
  const idol = target.league === 'idol' ? idByIdol.get(target.id)
    : artist ? artistIdol(artist) : actingEntry ? idByIdol.get(actingIdolLinks[actingEntry.id]) : undefined;
  if (!artist && !idol && !actingEntry) return null;
  if (!artist && idol) artist = artists.find(item => artistIdol(item)?.id === idol.id);
  const actor = actingEntry ?? (idol && actingPeople.find(item => actingIdolLinks[item.id] === idol.id));
  return { artist, idol, actor };
}

function shift(day: string, amount: number) {
  return new Date(Date.parse(day) + amount * 86_400_000).toISOString().slice(0, 10);
}

type PointSnapshot = { points: number; sources: PointSource[] };
const zeroPoints: PointSnapshot = { points: 0, sources: [] };

export function weeklyProfile(now: Date, start: string, snapshotThrough: (date: string) => PointSnapshot) {
  const { date, week } = actingPeriods(now);
  const totals = new Map<string, PointSnapshot>();
  function totalAt(day: string) {
    if (day < start) return zeroPoints;
    const cached = totals.get(day);
    if (cached) return cached;
    const snapshot = snapshotThrough(day);
    totals.set(day, snapshot);
    return snapshot;
  }
  const pointsIn = (from: string, through: string) => totalAt(through).points - totalAt(shift(from, -1)).points;
  const weeks = Array.from({ length: 6 }, (_, index) => {
    const from = shift(week, (index - 5) * 7);
    const through = index === 5 ? date : shift(from, 6);
    const begin = totalAt(shift(from, -1));
    const end = totalAt(through);
    const byLabel = new Map(end.sources.map(item => [item.label, item.points]));
    for (const item of begin.sources) byLabel.set(item.label, (byLabel.get(item.label) ?? 0) - item.points);
    return { from, through, points: end.points - begin.points,
      sources: [...byLabel].filter(([, points]) => points !== 0).map(([label, points]) => ({ label, points })) };
  }).filter(row => row.through >= start);
  const earlier = shift(week, -14);
  const comparison = start <= earlier ? { points: pointsIn(week, date),
    previous: pointsIn(earlier, shift(date, -14)) } : null;
  return { weeks, comparison };
}

const emptyWeekly = { weeks: [], comparison: null };

async function artistParticipation(store: LeagueStore, artist: Artist, now: Date): Promise<ProfileParticipation> {
  const season = store.getActiveSeason();
  const read = (date?: string) => {
    const ranking = store.computeCumulativeStandings(date, now);
    return categories.flatMap(category => {
      const row = (category === 'male' ? ranking.maleStats : ranking.femaleStats).find(item => item.artist.id === artist.id);
      return row ? [{ row, category }] : [];
    });
  };
  const rows = season ? read() : [];
  const first = rows[0]?.row;
  const current = first && season ? { id: season.id, name: season.name, points: first.cumulativePoints,
    places: rows.map(({ row, category }) => ({ label: categoryLabel(category), rank: row.currentRank })) } : null;
  const history = new Map<string, ProfileSeason>();
  for (const row of await store.artistProfileHistory(artist.id)) {
    const entry = history.get(row.seasonId) ?? { id: row.seasonId, name: row.name, points: row.points, places: [] };
    entry.places.push({ label: categoryLabel(row.category), rank: row.rank });
    history.set(row.seasonId, entry);
  }
  const start = season && (artist.eligibilityEffectiveDate > season.startDate ? artist.eligibilityEffectiveDate : season.startDate);
  const snapshot = (row: typeof first): PointSnapshot => {
    if (!row) return zeroPoints;
    const weekly = row.weeklyVotePoints ?? 0;
    const monthly = row.monthlyVotePoints ?? 0;
    return { points: row.cumulativePoints, sources: [
      { label: 'Voto diario', points: row.cumulativeVotePoints - weekly - monthly },
      { label: 'Mega Voto', points: weekly },
      { label: 'Favorito mensual', points: monthly },
      { label: 'Bonus de escucha', points: row.cumulativeBonusPoints },
      { label: 'Escuchando semanal', points: row.engagementPoints ?? 0 },
      { label: 'Suerte diaria', points: row.luckPoints ?? 0 },
      { label: 'Favoritos de apertura', points: row.openingPoints ?? 0 },
      { label: 'Duelos de grupos', points: row.gamePoints ?? 0 },
      { label: 'Eventos', points: row.eventPoints ?? 0 },
    ] };
  };
  const series = start && current ? weeklyProfile(now, start, date => snapshot(read(date)[0]?.row)) : emptyWeekly;
  return { league: 'artist', current, history: [...history.values()], ...series, breakdown: snapshot(first).sources };
}

export function currentIdolRankingsThrough(store: LeagueStore, season: Season, now: Date, through: string, bingo: BingoAward[]) {
  return rankIdols(store.idolSubmissions.filter(row => row.competitionDate <= through), season.id, false,
    store.periodicSubmissions.filter(row => row.submittedDate <= through), store.dailyLuckRolls.filter(row => row.date <= through),
    store.getEventPoints(season, 'idol', now, through), store.getIdolGamePoints(season.id, bingo, through), store.musicEngagementPoints(season.id, 'idol', through));
}

async function idolParticipation(store: LeagueStore, idol: typeof IDOLS[number], now: Date): Promise<ProfileParticipation> {
  const season = store.getActiveSeason();
  const date = actingPeriods(now).date;
  const bingo = season ? await store.getIdolBingoAwards(season, date) : [];
  const read = (through: string) => season && through >= season.startDate
    ? currentIdolRankingsThrough(store, season, now, through, bingo)[idol.category].find(row => row.id === idol.id) : undefined;
  const row = read(date);
  const places = (rank: number) => [{ label: categoryLabel(idol.category), rank }];
  const current = row && season ? { id: season.id, name: season.name, points: row.points, places: places(row.rank) } : null;
  const history = [...store.archivedSeasons.values()].sort((a, b) => b.season.startDate.localeCompare(a.season.startDate))
    .flatMap(archive => {
      const result = archive.idolRankings?.[idol.category].find(item => item.id === idol.id);
      return result ? [{ id: archive.season.id, name: archive.season.name, points: result.points, places: places(result.rank) }] : [];
    });
  const snapshot = (entry: typeof row): PointSnapshot => entry ? { points: entry.points, sources: [
    { label: 'Voto diario', points: entry.votePoints },
    { label: 'Favoritos de apertura', points: entry.favoritePoints },
    { label: 'Mega Voto', points: entry.weeklyVotePoints ?? 0 },
    { label: 'Bias del mes', points: entry.monthlyVotePoints ?? 0 },
    { label: 'Suerte diaria', points: entry.luckPoints ?? 0 },
    { label: 'Juegos', points: entry.gamePoints ?? 0 },
    { label: 'Escuchando y Presencia', points: entry.engagementPoints ?? 0 },
    { label: 'Eventos', points: entry.eventPoints ?? 0 },
  ] } : zeroPoints;
  return { league: 'idol', current, history, ...(season ? weeklyProfile(now, season.startDate, date => snapshot(read(date))) : emptyWeekly),
    breakdown: snapshot(row).sources };
}

const actingLabels: Record<string, string> = { daily: 'Voto diario', weekly: 'Mega Voto', ultimate: 'Ultimate Voto', monthly: 'Favorito mensual',
  opening: 'Favoritos de apertura', birthday: 'Voto de cumpleaños', holiday: 'Eventos festivos', dice: 'Suerte diaria', 'country-discovery': 'Descubrimiento por país', prediction: 'Predicción semanal', 'match-pass': 'Match o Pass', duels: 'Duelos', bingo: 'Bingo', watch: 'Vistos', celebration: 'Cumpleaños' };

async function actingParticipation(store: LeagueStore, actor: ActingPerson, now: Date): Promise<ProfileParticipation> {
  try {
    const data = await store.withActing(false, session => actingProfileData(session, actor.id, now));
    const byActorId = new Map(data.people.map(person => [person.id, person]));
    const makeSeason = (season: ActingSeason, ranking: ActingAward[]) => {
      const result = ranking.find(entry => entry.id === actor.id);
      if (!result) return null;
      const category = ranking.filter(entry => byActorId.get(entry.id)?.category === actor.category);
      const country = category.filter(entry => byActorId.get(entry.id)?.country === actor.country);
      const position = (rows: ActingAward[]) => rows.findIndex(row => row.id === actor.id) + 1;
      const label = categoryLabel(data.person.category);
      return { id: season.id, name: season.name, points: result.points, places: [
        { label: 'Clasificación mixta', rank: position(ranking) },
        { label, rank: position(category) },
        { label: label + ' · ' + actingCountries[data.person.country], rank: position(country) },
      ] };
    };
    const snapshot = (date: string): PointSnapshot => {
      const sources = [...data.breakdownThrough(date)].map(([kind, points]) => ({ label: actingLabels[kind], points }));
      return { points: sources.reduce((total, item) => total + item.points, 0), sources };
    };
    return { league: 'acting', watchStats: data.watchStats, current: data.active ? makeSeason(data.active, data.ranking) : null,
      history: data.archived.flatMap(({ season, ranking }) => makeSeason(season, ranking) ?? []),
      ...(data.active ? weeklyProfile(now, actingPeriods(new Date(data.active.startedAt)).date, snapshot) : emptyWeekly),
      breakdown: snapshot(actingPeriods(now).date).sources };
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code !== '42P01' && code !== 'ACTING_PENDING') throw error;
    return { league: 'acting', current: null, history: [], breakdown: [], unavailable: true, ...emptyWeekly };
  }
}

export async function getCompetitorProfile(store: LeagueStore, target: ProfileTarget, now: Date): Promise<CompetitorProfile | null> {
  const addedActor = target.league === 'acting' && target.id.startsWith('actor-')
    ? await store.withActing(false, async session => (await actingRoster(session)).find(person => person.id === target.id)) : undefined;
  const linked = resolveProfile(store.getAllArtists().filter(item => item.status === 'approved' && item.isEligible), target, addedActor);
  if (!linked) return null;
  const { artist, idol, actor } = linked;
  const name = artist?.displayName ?? idol?.name ?? actor!.name;
  const group = idol && idol.group !== 'Solista' ? idol.group : null;
  const isGroup = artist?.artistType === 'group';
  const normalizedGroup = isGroup ? identityName(artist.displayName) : '';
  const groupKey = normalizedGroup === 'tomorrowxtogether' ? 'txt' : normalizedGroup;
  const members = !groupKey ? [] : IDOLS.filter(member => groupKey === 'misamo' ? misamoMembers.includes(member.id)
    : [groupKey, ...(groupKey === 'txt' ? ['tomorrowxtogethertxt'] : [])].includes(identityName(member.group)));
  const country = actor ? actingOriginLabel(actor) : null;
  const intake = artist && intakeGroups.find(entry => entry.spotifyId === artist.spotifyArtistId);
  const description = [
    isGroup ? (groupKey === 'misamo' ? 'Subunidad de TWICE.' : 'Grupo de música de ' + (artist.originCountry === 'JP' ? 'Japón' : artist.originCountry === 'KR' ? 'Corea del Sur' : artist.originCountry) + '.')
      : group ? 'Integrante de ' + group + '.' : '',
    intake ? `Grupo de A2O Entertainment. Publicó «${intake.firstSingle}» el ${new Intl.DateTimeFormat('es-PA',
      { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(intake.debut))}.` : '',
    artist?.artistType === 'soloist' || idol?.group === 'Solista' ? 'Solista.' : '',
    actor ? (actor.category === 'female' ? 'Actriz' : 'Actor') + ' en la liga de ' + country + '.' : '',
  ].filter(Boolean).join(' ');
  const portrait = actor?.portrait || (idol ? '/images/idols/' + idol.id + '.webp' : artist?.imageUrl) || null;
  const participations = await Promise.all([
    ...(artist ? [artistParticipation(store, artist, now)] : []),
    ...(idol ? [idolParticipation(store, idol, now)] : []),
    ...(actor ? [actingParticipation(store, actor, now)] : []),
  ]);
  return { key: idol ? 'idol:' + idol.id : actor ? 'acting:' + actor.id : 'artist:' + artist!.id,
    name, portrait, description, members: members.map(({ id, name }) => ({ id, name })), participations };
}
