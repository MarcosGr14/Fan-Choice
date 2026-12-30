import assert from 'node:assert/strict';
import { LeagueStore } from '../repositories/leagueStore';
import { VotingService } from './votingService';
import { musicOpeningAward } from '../types/idols';

export async function runScopedBallotTests() {
  const store = new LeagueStore();
  const service = new VotingService();
  const now = new Date('2026-12-10T12:00:00Z');
  const artists = [...store.artists.values()].filter(a => a.category === 'male' && a.isEligible && a.status === 'approved')
    .map(a => ({ ...a, eligibilityEffectiveDate: '2026-01-01' }));
  const groups = artists.filter(a => a.artistType === 'group').slice(0, 5);
  const solos = artists.filter(a => a.artistType === 'soloist').slice(0, 5);
  assert.equal(groups.length, 5);
  assert.equal(solos.length, 5);
  const catalog = new Map(artists.map(a => [a.id, a]));
  const input = { seasonId: 'scope-test', participantId: 'scope-test', category: 'male' as const,
    competitionDate: '2026-12-10', currentTime: now };
  const items = (rows: typeof artists) => rows.map((a, i) => ({ artistId: a.id, rankPosition: i + 1 }));
  for (const [scope, rows] of [['all', groups], ['group', groups], ['soloist', solos]] as const) {
    const ballot = { ...input, scope, items: items([...rows]) };
    assert(service.validateBallot(ballot, catalog).isValid);
    await store.saveBallot(service.buildBallot(ballot));
    assert.equal(store.getBallot(input.participantId, 'male', input.competitionDate, scope)?.items[0].pointsAwarded, 100);
  }
  assert(!service.validateBallot({ ...input, scope: 'soloist', items: items(groups) }, catalog).isValid);
  const score = store.dailyScores.get(input.competitionDate)?.get(groups[0].id);
  assert.equal(score?.votePoints, 200);
  assert.equal(musicOpeningAward('solo-intake-2027'), 200);
  assert.equal(musicOpeningAward('red-velvet-solo'), 200);
  assert.equal(musicOpeningAward('solo-intake-2026-12'), 5);
  console.log('✅ Votos por tipo independientes, puntos iguales y favoritos nuevos verificados.');
}
