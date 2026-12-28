import assert from 'node:assert/strict';
import { LeagueStore } from '../repositories/leagueStore';
import { PostgresPersistence } from '../repositories/postgresPersistence';
import { today } from './dates';

export async function runListeningCacheTests() {
  const store = new LeagueStore();
  const persistence = Object.create(PostgresPersistence.prototype) as PostgresPersistence;
  const calls: [string | undefined, string | undefined][] = [];
  persistence.loadListeningByDate = async (from, before) => {
    calls.push([from, before]);
    return new Map();
  };
  const start = new Date(today() + 'T12:00:00Z');
  start.setUTCDate(start.getUTCDate() - 20);
  const date = start.toISOString().slice(0,10);
  await store['loadSeasonListening'](persistence, date);
  await store['loadSeasonListening'](persistence, date);
  assert.equal(calls.length, 3);
  assert.equal(calls.filter(([from, before]) => from === date && !!before).length, 1);
  store.saveListeningRecords(today(), []);
  await store['loadSeasonListening'](persistence, date);
  assert.equal(calls.length, 4);
  store.saveListeningRecords(date, []);
  await store['loadSeasonListening'](persistence, date);
  assert.equal(calls.length, 6);
}
