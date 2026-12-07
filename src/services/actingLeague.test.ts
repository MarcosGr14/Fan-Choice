import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createActingDemo } from '../repositories/actingPersistence';
import { actingCaps, actingDiceScopes, type ActingAward } from '../types/acting';
import { actingOverview, actingPeriods, actingStatus, addActingWork, submitActing } from './actingLeague';

export async function runActingTests() {
  const date = new Date('2026-12-07T05:30:00Z');
  const session = createActingDemo(new Date('2026-12-01T05:00:00Z'));
  const overview = await actingOverview(session, date);
  assert.equal(overview.people.length, 230);
  assert.equal(new Set(overview.people.map(person => person.id)).size, 230);
  assert.equal(new Set(overview.people.map(person => person.portrait)).size, 230);
  assert(overview.people.every(person => person.portrait && existsSync('public' + person.portrait)));
  const leeJooMyung = overview.people.find(person => person.id === 'kr-m-026');
  assert.deepEqual(leeJooMyung && { name: leeJooMyung.name, category: leeJooMyung.category },
    { name: 'Lee Joo-myung', category: 'female' });
  const totals = (type: 'daily' | 'weekly' | 'monthly') => Object.values(actingCaps)
    .flatMap(table => table[type]).reduce<number>((a, b) => a + b, 0);
  assert.deepEqual([totals('daily'), totals('weekly'), totals('monthly')], [90, 125, 38]);
  const bands = Object.fromEntries(Object.entries(actingCaps).map(([country]) => [country,
    ['male', 'female'].map(category => overview.people.filter(person => person.country === country && person.category === category).length)]));
  assert.deepEqual(bands, { KR: [103, 52], CN: [16, 3], TH: [23, 10], JP: [15, 8] });
  assert.equal(actingPeriods(new Date('2026-12-07T04:59:59Z')).week, '2026-11-30');
  assert.equal(actingPeriods(date).week, '2026-12-07');
  const korea = overview.people.filter(person => person.country === 'KR' && person.category === 'male').map(person => person.id);
  const daily = { kind: 'daily', country: 'KR', category: 'male', ids: korea.slice(0, 35) };
  await assert.rejects(submitActing(session, 'one', undefined, date, { ...daily, ids: korea.slice(0, 36) }), { code: 'ACTING_SELECTION' });
  await assert.rejects(submitActing(session, 'one', undefined, date, { ...daily, expected: 'demo:2026-12-06' }), { code: 'ACTING_PERIOD_CHANGED' });
  await submitActing(session, 'one', undefined, date, daily);
  await assert.rejects(submitActing(session, 'one', undefined, date, daily), { code: 'ACTING_DUPLICATE' });
  const dailyEntry = (await session.load()).entries.find(entry => entry.kind === 'daily')!;
  assert.deepEqual(dailyEntry.awards.slice(0, 7).map(award => award.points), [12, 10, 10, 10, 10, 8, 8]);
  const weekly = { ...daily, kind: 'weekly', ids: korea.slice(0, 46), discovery: korea.slice(46, 48) };
  await submitActing(session, 'one', undefined, date, weekly);
  assert.deepEqual((await session.load()).entries.find(entry => entry.kind === 'weekly')!.awards.slice(0, 7).map(award => award.points),
    [28, 24, 24, 24, 24, 20, 20]);
  const monthly = { ...daily, kind: 'monthly', ids: korea.slice(0, 12) };
  await submitActing(session, 'one', undefined, date, monthly);
  assert.deepEqual((await session.load()).entries.find(entry => entry.kind === 'monthly')!.awards.slice(0, 7).map(award => award.points),
    [65, 55, 55, 55, 55, 45, 45]);
  await submitActing(session, 'one', undefined, date, { ...daily, kind: 'opening', ids: korea });
  await assert.rejects(submitActing(session, 'two', undefined, new Date('2026-12-08T05:00Z'), { ...daily, kind: 'opening' }), { code: 'ACTING_CLOSED' });
  await assert.rejects(submitActing(session, 'one', undefined, date, { ...monthly, kind: 'birthday' }), { code: 'ACTING_CLOSED' });
  await submitActing(session, 'one', '1999-12-07', date, { ...monthly, kind: 'birthday' });

  const roll = await submitActing(session, 'one', undefined, date, { kind: 'roll' }, () => 6);
  assert(roll.dice?.pending);
  const scopes = actingDiceScopes(roll.dice);
  assert.equal(scopes.length, 8);
  assert(scopes.every(scope => scope.quota === 2));
  const dicePicks = scopes.flatMap(scope => overview.people
    .filter(person => person.country === scope.country && person.category === scope.category).slice(0, 2).map(person => person.id));
  const replay = await submitActing(session, 'one', undefined, date, { kind: 'roll' }, () => 1);
  assert.equal(replay.dice?.face, 6);
  await assert.rejects(submitActing(session, 'one', undefined, date, { kind: 'claim', ids: [...dicePicks.slice(0, -1), korea[3]] }), { code: 'ACTING_SELECTION' });
  const claimed = await submitActing(session, 'one', undefined, date, { kind: 'claim', ids: dicePicks });
  assert.deepEqual(claimed.dice?.awards.map(award => award.id), dicePicks);
  await assert.rejects(submitActing(session, 'one', undefined, date, { kind: 'claim', ids: dicePicks }), { code: 'ACTING_DICE' });
  const nextDay = new Date('2026-12-08T05:30Z');
  const loss = await submitActing(session, 'one', undefined, nextDay, { kind: 'roll' }, () => 1);
  assert.equal(loss.dice?.awards.length, 16);
  for (const scope of scopes) {
    const pool = overview.people.filter(person => person.country === scope.country && person.category === scope.category).map(person => person.id);
    const won: ActingAward[] = loss.dice!.awards.filter(award => pool.includes(award.id));
    assert.equal(won.length, 2);
    assert(won.every(award => award.points === 15));
    assert.equal(won.filter(award => dicePicks.includes(award.id)).length, Math.max(0, 4 - pool.length));
  }
  await session.save({ participantId: 'legacy', key: 'dice:2026-12-07', day: '2026-12-07', seasonId: 'demo', kind: 'dice',
    dice: { country: 'KR', category: 'male', quota: 3, face: 4, pending: true, awards: [] }, awards: [] });
  const legacyReplay = await submitActing(session, 'legacy', undefined, date, { kind: 'roll' }, () => 1);
  assert.equal(legacyReplay.dice?.face, 4);
  const legacyClaim = await submitActing(session, 'legacy', undefined, date, { kind: 'claim', ids: korea.slice(0, 3) });
  assert.equal(legacyClaim.dice?.awards.length, 3);
  assert.equal((await actingStatus(session, 'one', undefined, date)).ballots['demo:daily:2026-12-07:KR:male'].length, 35);

  const hidden = overview.works.find(work => work.id === 'hidden-love-s1')!;
  const watch = { kind: 'watch', workId: hidden.id, ids: hidden.cast.slice(0, 2) };
  await assert.rejects(submitActing(session, 'one', undefined, date, { ...watch, ids: korea.slice(0, 1) }), { code: 'ACTING_SELECTION' });
  await submitActing(session, 'one', undefined, date, watch);
  assert.equal((await actingStatus(session, 'one', undefined, date)).watchRemaining, 0);
  await assert.rejects(submitActing(session, 'one', undefined, date, watch), { code: 'ACTING_DUPLICATE' });
  await assert.rejects(submitActing(session, 'one', undefined, date, { kind: 'watch', workId: 'train-to-busan', ids: ['kr-m-011'] }), { code: 'ACTING_WATCH_CAP' });
  const movie = { title: 'Obra de prueba', year: 2020, country: 'KR', season: null, cast: korea.slice(0, 1), source: 'https://example.test/cast' };
  const { id } = await addActingWork(session, movie, date);
  await assert.rejects(addActingWork(session, { ...movie, title: 'obra de prueba!' }, date), { code: 'ACTING_WORK_DUPLICATE' });
  assert((await actingOverview(session, date)).works.some(work => work.id === id));

  const renNagase = overview.people.find(person => person.id === 'jp-m-015');
  assert.equal(renNagase?.name, 'Ren Nagase');
  const beforeRenBirthday = await actingOverview(session, new Date('2027-01-22T14:59:59Z'));
  const onRenBirthday = await actingOverview(session, new Date('2027-01-22T15:00:00Z'));
  assert(onRenBirthday.celebrations.some(event => event.id === 'jp-m-015'));
  assert.equal(onRenBirthday.ranking.find(entry => entry.id === 'jp-m-015')!.points -
    beforeRenBirthday.ranking.find(entry => entry.id === 'jp-m-015')!.points, 50);
  const eric = overview.people.find(person => person.name === 'Eric');
  assert(!eric, 'Music-only entries must not appear in acting');
  const birthdayPerson = overview.people.find(person => person.name === 'Yoo Seon-ho')!;
  const early = await actingOverview(session, new Date('2027-01-27T14:59:59Z'));
  const midnightInKorea = await actingOverview(session, new Date('2027-01-27T15:00:00Z'));
  assert(!early.celebrations.some(event => event.id === birthdayPerson.id));
  assert(midnightInKorea.celebrations.some(event => event.id === birthdayPerson.id));
  assert.equal(midnightInKorea.ranking.find(entry => entry.id === birthdayPerson.id)!.points -
    early.ranking.find(entry => entry.id === birthdayPerson.id)!.points, 50);
  const finalRank = (await actingOverview(session, new Date('2026-12-14T04:59:59Z'))).ranking;
  await session.advance('Segunda temporada', new Date('2026-12-14T05:00:00Z'), finalRank);
  await assert.rejects(submitActing(session, 'one', undefined, new Date('2026-12-14T12:00Z'), watch), { code: 'ACTING_DUPLICATE' });
  const history = await actingOverview(session, new Date('2026-12-15T00:00Z'), 'demo');
  assert(history.season?.closedAt);
  assert.deepEqual(history.ranking, finalRank);
  assert(history.ranking.find(entry => entry.id === korea[0])!.points >= 125);
  console.log('Actuación: catálogo, cupos, calendario, puntos, repeticiones, dado, vistos y archivo verificados.');
}
