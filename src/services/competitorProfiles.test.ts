import { greatestClosingClimb } from './seasonGala';
import assert from 'node:assert/strict';
import { LeagueStore } from '../repositories/leagueStore';
import { getCompetitorProfile, weeklyProfile } from './competitorProfiles';

export async function runCompetitorProfileTests() {
  const store = new LeagueStore();
  const sample = store.getAllArtists().find(artist => artist.artistType === 'soloist')!;
  const entry = { ...sample, id: 'profile-test-chanyeol', spotifyArtistId: '6jV25rzTKQ2zMgrqHha1V5',
    displayName: 'Chanyeol', category: 'male' as const };
  store.artists.set(entry.id, entry);
  store.artists.set('profile-test-misamo', { ...sample, id: 'profile-test-misamo', artistType: 'group', displayName: 'MISAMO' });

  const now = new Date();
  const profiles = await Promise.all([
    getCompetitorProfile(store, { league: 'idol', id: 'exo-chanyeol' }, now),
    getCompetitorProfile(store, { league: 'acting', id: 'kr-m-044' }, now),
    getCompetitorProfile(store, { league: 'artist', id: entry.id }, now),
  ]);
  assert(profiles[0]);
  assert.deepEqual(profiles[0], profiles[1]);
  assert.deepEqual(profiles[0], profiles[2]);
  assert.deepEqual(profiles[0].participations.map(item => item.league), ['artist', 'idol', 'acting']);

  const group = await getCompetitorProfile(store, { league: 'artist', id: 'profile-test-misamo' }, now);
  assert.deepEqual(group?.members.map(member => member.id).sort(), ['twice-mina', 'twice-momo', 'twice-sana'].sort());
  const differentPerson = await getCompetitorProfile(store, { league: 'acting', id: 'kr-m-034' }, now);
  assert.deepEqual(differentPerson?.participations.map(item => item.league), ['acting']);
  assert.equal(await getCompetitorProfile(store, { league: 'idol', id: 'unknown-profile' }, now), null);

  const ledger = { '2026-11-23': 3, '2026-11-25': 4, '2026-11-26': 8, '2026-12-07': 10, '2026-12-09': 5 };
  const cumulative = (date: string) => Object.entries(ledger).reduce((sum, [day, points]) => sum + (day <= date ? points : 0), 0);
  const snapshot = (date: string) => ({ points: cumulative(date), sources: [{ label: 'Voto diario', points: cumulative(date) }] });
  const series = weeklyProfile(new Date('2026-12-10T02:00:00Z'), '2026-11-01', snapshot);
  assert.equal(series.weeks.length, 6);
  assert.deepEqual(series.weeks.at(-1), { from: '2026-12-07', through: '2026-12-09', points: 15, sources: [{ label: 'Voto diario', points: 15 }] });
  assert.deepEqual(series.comparison, { points: 15, previous: 7 });
  assert.equal(weeklyProfile(now, '9999-01-01', snapshot).comparison, null);
  const move = (id: string, rank: number, points: number, category = 'Actores') =>
    ({ league: 'acting' as const, id, name: id, rank, points, category });
  const greatest = greatestClosingClimb(
    [move('one', 2, 90), move('two', 1, 100), move('three', 1, 50, 'Actrices')],
    [move('one', 7, 25), move('two', 10, 0), move('three', 8, 45)],
  );
  assert.equal(greatest?.id, 'one');
  assert.equal(greatest.previousRank, 7);
  assert.equal(greatest.rank, 2);
  console.log('Perfiles: identidad compartida, integrantes, detalle semanal y remontada verificados.');
}
