import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createActingDemo } from '../repositories/actingPersistence';
import { leagueStore } from '../repositories/leagueStore';
import { weeklyGame } from './weeklyGames';
import type { GameState } from '../types/weeklyGames';

export async function runWeeklyGameTests() {
  const sunday = new Date('2026-12-14T04:59:59.999Z');
  const monday = new Date('2026-12-14T05:00:00.000Z');
  const session = createActingDemo(new Date('2026-12-06T05:00:00Z'));
  const open = (account: string, now: Date) => weeklyGame(session, leagueStore, 'acting', account, now, { category: 'male' });
  async function pass(account: string, state: GameState, now: Date) {
    return weeklyGame(session, leagueStore, 'acting', account, now, { category: state.category, decision: 'pass',
      seasonId: state.seasonId, week: state.week, position: state.position, cardId: state.cards[0].id });
  }

  const weekly = (await open('alex', sunday)).state;
  assert.equal(weekly.week, '2026-12-07');
  assert.equal(weekly.closesAt, monday.toISOString());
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
  assert.equal((await session.load()).entries.length, 0);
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
  console.log('Juegos semanales: sorteos separados, rotación semanal y Pass sin puntos.');
}
