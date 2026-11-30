import { randomInt } from 'node:crypto';
import { dailyLuckGroups, type DailyLuckRoll, type LuckCatalog, type LuckSelections } from '../types/dailyLuck';

export function hasLuckCandidates(catalog: LuckCatalog) {
  return dailyLuckGroups.every(({ key, count }) => catalog[key].length >= count);
}

export function validLuckSelections(value: unknown, catalog: LuckCatalog): value is LuckSelections {
  if (typeof value !== 'object' || !value || Array.isArray(value)) return false;
  const selections = value as Record<string, unknown>;
  return Object.keys(selections).length === dailyLuckGroups.length && dailyLuckGroups.every(({ key, count }) => {
    const ids = selections[key];
    return Array.isArray(ids) && ids.length === count && new Set(ids).size === count &&
      ids.every(id => typeof id === 'string' && catalog[key].some(item => item.id === id));
  });
}

export function randomLuckSelections(catalog: LuckCatalog): LuckSelections {
  return Object.fromEntries(dailyLuckGroups.map(({ key, count }) => {
    const pool = [...catalog[key]];
    const chosen = Array.from({ length: count }, () => pool.splice(randomInt(pool.length), 1)[0].id);
    return [key, chosen];
  })) as LuckSelections;
}

export function sumLuckPoints(rolls: DailyLuckRoll[], seasonId: string, kind: 'artist' | 'idol', asOf?: string) {
  const points = new Map<string, number>();
  for (const roll of rolls) {
    if (roll.seasonId !== seasonId || !roll.selections || (asOf && roll.date > asOf)) continue;
    const award = kind === 'artist' ? roll.artistPoints : roll.idolPoints;
    for (const group of dailyLuckGroups) {
      if (group.kind !== kind) continue;
      for (const id of roll.selections[group.key]) points.set(id, (points.get(id) ?? 0) + award);
    }
  }
  return points;
}
