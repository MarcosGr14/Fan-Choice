import assert from 'node:assert/strict';
import { createActingDemo } from '../repositories/actingPersistence';
import { bingoRequired, wednesdayBingo } from './bingo';
import { actingOverview } from './actingLeague';
import { IDOLS } from '../data/idols';

export async function runBingoTests() {
  const wednesday = new Date('2026-12-16T05:00:00Z');
  const session = createActingDemo(new Date('2026-12-01T05:00:00Z'));
  const finalMinute = new Date('2026-12-23T04:59:59.999Z');
  const nextWednesday = new Date('2026-12-23T05:00:00Z');
  const play = (account: string, now: Date, payload = {}, league: 'acting' | 'idols' = 'acting') =>
    wednesdayBingo(session, league, account, now, payload, () => true);

  for (const league of ['acting', 'idols'] as const) {
    const test = createActingDemo(new Date('2026-12-01T05:00:00Z'));
    const day = '2026-12-16';
    const questions = league === 'acting' ? [118, 109, 33, 96, 99, 0, 1, 2, 3] : [90, 163, 169, 95, 160, 0, 1, 2, 3];
    const open = (payload = {}) => wednesdayBingo(test, league, 'legacy', wednesday, payload, () => true);
    const [a, b, c] = (await open()).people!.map(person => person.id);
    await test.saveBingoBoard({ league, day, participantId: 'legacy', questions, answers: [a, ...Array(8).fill(null)] });
    const saved = await open();
    assert.deepEqual(saved.cells.map(cell => cell.required), [2, league === 'acting' ? 3 : 2, 1, 1, 2, 1, 1, 1, 1]);
    assert.deepEqual(saved.cells[0].answers, [a]);
    for (const personIds of [[a], [a, a], [a, b, c], []]) {
      await assert.rejects(open({ day, cell: 0, personIds }), { code: 'BINGO_SELECTION' });
    }
    await assert.rejects(open({ day, cell: 2, personIds: [a, b] }), { code: 'BINGO_SELECTION' });
    await assert.rejects(open({ day, cell: 0, personIds: [a, 'unknown'] }), { code: 'BINGO_PERSON' });
    await open({ day, cell: 0, personIds: [a, b] });
    await open({ day, cell: 0, personIds: [a, b] });
    assert.deepEqual((await open()).cells[0].answers, [a, b]);
    await open({ day, cell: 0, personIds: [a, c] });
    assert.deepEqual(await test.bingoAwards(league, day, day), [a, c].map(id => ({ day, id, points: 50 })));
    if (league === 'acting') {
      await open({ day, cell: 1, personIds: [a, b, c] });
      assert.deepEqual((await open()).cells[1].answers, [a, b, c]);
    }
  }
  assert.equal(bingoRequired('acting', 170), 2);
  const saturday = new Date('2026-12-12T12:00:00-05:00');
  const midweek = createActingDemo(saturday);
  const first = await wednesdayBingo(midweek, 'acting', 'alex', saturday, {});
  const chosen = first.people![0].id;
  const points = async () => (await actingOverview(midweek, saturday)).ranking.find(row => row.id === chosen)!.points;
  const before = await points();
  const choice = { day: first.day, cell: 0, personIds: first.people!.slice(0, first.cells[0].required).map(p => p.id) };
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
    const pick = { day: board.day, cell: 8, personIds: board.people!.slice(2, 2 + board.cells[8].required).map(p => p.id) };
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
  const extras = acting.people!.slice(2, 1 + acting.cells[0].required).map(p => p.id);
  const move = { cell: 0, day: acting.day, personIds: [personId, ...extras] };
  await assert.rejects(() => play('alex', wednesday, { ...move, cell: -1 }), { code: 'BINGO_SELECTION' });
  await assert.rejects(() => play('alex', wednesday, { ...move, cell: 9 }), { code: 'BINGO_SELECTION' });
  await assert.rejects(() => play('alex', wednesday, { ...move, personIds: [idols.people![0].id, ...extras] }), { code: 'BINGO_PERSON' });
  await assert.rejects(() => play('unopened', wednesday, move), { code: 'BINGO_NOT_OPEN' });
  const score = async (id: string) => (await actingOverview(session, finalMinute)).ranking.find(row => row.id === id)!.points;
  const oldScore = await score(personId);
  const otherId = acting.people![1].id;
  const otherScore = await score(otherId);
  const answered = await play('alex', finalMinute, move);
  assert.equal(answered.cells[move.cell].answer, personId);
  assert.equal(answered.people, undefined);
  assert.equal(await score(personId), oldScore + 50);
  await play('alex', finalMinute, move);
  assert.equal(await score(personId), oldScore + 50);
  assert.deepEqual((await play('alex', finalMinute)).cells, answered.cells);
  const changed = await play('alex', finalMinute, { ...move, personIds: [otherId, ...extras] });
  assert.equal(changed.cells[move.cell].answer, otherId);
  assert.equal(await score(personId), oldScore);
  assert.equal(await score(otherId), otherScore + 50);
  assert.ok((await play('sam', finalMinute)).cells.every(cell => cell.answer === null));
  assert.ok((await play('alex', finalMinute, {}, 'idols')).cells.every(cell => cell.answer === null));
  await assert.rejects(() => play('alex', nextWednesday, move), { code: 'BINGO_STALE' });
  const next = await play('alex', nextWednesday);
  assert.ok(next.cells.every(cell => cell.answer === null && !actingQuestions.has(cell.question) &&
    !other.cells.some(previous => previous.question === cell.question)));
  const idolIds = idols.people!.slice(-idols.cells[0].required).map(p => p.id);
  await play('alex', finalMinute, { ...move, personIds: idolIds }, 'idols');
  assert.deepEqual(await session.bingoAwards('idols', idols.day, idols.day), idolIds.map(id => ({ day: idols.day, id, points: 50 })));
  console.log('Bingo: fecha de Panamá, catálogo completo, rotación y 50 puntos sin duplicados verificados.');
}
