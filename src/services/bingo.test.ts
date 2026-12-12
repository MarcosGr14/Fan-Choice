import assert from 'node:assert/strict';
import { createActingDemo } from '../repositories/actingPersistence';
import { wednesdayBingo } from './bingo';
import { actingOverview } from './actingLeague';
import { IDOLS } from '../data/idols';

export async function runBingoTests() {
  const wednesday = new Date('2026-12-16T05:00:00Z');
  const session = createActingDemo(new Date('2026-12-01T05:00:00Z'));
  const finalMinute = new Date('2026-12-23T04:59:59.999Z');
  const nextWednesday = new Date('2026-12-23T05:00:00Z');
  const play = (account: string, now: Date, payload = {}, league: 'acting' | 'idols' = 'acting') =>
    wednesdayBingo(session, league, account, now, payload, () => true);

  const saturday = new Date('2026-12-12T12:00:00-05:00');
  const midweek = createActingDemo(saturday);
  const first = await wednesdayBingo(midweek, 'acting', 'alex', saturday, {});
  const chosen = first.people![0].id;
  const points = async () => (await actingOverview(midweek, saturday)).ranking.find(row => row.id === chosen)!.points;
  const before = await points();
  const choice = { day: first.day, cell: 0, personId: chosen };
  await wednesdayBingo(midweek, 'acting', 'alex', saturday, choice);
  assert.equal(await points(), before + 50);
  const sunday = new Date('2026-12-13T12:00:00-05:00');
  await midweek.advance('Siguiente', sunday, []);
  await assert.rejects(() => wednesdayBingo(midweek, 'acting', 'alex', sunday, choice), { code: 'BINGO_SEASON' });

  const early = await play('alex', new Date(+wednesday - 1));
  assert.equal(early.day, '2026-12-09');
  assert.equal(early.closesAt, wednesday.toISOString());
  assert.equal(early.cells.length, 9);
  assert.deepEqual(await session.bingoBoards('acting', '2026-12-16'), []);
  const acting = await play('alex', wednesday);
  const other = await play('sam', wednesday);
  const idols = await play('alex', wednesday, {}, 'idols');
  assert.equal(acting.cells.length, 9);
  assert.equal(idols.cells.length, 9);
  assert.equal(acting.opensAt, wednesday.toISOString());
  assert.equal(acting.closesAt, nextWednesday.toISOString());
  for (const league of ['acting', 'idols'] as const) {
    const weeklySession = createActingDemo(new Date('2026-12-01T05:00:00Z'));
    const resume = (now: Date, payload = {}) =>
      wednesdayBingo(weeklySession, league, 'alex', now, payload, () => true);
    const board = await resume(wednesday);
    const pick = { day: board.day, cell: 8, personId: board.people![2].id };
    const saved = await resume(wednesday, pick);
    for (let offset = 1; offset < 7; offset++) {
      const midnight = new Date(+wednesday + offset * 86_400_000);
      assert.deepEqual((await resume(midnight)).cells, saved.cells);
    }
    assert.equal((await resume(finalMinute, pick)).day, board.day);
    await assert.rejects(() => resume(nextWednesday, pick), { code: 'BINGO_STALE' });
  }
  const actingQuestions = new Set(acting.cells.map(cell => cell.question));
  assert.equal(actingQuestions.size, 9);
  assert.ok(other.cells.every(cell => !actingQuestions.has(cell.question)));
  assert.ok(idols.cells.every(cell => !actingQuestions.has(cell.question)));

  assert.equal(idols.people?.length, IDOLS.length);
  assert.equal(acting.people?.length, (await actingOverview(session, wednesday)).people.length);
  const personId = acting.people!.at(-1)!.id;
  const move = { cell: 0, day: acting.day, personId };
  await assert.rejects(() => play('alex', wednesday, { ...move, cell: -1 }), { code: 'BINGO_SELECTION' });
  await assert.rejects(() => play('alex', wednesday, { ...move, cell: 9 }), { code: 'BINGO_SELECTION' });
  await assert.rejects(() => play('alex', wednesday, { ...move, personId: idols.people![0].id }), { code: 'BINGO_PERSON' });
  await assert.rejects(() => play('unopened', wednesday, move), { code: 'BINGO_NOT_OPEN' });
  const score = async (id: string) => (await actingOverview(session, finalMinute)).ranking.find(row => row.id === id)!.points;
  const oldScore = await score(personId);
  const otherId = acting.people![1].id;
  const otherScore = await score(otherId);
  const answered = await play('alex', finalMinute, move);
  assert.equal(answered.cells[0].answer, personId);
  assert.equal(answered.people, undefined);
  assert.equal(await score(personId), oldScore + 50);
  await play('alex', finalMinute, move);
  assert.equal(await score(personId), oldScore + 50);
  assert.deepEqual((await play('alex', finalMinute)).cells, answered.cells);
  const changed = await play('alex', finalMinute, { ...move, personId: otherId });
  assert.equal(changed.cells[0].answer, otherId);
  assert.equal(await score(personId), oldScore);
  assert.equal(await score(otherId), otherScore + 50);
  assert.ok((await play('sam', finalMinute)).cells.every(cell => cell.answer === null));
  assert.ok((await play('alex', finalMinute, {}, 'idols')).cells.every(cell => cell.answer === null));
  await assert.rejects(() => play('alex', nextWednesday, move), { code: 'BINGO_STALE' });
  const next = await play('alex', nextWednesday);
  assert.ok(next.cells.every(cell => cell.answer === null && !actingQuestions.has(cell.question) &&
    !other.cells.some(previous => previous.question === cell.question)));
  const idolId = idols.people!.at(-1)!.id;
  await play('alex', finalMinute, { ...move, personId: idolId }, 'idols');
  assert.deepEqual(await session.bingoAwards('idols', idols.day, idols.day), [{ day: idols.day, id: idolId, points: 50 }]);
  console.log('Bingo: fecha de Panamá, catálogo completo, rotación y 50 puntos sin duplicados verificados.');
}
