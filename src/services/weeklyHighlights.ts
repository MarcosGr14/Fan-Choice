import type { LeagueStore } from '../repositories/leagueStore';
import type { ProfileLeague } from '../types/competitorProfile';
import type { HighlightEntry, HighlightKind, WeeklyHighlights } from '../types/weeklyHighlights';
import { actingPeriods, actingProfilePeriods } from './actingLeague';
import { currentIdolRankingsThrough } from './competitorProfiles';

export type WeeklyRow = Omit<HighlightEntry, 'value'> & { points: number; rank: number };

export function selectWeeklyHighlights(current: WeeklyRow[], baseline: WeeklyRow[]) {
  const key = (row: WeeklyRow) => row.category + ':' + row.id;
  const before = new Map(baseline.map(row => [key(row), row]));
  const candidates = { climbed: [], gained: [], entered: [] } as Record<HighlightKind, HighlightEntry[]>;
  for (const { points, rank, ...entry } of current) {
    if (points <= 0) continue;
    const previous = before.get(key({ ...entry, points, rank }));
    const gained = points - (previous?.points ?? 0);
    if (gained <= 0) continue;
    candidates.gained.push({ ...entry, value: gained });
    if (previous && previous.points > 0 && previous.rank > rank) {
      candidates.climbed.push({ ...entry, value: previous.rank - rank });
    }
    if (rank <= 10 && (!previous || previous.points === 0 || previous.rank > 10)) {
      candidates.entered.push({ ...entry, value: rank });
    }
  }
  const byName = (a: HighlightEntry, b: HighlightEntry) => a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id);
  return {
    gained: candidates.gained.sort((a,b) => b.value - a.value || byName(a,b))[0],
    climbed: candidates.climbed.sort((a,b) => b.value - a.value || byName(a,b))[0],
    entered: candidates.entered.sort((a,b) => a.value - b.value || byName(a,b))[0],
  };
}

const groups = ['male', 'female'] as const;
const tag = (category: typeof groups[number]) => category === 'male' ? 'Hombres' : 'Mujeres';

export async function getWeeklyHighlights(store: LeagueStore, league: ProfileLeague, now: Date): Promise<WeeklyHighlights> {
  const { date, week } = actingPeriods(now);
  const sunday = new Date(Date.parse(week) - 86_400_000).toISOString().slice(0, 10);
  const empty = { from: week, through: date, highlights: {} };
  if (league === 'acting') {
    try {
      const snapshots = await store.withActing(false, session => actingProfilePeriods(session, now, sunday));
      return { ...empty, highlights: selectWeeklyHighlights(snapshots.current, snapshots.baseline) };
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code === '42P01' || code === 'ACTING_PENDING') return empty;
      throw error;
    }
  }
  const season = store.getActiveSeason();
  if (!season || season.startDate > date) return empty;
  const bingo = league === 'idol' ? await store.getIdolBingoAwards(season, date) : [];
  function rows(through: string): WeeklyRow[] {
    if (through < season!.startDate) return [];
    if (league === 'artist') {
      const ranking = store.computeCumulativeStandings(through, now);
      return groups.flatMap(category => (category === 'male' ? ranking.maleStats : ranking.femaleStats)
        .filter(row => row.artist.eligibilityEffectiveDate <= through)
        .map(row => ({ league, id: row.artist.id, name: row.artist.displayName,
          portrait: row.artist.imageUrl || null, category: tag(category), points: row.cumulativePoints, rank: row.currentRank })));
    }
    const rankings = currentIdolRankingsThrough(store, season!, now, through, bingo);
    return groups.flatMap(category => rankings[category].map(row => ({ league, id: row.id, name: row.name,
      portrait: '/images/idols/' + row.id + '.webp', category: tag(category), points: row.points, rank: row.rank })));
  }
  return { ...empty, highlights: selectWeeklyHighlights(rows(date), rows(sunday)) };
}
