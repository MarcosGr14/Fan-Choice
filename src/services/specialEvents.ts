import { intakeMembers } from '../data/musicIntake';
import { soloIntake } from '../data/musicSoloIntake';
import { artistDebutDays, idolBirthdayDays } from '../data/eventAnniversaries';
import { IDOLS } from '../data/idols';
import type { Artist, Season } from '../types';
import { matchesArtistCategory } from '../types/artistCategory';
import { dailyLuckGroups, type LuckCatalog, type LuckSelections } from '../types/dailyLuck';
import type { CatalogCelebration, SpecialEvent, SpecialEventEntry } from '../types/specialEvents';

const panama = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Panama', dateStyle: 'short' });
const korea = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', dateStyle: 'short' });
const anniversaryPoints = 150;

export function eventDay(now: Date) {
  return panama.format(now);
}

export function specialEventCatalog(artists: Artist[], day: string): LuckCatalog {
  const eligible = artists.filter(artist => artist.isEligible && artist.status === 'approved' && artist.eligibilityEffectiveDate <= day);
  const artistOptions = (category: 'male' | 'female') => eligible.filter(a => matchesArtistCategory(a, category))
    .map(a => ({ id: a.id, name: a.displayName }));
  const idolOptions = (category: 'male' | 'female') => IDOLS.filter(i => i.category === category)
    .map(i => ({ id: i.id, name: i.name, detail: i.group }));
  return {
    maleArtists: artistOptions('male'), femaleArtists: artistOptions('female'),
    maleIdols: idolOptions('male'), femaleIdols: idolOptions('female'),
  };
}

type EventRule = Omit<SpecialEvent, 'id' | 'entry'>;
const holidays: Record<string, EventRule> = {
  '12-24': { title: 'Tirada de Nochebuena', kind: 'roll', points: 80, maxPerCategory: null },
  '12-25': { title: 'Regalo de Navidad', kind: 'gift', points: 100, maxPerCategory: null },
  '12-31': { title: 'Tirada de Nochevieja', kind: 'roll', points: 80, maxPerCategory: null },
  '01-01': { title: 'Regalo de Año Nuevo', kind: 'gift', points: 100, maxPerCategory: 10 },
};

export function personalEvents(day: string, birthday: string | undefined): SpecialEvent[] {
  const monthDay = day.slice(5);
  const holiday = holidays[monthDay];
  const events: SpecialEvent[] = holiday ? [{ ...holiday, id: `holiday:${day}`, entry: null }] : [];
  if (birthday?.slice(5) === monthDay) {
    events.push({ id: `birthday:${day}`, title: 'Tu voto de cumpleaños', kind: 'gift', points: 50, maxPerCategory: null, entry: null });
  }
  return events;
}

export function validGiftSelections(value: unknown, catalog: LuckCatalog, max: number | null): value is LuckSelections {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const selections = value as Record<string, unknown>;
  if (Object.keys(selections).length !== dailyLuckGroups.length) return false;
  const selected = new Set<string>();
  return dailyLuckGroups.every(({ key }) => {
    const ids = selections[key];
    if (!Array.isArray(ids) || ids.length > (max ?? catalog[key].length)) return false;
    const eligible = new Set(catalog[key].map(candidate => candidate.id));
    return ids.every(id => {
      if (typeof id !== 'string' || !eligible.has(id) || selected.has(id)) return false;
      selected.add(id);
      return true;
    });
  }) && selected.size > 0;
}

export function eventEntryPoints(entries: SpecialEventEntry[], seasonId: string, kind: 'artist' | 'idol', through: string) {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.seasonId !== seasonId || !entry.selections || entry.date > through) continue;
    for (const group of dailyLuckGroups) {
      if (group.kind !== kind) continue;
      for (const id of entry.selections[group.key]) totals.set(id, (totals.get(id) ?? 0) + entry.points);
    }
  }
  return totals;
}

export function catalogCelebrations(artists: Artist[], season: Season | undefined, startsAt: string | null, now: Date, targetDate?: string) {
  if (!season || !startsAt || (season.status === 'archived' && !season.closedAt)) return [];
  const from = Math.max(Date.parse(startsAt), Date.parse(`${season.startDate}T05:00:00Z`));
  const until = Math.min(now.getTime(), season.closedAt ? Date.parse(season.closedAt) : Infinity,
    targetDate ? Date.parse(`${targetDate}T05:00:00Z`) + 86_400_000 - 1 : Infinity);
  if (from > until) return [];
  const admissionDates = new Map(artists.map(artist => [artist.spotifyArtistId, artist.eligibilityEffectiveDate]));
  const intakeDates = new Map(intakeMembers.map(member => [member.idol.id, admissionDates.get(member.spotifyId)]));
  for (const entry of soloIntake) {
    if (entry.idolId.startsWith('solista-') || entry.idolId.startsWith('bts-')) {
      intakeDates.set(entry.idolId, admissionDates.get(entry.spotifyId));
    }
  }
  const targets = [
    ...artists.filter(a => a.isEligible && a.status === 'approved' && artistDebutDays[a.spotifyArtistId]).map(a => ({
      kind: 'artist' as const, targetId: a.id, name: a.displayName, imageUrl: a.imageUrl,
      day: artistDebutDays[a.spotifyArtistId], eligibleFrom: a.eligibilityEffectiveDate,
    })),
    ...IDOLS.filter(i => idolBirthdayDays[i.id] && (!intakeDates.has(i.id) || intakeDates.get(i.id))).map(i => ({
      kind: 'idol' as const, targetId: i.id, name: i.name, imageUrl: undefined,
      day: idolBirthdayDays[i.id], eligibleFrom: intakeDates.get(i.id) ?? season.startDate,
    })),
  ];
  const results: (CatalogCelebration & { day: string })[] = [];
  const firstYear = Number(korea.format(new Date(from)).slice(0, 4));
  const lastYear = Number(korea.format(new Date(until)).slice(0, 4));
  for (const { day, eligibleFrom, ...target } of targets) {
    for (let year = firstYear; year <= lastYear; year++) {
      const koreanDay = `${year}-${day}`;
      const instant = new Date(`${koreanDay}T00:00:00+09:00`);
      if (instant.getTime() < from || instant.getTime() > until || korea.format(instant) !== koreanDay) continue;
      if (eventDay(instant) < eligibleFrom) continue;
      results.push({ ...target, id: `${target.kind}:${target.targetId}:${koreanDay}`, day: koreanDay, points: anniversaryPoints });
    }
  }
  return results;
}

export function todayCelebrations(celebrations: ReturnType<typeof catalogCelebrations>, now: Date): CatalogCelebration[] {
  const day = korea.format(now);
  return celebrations.filter(event => event.day === day).map(({ day: _day, ...event }) => event);
}
