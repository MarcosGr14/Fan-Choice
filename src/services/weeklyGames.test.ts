import assert from 'node:assert/strict';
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
  const lineup = async (account: string) => {
    let { state } = await open(account, sunday);
    const cards: string[] = [];
    while (state.cards.length) {
      assert.equal(state.cards.length, 1);
      cards.push(state.cards[0].id);
      const next = await pass(account, state, sunday);
      assert.equal(next.vote?.points, 0);
      state = next.state;
    }
    return cards;
  };
  const first = await lineup('alex');
  const second = await lineup('sam');
  assert.equal(new Set(first).size, 25);
  assert.deepEqual(new Set(first), new Set(second));
  assert.notDeepEqual(first, second);
  assert.equal((await session.load()).entries.length, 0);
  await assert.rejects(() => pass('alex', weekly, monday), { code: 'GAME_PERIOD' });
  const next = (await open('alex', monday)).state;
  assert.equal(next.week, '2026-12-14');
  assert.equal(next.position, 0);
  assert.equal(next.progress.male?.supersLeft, 5);
  assert.equal(next.progress.female?.supersLeft, 5);
  console.log('Juegos semanales: mismo sorteo con orden propio, Pass sin puntos y renovación a medianoche de Panamá.');
}
