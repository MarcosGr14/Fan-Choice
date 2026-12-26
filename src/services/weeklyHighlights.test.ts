import assert from 'node:assert/strict';
import { ballotDraftKey, parseBallotDraft } from '../useBallotDraft';
import { selectWeeklyHighlights, type WeeklyRow } from './weeklyHighlights';

export function runWeeklyAndDraftTests() {
  const base = ballotDraftKey('one', 'season', 'acting', 'weekly', '2026-12-07', 'KR', 'male', 'main');
  assert(base);
  for (const scope of [
    ['two', 'season', '2026-12-07', 'KR', 'male', 'main'],
    ['one', 'next', '2026-12-07', 'KR', 'male', 'main'],
    ['one', 'season', '2026-12-14', 'KR', 'male', 'main'],
    ['one', 'season', '2026-12-07', 'JP', 'male', 'main'],
    ['one', 'season', '2026-12-07', 'KR', 'female', 'main'],
    ['one', 'season', '2026-12-07', 'KR', 'male', 'discovery'],
  ]) {
    const [account, season, date, country, gender, slot] = scope;
    assert.notEqual(ballotDraftKey(account, season, 'acting', 'weekly', date, country, gender, slot), base);
  }
  assert.equal(ballotDraftKey(undefined, 'season', 'music-daily'), null);
  const ordered = { picks: ['id-b', '', 'id-a'], at: 1000 };
  assert.deepEqual(parseBallotDraft(JSON.stringify(ordered), 1001), ordered);
  assert.equal(parseBallotDraft(JSON.stringify(ordered), 50 * 86_400_000), null);
  assert.equal(parseBallotDraft('{"picks":[123],"at":1000}', 1001), null);

  const row = (id: string, points: number, rank: number, category = 'Hombres'): WeeklyRow =>
    ({ id, league: 'artist', name: id, portrait: null, category, points, rank });
  const summary = selectWeeklyHighlights(
    [row('A', 150, 1), row('B', 89, 5), row('C', 50, 10), row('D', 20, 11)],
    [row('A', 100, 1), row('B', 80, 14), row('C', 30, 12), row('D', 20, 9)],
  );
  assert.equal(summary.gained?.id, 'A');
  assert.equal(summary.gained?.value, 50);
  assert.equal(summary.gained?.pointsThisWeek, 50);
  assert.equal(summary.gained?.currentPoints, 150);
  assert.equal(summary.gained?.currentRank, 1);
  assert.equal(summary.climbed?.id, 'B');
  assert.equal(summary.climbed?.value, 9);
  assert.equal(summary.climbed?.previousRank, 14);
  assert.equal(summary.climbed?.currentRank, 5);
  assert.equal(summary.entered?.id, 'B');
  assert.equal(summary.entered?.pointsThisWeek, 9);
  assert.equal(selectWeeklyHighlights([row('D', 20, 1)], [row('D', 20, 11)]).entered, undefined);
  assert.equal(selectWeeklyHighlights([row('E', 9, 1)], []).climbed, undefined);
  console.log('Borradores y resumen: alcance, orden, caducidad y movimientos verificados.');
}
