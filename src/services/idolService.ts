import type { DailyLuckRoll } from '../types/dailyLuck';
import { sumLuckPoints } from './dailyLuck';
import { dailyIdolPoints } from '../data/voteRules';
import { IDOLS } from '../data/idols';
import type { IdolRankings, IdolStanding, IdolSubmission } from '../types/idols';
import { musicOpeningPoints, type PeriodicSubmission } from '../types/idols';
import { periodicPoints } from './periodicVoting';

export function rankIdols(submissions: IdolSubmission[], seasonId: string, onlySubmitted = false, periodic: PeriodicSubmission[] = [], luck: DailyLuckRoll[] = [], eventPoints: ReadonlyMap<string, number> = new Map(), gamePoints: ReadonlyMap<string, number> = new Map(), engagementPoints: ReadonlyMap<string, number> = new Map()): IdolRankings {
  const luckPoints = sumLuckPoints(luck, seasonId, 'idol');
  const submittedIds = onlySubmitted
    ? new Set([...submissions.filter(submission => submission.seasonId === seasonId).flatMap(submission => submission.idolIds),...periodic.filter(v=>v.seasonId===seasonId&&v.kind.endsWith('idols')).flatMap(v=>[...v.selections.male,...v.selections.female]), ...luckPoints.keys(), ...eventPoints.keys(), ...gamePoints.keys(), ...engagementPoints.keys()])
    : null;
  const rows: IdolStanding[] = IDOLS.filter(idol => !submittedIds || submittedIds.has(idol.id))
    .map(idol => ({...idol, points:0, favoritePoints:0, votePoints:0, periodicPoints:0, luckPoints:0, firstPlaces:0, rank:0}));
  const byId = new Map(rows.map(row => [row.id,row]));
  for (const submission of submissions) {
    if (submission.seasonId !== seasonId) continue;
    submission.idolIds.forEach((id,index) => {
      const row = byId.get(id);
      if (!row) return;
      if (submission.kind === 'favorites') row.favoritePoints += musicOpeningPoints;
      else { row.votePoints += dailyIdolPoints(index + 1, submission.scoringVersion ?? 1); if (index === 0) row.firstPlaces++; }
      row.points = row.favoritePoints + row.votePoints;
    });
  }
  for (const kind of ['weekly_idols','monthly_idols'] as const) for (const category of ['male','female'] as const) {
    for (const {id,points} of periodicPoints(periodic,seasonId,kind,rows.filter(r=>r.category===category).map(r=>r.id),category)) {
      const row = byId.get(id);
      if (row && points) {
        const field = kind === 'weekly_idols' ? 'weeklyVotePoints' : 'monthlyVotePoints';
        row[field] = (row[field] ?? 0) + points;
        row.periodicPoints = (row.periodicPoints ?? 0) + points;
        row.points += points;
      }
    }
  }
  for (const [id, points] of luckPoints) {
    const row = byId.get(id);
    if (row) { row.luckPoints = points; row.points += points; }
  }
  for (const [id, points] of eventPoints) {
    const row = byId.get(id);
    if (row) { row.eventPoints = points; row.points += points; }
  }
  for (const [id, points] of gamePoints) {
    const row = byId.get(id);
    if (row) { row.gamePoints = points; row.points += points; }
  }
  for (const [id, points] of engagementPoints) {
    const row = byId.get(id);
    if (row) { row.engagementPoints = points; row.points += points; }
  }
  // Stable final tiebreak guarantees one winner per category, never across categories.
  const sort = (category: 'male' | 'female') => rows.filter(r => r.category===category)
    .sort((a,b) => b.points-a.points || b.firstPlaces-a.firstPlaces || b.votePoints-a.votePoints || a.id.localeCompare(b.id))
    .map((r,index) => ({...r,rank:index+1}));
  return {male:sort('male'),female:sort('female')};
}
