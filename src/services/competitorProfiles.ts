import actingCatalog from '../data/actingCatalog.json' with { type: 'json' };
import { IDOLS } from '../data/idols';
import { actingIdolLinks, artistIdolLinks, misamoMembers } from '../data/profileLinks';
import type { LeagueStore } from '../repositories/leagueStore';
import { actingCountries, type ActingAward, type ActingCountry, type ActingSeason } from '../types/acting';
import type { CompetitorProfile, ProfileParticipation, ProfileSeason, ProfileTarget } from '../types/competitorProfile';
import type { Artist, Category, Season } from '../types';
import { actingPeriods, actingProfileData } from './actingLeague';
import { rankIdols } from './idolService';

const idByActing = new Map(actingCatalog.map(person => [person.id, person]));
const idByIdol = new Map(IDOLS.map(person => [person.id, person]));
const identityName = (name: string) => name.normalize('NFKD').toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu, '');
const categoryLabel = (category: Category) => category === 'male' ? 'Hombres' : 'Mujeres';
const categories = ['male', 'female'] as const;

function artistIdol(artist: Artist) {
  if (artist.artistType !== 'soloist') return undefined;
  const idol = idByIdol.get(artistIdolLinks[artist.spotifyArtistId]);
  return idol?.category === artist.category ? idol : undefined;
}

function resolveProfile(artists: Artist[], target: ProfileTarget) {
  let artist = target.league === 'artist' ? artists.find(item => item.id === target.id) : undefined;
  const actingEntry = target.league === 'acting' ? idByActing.get(target.id) : undefined;
  const idol = target.league === 'idol' ? idByIdol.get(target.id)
    : artist ? artistIdol(artist) : actingEntry ? idByIdol.get(actingIdolLinks[actingEntry.id]) : undefined;
  if (!artist && !idol && !actingEntry) return null;
  if (!artist && idol) artist = artists.find(item => artistIdol(item)?.id === idol.id);
  const actor = actingEntry ?? (idol && actingCatalog.find(item => actingIdolLinks[item.id] === idol.id));
  return { artist, idol, actor };
}

function shift(day: string, amount: number) {
  return new Date(Date.parse(day) + amount * 86_400_000).toISOString().slice(0, 10);
}

export function weeklyProfile(now: Date, start: string, pointsThrough: (date: string) => number) {
  const { date, week } = actingPeriods(now);
  const totals = new Map<string, number>();
  function totalAt(day: string) {
    const cached = totals.get(day);
    if (cached !== undefined) return cached;
    const points = pointsThrough(day);
    totals.set(day, points);
    return points;
  }
  const pointsIn = (from: string, through: string) => totalAt(through) - totalAt(shift(from, -1));
  const weeks = Array.from({ length: 6 }, (_, index) => {
    const from = shift(week, (index - 5) * 7);
    const through = index === 5 ? date : shift(from, 6);
    return { from, through, points: through < start ? 0 : pointsIn(from, through) };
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
  const series = start && current ? weeklyProfile(now, start, date =>
    date < start ? 0 : read(date)[0]?.row.cumulativePoints ?? 0) : emptyWeekly;
  return { league: 'artist', current, history: [...history.values()], ...series,
    breakdown: first ? [{ label: 'Votos', points: first.cumulativeVotePoints },
      { label: 'Bonus de escucha', points: first.cumulativeBonusPoints },
      { label: 'Suerte diaria', points: first.luckPoints ?? 0 },
      { label: 'Eventos', points: first.eventPoints ?? 0 }] : [] };
}

export function currentIdolRankingsThrough(store: LeagueStore, season: Season, now: Date, through: string) {
  return rankIdols(store.idolSubmissions.filter(row => row.competitionDate <= through), season.id, false,
    store.periodicSubmissions.filter(row => row.submittedDate <= through), store.dailyLuckRolls.filter(row => row.date <= through),
    store.getEventPoints(season, 'idol', now, through));
}

function idolParticipation(store: LeagueStore, idol: typeof IDOLS[number], now: Date): ProfileParticipation {
  const season = store.getActiveSeason();
  const read = (through: string) => season && through >= season.startDate
    ? currentIdolRankingsThrough(store, season, now, through)[idol.category].find(row => row.id === idol.id) : undefined;
  const row = read(actingPeriods(now).date);
  const places = (rank: number) => [{ label: categoryLabel(idol.category), rank }];
  const current = row && season ? { id: season.id, name: season.name, points: row.points, places: places(row.rank) } : null;
  const history = [...store.archivedSeasons.values()].sort((a, b) => b.season.startDate.localeCompare(a.season.startDate))
    .flatMap(archive => {
      const result = archive.idolRankings?.[idol.category].find(item => item.id === idol.id);
      return result ? [{ id: archive.season.id, name: archive.season.name, points: result.points, places: places(result.rank) }] : [];
    });
  return { league: 'idol', current, history, ...(season ? weeklyProfile(now, season.startDate, date => read(date)?.points ?? 0) : emptyWeekly),
    breakdown: row ? [{ label: 'Voto diario', points: row.votePoints }, { label: 'Favoritos', points: row.favoritePoints },
      { label: 'Mega Voto y mensual', points: row.periodicPoints ?? 0 }, { label: 'Suerte diaria', points: row.luckPoints ?? 0 },
      { label: 'Eventos', points: row.eventPoints ?? 0 }] : [] };
}

const actingLabels: Record<string, string> = { daily: 'Voto diario', weekly: 'Mega Voto', monthly: 'Favorito mensual',
  opening: 'Favoritos de apertura', birthday: 'Voto de cumpleaños', dice: 'Suerte diaria', watch: 'Vistos', celebration: 'Cumpleaños' };

async function actingParticipation(store: LeagueStore, actor: typeof actingCatalog[number], now: Date): Promise<ProfileParticipation> {
  try {
    const data = await store.withActing(false, session => actingProfileData(session, actor.id, now));
    const makeSeason = (season: ActingSeason, ranking: ActingAward[]) => {
      const result = ranking.find(entry => entry.id === actor.id);
      if (!result) return null;
      const category = ranking.filter(entry => idByActing.get(entry.id)?.category === actor.category);
      const country = category.filter(entry => idByActing.get(entry.id)?.country === actor.country);
      const position = (rows: ActingAward[]) => rows.findIndex(row => row.id === actor.id) + 1;
      const label = categoryLabel(data.person.category);
      return { id: season.id, name: season.name, points: result.points, places: [
        { label: 'Clasificación mixta', rank: position(ranking) },
        { label, rank: position(category) },
        { label: label + ' · ' + actingCountries[data.person.country], rank: position(country) },
      ] };
    };
    return { league: 'acting', current: data.active ? makeSeason(data.active, data.ranking) : null,
      history: data.archived.flatMap(({ season, ranking }) => makeSeason(season, ranking) ?? []),
      ...(data.active ? weeklyProfile(now, actingPeriods(new Date(data.active.startedAt)).date, data.pointsThrough) : emptyWeekly),
      breakdown: [...data.breakdown].map(([kind, points]) => ({ label: actingLabels[kind], points })) };
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code !== '42P01' && code !== 'ACTING_PENDING') throw error;
    return { league: 'acting', current: null, history: [], breakdown: [], unavailable: true, ...emptyWeekly };
  }
}

export async function getCompetitorProfile(store: LeagueStore, target: ProfileTarget, now: Date): Promise<CompetitorProfile | null> {
  const linked = resolveProfile(store.getAllArtists().filter(item => item.status === 'approved' && item.isEligible), target);
  if (!linked) return null;
  const { artist, idol, actor } = linked;
  const name = artist?.displayName ?? idol?.name ?? actor!.name;
  const group = idol && idol.group !== 'Solista' ? idol.group : null;
  const isGroup = artist?.artistType === 'group';
  const normalizedGroup = isGroup ? identityName(artist.displayName) : '';
  const groupKey = normalizedGroup === 'tomorrowxtogether' ? 'txt' : normalizedGroup;
  const members = !groupKey ? [] : IDOLS.filter(member => groupKey === 'misamo' ? misamoMembers.includes(member.id)
    : [groupKey, ...(groupKey === 'txt' ? ['tomorrowxtogethertxt'] : [])].includes(identityName(member.group)));
  const country = actor ? actingCountries[actor.country as ActingCountry] : null;
  const description = [
    isGroup ? (groupKey === 'misamo' ? 'Subunidad de TWICE.' : 'Grupo de música de ' + (artist.originCountry === 'JP' ? 'Japón' : artist.originCountry === 'KR' ? 'Corea del Sur' : artist.originCountry) + '.')
      : group ? 'Integrante de ' + group + '.' : '',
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
