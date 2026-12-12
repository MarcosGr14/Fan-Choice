import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createActingDemo } from '../repositories/actingPersistence';
import { leagueStore } from '../repositories/leagueStore';
import { weeklyGame } from './weeklyGames';
import type { GameState } from '../types/weeklyGames';

export async function runWeeklyGameTests() {
  const firstWednesday = new Date('2026-12-10T04:59:59.999Z');
  const firstThursday = new Date('2026-12-10T05:00:00.000Z');
  const friday = new Date('2026-12-12T00:26:38.000Z');
  const sunday = new Date('2026-12-14T04:59:59.999Z');
  const monday = new Date('2026-12-14T05:00:00.000Z');
  const session = createActingDemo(new Date('2026-12-06T05:00:00Z'));
  const open = (account: string, now: Date) => weeklyGame(session, leagueStore, 'acting', account, now, { category: 'male' });
  async function pass(account: string, state: GameState, now: Date) {
    return weeklyGame(session, leagueStore, 'acting', account, now, { category: state.category, decision: 'pass',
      seasonId: state.seasonId, week: state.week, position: state.position, cardId: state.cards[0].id });
  }

  const originalRound = (await open('alex', firstWednesday)).state;
  assert.equal(originalRound.week, '2026-12-07');
  assert.equal(originalRound.closesAt, firstThursday.toISOString());
  await weeklyGame(session, leagueStore, 'acting', 'alex', firstWednesday, {
    category: 'male', decision: 'super', seasonId: originalRound.seasonId, week: originalRound.week,
    position: originalRound.position, cardId: originalRound.cards[0].id,
  });
  await assert.rejects(() => pass('alex', originalRound, firstThursday), { code: 'GAME_PERIOD' });
  const weekly = (await open('alex', friday)).state;
  assert.equal(weekly.week, '2026-12-10');
  assert.equal(weekly.closesAt, monday.toISOString());
  assert.equal(weekly.position, 0);
  assert.equal((await session.gameVotes('acting', originalRound.seasonId, originalRound.week, 'alex'))[0].points, 50);
  const lineup = async (account: string, date = sunday) => {
    let { state } = await open(account, date);
    const cards: string[] = [];
    while (state.cards.length) {
      assert.equal(state.cards.length, 1);
      cards.push(state.cards[0].id);
      const next = await pass(account, state, date);
      assert.equal(next.vote?.points, 0);
      state = next.state;
    }
    return cards;
  };
  const first = await lineup('alex');
  const second = await lineup('sam');
  assert.equal(new Set(first).size, 25);
  assert.equal(new Set(second).size, 25);
  assert.equal(first.filter(id => second.includes(id)).length, 0);
  assert.equal((await session.load()).entries.length, 1);
  await assert.rejects(() => pass('alex', weekly, monday), { code: 'GAME_PERIOD' });
  const next = (await open('alex', monday)).state;
  assert.equal(next.week, '2026-12-14');
  assert.equal(next.position, 0);
  assert.equal(next.progress.male?.supersLeft, 5);
  assert.equal(next.progress.female?.supersLeft, 5);
  const following = await lineup('alex', monday);
  assert.equal(first.filter(id => following.includes(id)).length, 0);
  const legacy = createActingDemo(new Date('2026-12-06T05:00:00Z'));
  const legacyCards = (await session.gameRound('acting', weekly.seasonId, weekly.week))!.decks.byParticipant!.alex;
  await legacy.saveGameRound({ league: 'acting', seasonId: weekly.seasonId, week: weekly.week, decks: legacyCards });
  const oldOrderKey = (id: string) => createHash('sha256').update(
    JSON.stringify(['acting', weekly.seasonId, weekly.week, 'male', 'alex', id])).digest('hex');
  const voted = legacyCards.male!.map(([card]) => card)
    .sort((a, b) => oldOrderKey(a.id).localeCompare(oldOrderKey(b.id)))[0];
  await legacy.saveGameVote({ league: 'acting', seasonId: weekly.seasonId, week: weekly.week,
    participantId: 'alex', day: '2026-12-13', category: 'male', position: 0, cardId: voted.id, decision: 'super', points: 50 });
  const upgraded = await weeklyGame(legacy, leagueStore, 'acting', 'alex', sunday, { category: 'male' });
  assert.equal(upgraded.state.position, 1);
  assert.equal(upgraded.state.progress.male?.supersLeft, 4);
  assert.notEqual(upgraded.state.cards[0].id, voted.id);
  const legacyVotes = await legacy.gameVotes('acting', weekly.seasonId, weekly.week, 'alex');
  assert.deepEqual(legacyVotes.map(vote => [vote.cardId, vote.points]), [[voted.id, 50]]);
  assert.deepEqual((await weeklyGame(legacy, leagueStore, 'acting', 'alex', sunday, { category: 'male' })).state, upgraded.state);
  const wednesday = new Date('2026-12-17T04:59:59.999Z');
  const thursday = new Date('2026-12-17T05:00:00.000Z');
  const nextMonday = new Date('2026-12-21T05:00:00.000Z');
  const beforeThursday = (await open('alex', wednesday)).state;
  assert.equal(beforeThursday.position, 25);
  assert.equal(beforeThursday.closesAt, thursday.toISOString());
  const mondaySam = (await open('sam', wednesday)).state;
  const afterThursday = (await open('alex', thursday)).state;
  assert.equal(afterThursday.week, '2026-12-17');
  assert.equal(afterThursday.closesAt, nextMonday.toISOString());
  assert.equal(afterThursday.position, 0);
  assert.equal(afterThursday.progress.male?.supersLeft, 5);
  assert.equal(following.filter(id => id === afterThursday.cards[0].id).length, 0);
  await assert.rejects(() => pass('sam', mondaySam, thursday), { code: 'GAME_PERIOD' });
  assert.equal((await open('alex', nextMonday)).state.week, '2026-12-21');

  for (const league of ['acting-duels', 'idol-duels', 'groups'] as const) {
    const game = createActingDemo(new Date('2026-12-06T05:00:00Z'));
    const launch = (account: string, date: Date) => weeklyGame(game, leagueStore, league, account, date, { category: 'duels' });
    const fridayRound = (await launch('alex', friday)).state;
    assert.equal(fridayRound.week, '2026-12-10');
    assert.equal(fridayRound.closesAt, monday.toISOString());
    assert.deepEqual((await launch('alex', sunday)).state, fridayRound);
    let { state } = await launch('alex', monday);
    const other = (await launch('sam', monday)).state;
    assert.equal(state.progress.duels?.total, 5);
    assert.equal(other.position, 0);
    const decks = (await game.gameRound(league, state.seasonId, state.week))!.decks.byParticipant!;
    const firstDraw = decks.alex.duels!.flat().map(card => card.id);
    const secondDraw = decks.sam.duels!.flat().map(card => card.id);
    assert.equal(new Set(firstDraw).size, 10);
    assert.equal(new Set(secondDraw).size, 10);
    assert.ok(firstDraw.every(id => !secondDraw.includes(id)));
    const firstPick = state.cards[0].id;
    for (let index = 0; index < 5; index++) {
      assert.equal(state.cards.length, 2);
      const nextPlay = await weeklyGame(game, leagueStore, league, 'alex', monday, {
        category: 'duels', decision: 'duel', seasonId: state.seasonId, week: state.week,
        position: state.position, cardId: state.cards[0].id,
      });
      assert.equal(nextPlay.vote?.points, 25);
      state = nextPlay.state;
    }
    assert.equal(state.position, 5);
    assert.deepEqual(state.cards, []);
    assert.equal((await launch('alex', wednesday)).state.position, 5);
    assert.equal((await launch('alex', thursday)).state.position, 0);
    assert.equal((await game.gameVotes(league, state.seasonId, state.week, 'alex')).reduce((sum,vote)=>sum+vote.points,0), 125);
    if (league === 'acting-duels') {
      const entries = (await game.load()).entries.filter(entry => entry.kind === 'duels');
      assert.equal(entries.length, 5);
      assert.deepEqual(entries[0].awards, [{ id: firstPick, points: 25 }]);
    }
  }
  const idolMatch = (await weeklyGame(session, leagueStore, 'idols', 'alex', friday, { category: 'female' })).state;
  assert.equal(idolMatch.week, '2026-12-10');
  assert.equal(idolMatch.closesAt, monday.toISOString());
  console.log('Juegos: sorteos separados, reinicios lunes y jueves, cinco duelos y puntos guardados.');
}
