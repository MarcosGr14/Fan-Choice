import type { PeriodicVoteKind } from '../types/idols';

export const dailyArtistLimits = { min: 5, max: 10 };
export const dailyIdolLimits = { min: 10, max: 35 };
export function validVoteCount(count: number, limits: { min: number; max: number }): boolean {
  return count >= limits.min && count <= limits.max;
}

export const currentDailyScoringVersion = 3;
export type DailyScoringVersion = 1 | 2 | typeof currentDailyScoringVersion;

export function dailyArtistPoints(position: number): number {
  if (!Number.isInteger(position) || position < 1 || position > dailyArtistLimits.max) return 0;
  return 105 - 5 * position;
}

export function dailyIdolPoints(
  position: number,
  version: DailyScoringVersion = currentDailyScoringVersion,
): number {
  if (!Number.isInteger(position) || position < 1 || position > (version === 3 ? 35 : 25)) return 0;
  if (version === 3) return 150 - Math.round((position - 1) * 125 / 34);
  if (version === 1) return Math.max(1, 11 - position);
  if (position === 1) return 30;
  if (position <= 5) return 25;
  if (position <= 10) return 20;
  if (position <= 15) return 15;
  return 30 - position;
}

export const currentPeriodicScoringVersion = 4;
export type PeriodicScoringVersion = 1 | 2 | 3 | typeof currentPeriodicScoringVersion;

// Each pair is the last position in the band and its points per selection.
type PointBand = readonly [through: number, points: number];
const periodicPointBands: Record<PeriodicScoringVersion, Record<PeriodicVoteKind, readonly PointBand[]>> = {
  1: {
    weekly_artists: [[1, 25], [10, 15], [15, 10]],
    weekly_idols: [[1, 50], [10, 20], [25, 8]],
    monthly_artists: [[1, 50]],
    monthly_idols: [[1, 75], [2, 50]],
  },
  2: {
    weekly_artists: [[1, 100], [5, 65], [10, 40], [15, 25], [20, 15]],
    weekly_idols: [[1, 75], [5, 55], [10, 40], [15, 30], [25, 20], [35, 12]],
    monthly_artists: [[1, 150]],
    monthly_idols: [[1, 150], [2, 100]],
  },
  3: {
    weekly_artists: [[1, 25], [5, 20], [10, 15], [15, 10]],
    weekly_idols: [[1, 25], [5, 22], [10, 19], [15, 16], [25, 10], [35, 5]],
    monthly_artists: [[1, 150]],
    monthly_idols: [[1, 150], [2, 100]],
  },
  4: {
    weekly_artists: [[1, 125], [5, 115], [10, 105], [15, 70]],
    weekly_idols: [[1, 175], [5, 165], [10, 145], [15, 125], [25, 105], [35, 65]],
    monthly_artists: [[1, 250]],
    monthly_idols: [[1, 300], [2, 250]],
  },
};

export function getPeriodicRule(kind: PeriodicVoteKind, version: PeriodicScoringVersion = currentPeriodicScoringVersion) {
  const scoringBands = periodicPointBands[version][kind];
  // Keep the original scoring bands for already submitted ballots.
  const bands = kind === 'weekly_artists' ? scoringBands.filter(([through]) => through <= 15) : scoringBands;
  const max = bands[bands.length - 1][0];
  return { min: kind.startsWith('weekly_') ? 10 : max, max, bands };
}

export function pointsForPeriodicPosition(kind: PeriodicVoteKind, position: number, version: PeriodicScoringVersion = currentPeriodicScoringVersion): number {
  if (!Number.isInteger(position) || position < 1) return 0;
  return periodicPointBands[version][kind].find(([through]) => position <= through)?.[1] ?? 0;
}
