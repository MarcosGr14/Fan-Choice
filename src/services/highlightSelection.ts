import type { HighlightEntry, HighlightKind } from '../types/weeklyHighlights';

export type WeeklyRow = Omit<HighlightEntry, 'value' | 'currentRank' | 'previousRank' | 'currentPoints' | 'pointsThisWeek'> &
  { points: number; rank: number };

export function selectWeeklyHighlights(current: WeeklyRow[], baseline: WeeklyRow[]) {
  const key = (row: WeeklyRow) => row.category + ':' + row.id;
  const before = new Map(baseline.map(row => [key(row), row]));
  const candidates = { climbed: [], gained: [], entered: [] } as Record<HighlightKind, HighlightEntry[]>;
  for (const { points, rank, ...entry } of current) {
    if (points <= 0) continue;
    const previous = before.get(key({ ...entry, points, rank }));
    const gained = points - (previous?.points ?? 0);
    if (gained <= 0) continue;
    const insight = { ...entry, currentRank: rank, previousRank: previous?.rank ?? null,
      currentPoints: points, pointsThisWeek: gained };
    candidates.gained.push({ ...insight, value: gained });
    if (previous && previous.points > 0 && previous.rank > rank) {
      candidates.climbed.push({ ...insight, value: previous.rank - rank });
    }
    if (rank <= 10 && (!previous || previous.points === 0 || previous.rank > 10)) {
      candidates.entered.push({ ...insight, value: rank });
    }
  }
  const byName = (a: HighlightEntry, b: HighlightEntry) => a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id);
  return {
    gained: candidates.gained.sort((a,b) => b.value - a.value || byName(a,b))[0],
    climbed: candidates.climbed.sort((a,b) => b.value - a.value || byName(a,b))[0],
    entered: candidates.entered.sort((a,b) => a.value - b.value || byName(a,b))[0],
  };
}
