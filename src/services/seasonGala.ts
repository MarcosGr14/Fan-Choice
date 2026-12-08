import type { GalaClimb, GalaRank } from '../types/seasonGala';
import type { ArtistCumulativeStats } from '../types';
import type { IdolRankings } from '../types/idols';

const scope = (row: GalaRank) => JSON.stringify([row.league, row.category, row.id]);

export function greatestClosingClimb(final: GalaRank[], earlier: GalaRank[]): GalaClimb | null {
  const baseline = new Map(earlier.filter(row => row.points > 0).map(row => [scope(row), row.rank]));
  const climbed = final.flatMap(row => {
    const previousRank = baseline.get(scope(row));
    return row.points > 0 && previousRank !== undefined && previousRank > row.rank ? [{ ...row, previousRank }] : [];
  });
  return climbed.sort((a, b) => (b.previousRank - b.rank) - (a.previousRank - a.rank) ||
    a.rank - b.rank || a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id))[0] ?? null;
}

export function musicGalaRanks(artists: { maleStats: ArtistCumulativeStats[]; femaleStats: ArtistCumulativeStats[] }, idols: IdolRankings): GalaRank[] {
  return (['male', 'female'] as const).flatMap(category => {
    const bracket = category === 'male' ? 'Hombres' : 'Mujeres';
    return [
      ...(category === 'male' ? artists.maleStats : artists.femaleStats).map(row => ({
        league: 'artist' as const, id: row.artist.id, name: row.artist.displayName, portrait: row.artist.imageUrl,
        category: 'Artistas · ' + bracket, points: row.cumulativePoints, rank: row.currentRank,
      })),
      ...idols[category].map(row => ({
        league: 'idol' as const, id: row.id, name: row.name, portrait: '/images/idols/' + row.id + '.webp',
        category: 'Idols · ' + bracket, points: row.points, rank: row.rank,
      })),
    ];
  });
}
