import { releaseDay } from '../types/watch';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createActingDemo } from '../repositories/actingPersistence';
import { actingCaps, actingDiceScopes, actingVotePoints, discoveryCap, type ActingAward } from '../types/acting';
import { selectWeeklyHighlights } from './highlightSelection';
import { actingRoster, addActingParticipant, actingProfilePeriods, actingClosure, actingOverview, actingPeriods, actingProfileData, actingStatus, addActingWork, submitActing } from './actingLeague';

export async function runActingTests() {
  const date = new Date('2026-12-07T05:30:00Z');
  const session = createActingDemo(new Date('2026-12-01T05:00:00Z'));
  const overview = await actingOverview(session, date);
  assert.equal(overview.people.length, 230);
  assert.equal(new Set(overview.people.map(person => person.id)).size, 230);
  assert.equal(new Set(overview.people.map(person => person.portrait)).size, 230);
  assert(overview.people.every(person => person.portrait && existsSync('public' + person.portrait)));
  const addedCatalog = createActingDemo(date);
  const { id: sakumaId } = await addActingParticipant(addedCatalog, {
    name: 'Daisuke Sakuma', country: 'JP', category: 'male', birthday: '1992-07-05',
  }, date);
  const addedOverview = await actingOverview(addedCatalog, date);
  for (const roster of [addedOverview.people, await actingRoster(addedCatalog)]) {
    const matches = roster.filter(person => person.id === sakumaId);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].portrait, '/acting/portraits/daisuke-sakuma.webp');
    assert(existsSync('public' + matches[0].portrait));
    assert(matches[0].portraitSource?.includes('1002078'));
  }
  const leeJooMyung = overview.people.find(person => person.id === 'kr-m-026');
  assert.deepEqual(leeJooMyung && { name: leeJooMyung.name, category: leeJooMyung.category },
    { name: 'Lee Joo-myung', category: 'female' });
  assert.equal(leeJooMyung?.portrait, '/acting/portraits/lee-joo-myung.webp');
  const totals = (type: 'daily' | 'weekly' | 'monthly') => Object.values(actingCaps)
    .flatMap(table => table[type]).reduce<number>((a, b) => a + b, 0);
  assert.deepEqual([totals('daily'), totals('weekly'), totals('monthly')], [131, 181, 58]);
  for (const kind of ['daily', 'weekly', 'monthly'] as const) {
    const [first, last] = { daily: [45, 3], weekly: [65, 9], monthly: [70, 30] }[kind];
    for (const table of Object.values(actingCaps)) {
      for (const cap of table[kind]) {
        const orderedCap = cap - (kind === 'weekly' ? discoveryCap(cap) : 0);
        const points = Array.from({ length: orderedCap }, (_, rank) => actingVotePoints(kind, rank, orderedCap));
        assert.equal(points[0], first);
        assert.equal(points.at(-1), last);
        assert(points.every((point, rank) => Number.isInteger(point) && point > 0 &&
          (rank === 0 || point < points[rank - 1])));
      }
    }
  }
  assert.equal(actingVotePoints('monthly', 0, 1), 70);

  const bands = Object.fromEntries(Object.entries(actingCaps).map(([country]) => [country,
    ['male', 'female'].map(category => overview.people.filter(person => person.country === country && person.category === category).length)]));
  assert.deepEqual(bands, { KR: [103, 52], CN: [16, 3], TH: [23, 10], JP: [15, 8] });
  assert.equal(actingPeriods(new Date('2026-12-07T04:59:59Z')).week, '2026-11-30');
  assert.equal(actingPeriods(date).week, '2026-12-07');
  const korea = overview.people.filter(person => person.country === 'KR' && person.category === 'male').map(person => person.id);
  const globalSession = createActingDemo(new Date('2026-12-01T05:00:00Z'));
  const foreign = overview.people.find(person => person.category === 'male' && person.country === 'JP')!.id;
  const actress = overview.people.find(person => person.category === 'female')!.id;
  const top = [foreign, ...korea.slice(0, 9)];
  const ultimate = { kind: 'ultimate', category: 'male', ids: top };
  for (const ids of [[], [actress], [foreign, foreign], [...top, korea[9]]]) {
    await assert.rejects(submitActing(globalSession, 'one', undefined, date, { ...ultimate, ids }), { code: 'ACTING_SELECTION' });
  }
  const first = await submitActing(globalSession, 'one', undefined, date, ultimate);
  assert.deepEqual(first.ballots['demo:ultimate:2026-12-07:global:male'].map(a => a.points),
    [250, 233, 217, 200, 183, 167, 150, 133, 117, 100]);
  const ultimateSunday = new Date('2026-12-14T04:59:59Z');
  await assert.rejects(submitActing(globalSession, 'one', undefined, ultimateSunday, { ...ultimate, country: 'JP' }),
    { code: 'ACTING_DUPLICATE' });
  await submitActing(globalSession, 'one', undefined, date, { ...ultimate, category: 'female', ids: [actress] });
  await submitActing(globalSession, 'two', undefined, date, { ...ultimate, ids: [foreign, korea[0]] });
  assert.equal((await actingProfileData(globalSession, foreign, date)).breakdownThrough('2026-12-07').get('ultimate'), 500);
  const next = await submitActing(globalSession, 'one', undefined, new Date('2026-12-14T05:00:00Z'), ultimate);
  assert.deepEqual(Object.keys(next.ballots), ['demo:ultimate:2026-12-14:global:male']);

  const daily = { kind: 'daily', country: 'KR', category: 'male', ids: korea.slice(0, 43) };
  await assert.rejects(submitActing(session, 'one', undefined, date, { ...daily, ids: korea.slice(0, 44) }), { code: 'ACTING_SELECTION' });
  await assert.rejects(submitActing(session, 'one', undefined, date, { ...daily, expected: 'demo:2026-12-06' }), { code: 'ACTING_PERIOD_CHANGED' });
  await submitActing(session, 'one', undefined, date, daily);
  await assert.rejects(submitActing(session, 'one', undefined, date, daily), { code: 'ACTING_DUPLICATE' });
  const dailyEntry = (await session.load()).entries.find(entry => entry.kind === 'daily')!;
  assert.deepEqual(dailyEntry.awards.map(award => award.points), Array.from({ length: 43 }, (_, rank) => 45 - rank));
  await submitActing(session, 'partial', undefined, date, { ...daily, ids: korea.slice(0, 3) });
  const partial = await actingStatus(session, 'partial', undefined, date);
  assert.deepEqual(partial.ballots['demo:daily:2026-12-07:KR:male'].map(award => award.points), [45, 44, 43]);
  const weekly = { ...daily, kind: 'weekly', ids: korea.slice(0, 57), discovery: korea.slice(57, 59) };
  await submitActing(session, 'one', undefined, date, weekly);
  assert.deepEqual((await session.load()).entries.find(entry => entry.kind === 'weekly')!.awards.map(award => award.points),
    [...Array.from({ length: 57 }, (_, rank) => 65 - rank), 20, 20]);
  const monthly = { ...daily, kind: 'monthly', ids: korea.slice(0, 15) };
  await submitActing(session, 'one', undefined, date, monthly);
  assert.deepEqual((await session.load()).entries.find(entry => entry.kind === 'monthly')!.awards.slice(0, 7).map(award => award.points),
    [70, 67, 64, 61, 59, 56, 53]);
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
  // Panama midnight, separate accounts and independent holiday/daily rolls.
  const events = createActingDemo(date);
  const eve = new Date('2026-12-24T05:00Z');
  const christmas = new Date('2026-12-25T05:00Z');
  const newYear = new Date('2027-01-01T05:00Z');
  const specialRoll = { kind: 'roll', festive: true };
  const holidayGift = { kind: 'holiday', category: 'male', ids: korea };
  await assert.rejects(submitActing(events, 'one', undefined, new Date(+eve - 1), specialRoll), { code: 'ACTING_CLOSED' });
  await assert.rejects(submitActing(events, 'one', undefined, eve, holidayGift), { code: 'ACTING_CLOSED' });
  await submitActing(events, 'one', undefined, eve, { kind: 'roll' }, () => 6);
  await submitActing(events, 'one', undefined, eve, specialRoll, () => 5);
  const both = await submitActing(events, 'one', undefined, new Date(+christmas - 1), specialRoll, () => 1);
  assert.equal(both.dice?.face, 6);
  assert.equal(both.holidayDice?.face, 5);
  const claim = { kind: 'claim', festive: true, ids: dicePicks };
  const festiveResult = await submitActing(events, 'one', undefined, eve, claim);
  assert.equal(festiveResult.holidayDice?.awards.length, 16);
  assert(festiveResult.holidayDice.awards.every(a => a.points === 80));
  assert(festiveResult.dice?.pending);
  assert.deepEqual(festiveResult.diceExcluded, []);
  await assert.rejects(submitActing(events, 'one', undefined, eve, claim), { code: 'ACTING_DICE' });
  const normal = await submitActing(events, 'one', undefined, eve, { ...claim, festive: false });
  assert(normal.dice?.awards.every(a => a.points === 15));
  const christmasRoll = await submitActing(events, 'one', undefined, christmas, specialRoll, () => 6);
  assert.equal(christmasRoll.holiday?.kind, 'gift');
  assert.equal(christmasRoll.extraHoliday?.kind, 'roll');
  assert(christmasRoll.holidayDice?.pending);
  const christmasClaim = await submitActing(events, 'one', undefined, christmas, claim);
  assert(christmasClaim.holidayDice?.awards.length === 16 && christmasClaim.holidayDice.awards.every(a => a.points === 80));
  const gifts = await submitActing(events, 'one', undefined, christmas, holidayGift);
  assert.equal(gifts.holidayDice?.awards.length, 16);
  assert.equal(gifts.ballots['demo:holiday:2026-12-25:global:male'].length, korea.length);
  assert(gifts.ballots['demo:holiday:2026-12-25:global:male'].every(a => a.points === 100));
  await assert.rejects(submitActing(events, 'one', undefined, christmas, { ...holidayGift, country: 'JP' }), { code: 'ACTING_DUPLICATE' });
  const profile = await actingProfileData(events, dicePicks[0], christmas);
  assert.equal(profile.breakdownThrough('2026-12-25').get('holiday'), 260);
  assert.equal(profile.breakdownThrough('2026-12-25').get('dice'), 15);
  await submitActing(events, 'two', undefined, christmas, holidayGift);
  const automatic = await submitActing(events, 'one', undefined, new Date(+newYear - 1), specialRoll, () => 2);
  assert.equal(automatic.holidayDice?.awards.length, 16);
  assert(automatic.holidayDice.awards.every(a => a.points === 80));
  await assert.rejects(submitActing(events, 'one', undefined, newYear, { ...holidayGift, ids: korea.slice(0, 11) }), { code: 'ACTING_SELECTION' });
  for (const category of ['male', 'female']) {
    const ids = overview.people.filter(person => person.category === category).slice(-10).map(p => p.id);
    const result = await submitActing(events, 'one', undefined, newYear, { ...holidayGift, category, ids });
    assert.equal(result.ballots['demo:holiday:2027-01-01:global:' + category].length, 10);
  }
  await assert.rejects(submitActing(events, 'one', undefined, new Date('2027-01-02T05:00Z'), holidayGift), { code: 'ACTING_CLOSED' });
  for (const day of ['01', '14']) {
    const today = new Date('2027-02-' + day + 'T05:00Z');
    const birthdayVote = { ...daily, kind: 'birthday', ids: korea };
    const result = await submitActing(events, day, '2000-02-' + day, today, birthdayVote);
    assert(Object.values(result.ballots).flat().every(a => a.points === 50));
    await assert.rejects(submitActing(events, 'other', '2000-02-02', today, birthdayVote), { code: 'ACTING_CLOSED' });
  }

  const replay = await submitActing(session, 'one', undefined, date, { kind: 'roll' }, () => 1);
  assert.equal(replay.dice?.face, 6);
  await assert.rejects(submitActing(session, 'one', undefined, date, { kind: 'claim', ids: [...dicePicks.slice(0, -1), korea[3]] }), { code: 'ACTING_SELECTION' });
  const claimed = await submitActing(session, 'one', undefined, date, { kind: 'claim', ids: dicePicks });
  assert.deepEqual(claimed.dice?.awards.map(award => award.id), dicePicks);
  await assert.rejects(submitActing(session, 'one', undefined, date, { kind: 'claim', ids: dicePicks }), { code: 'ACTING_DICE' });
  const nextDay = new Date('2026-12-08T05:30Z');
  const loss = await submitActing(session, 'one', undefined, nextDay, { kind: 'roll' }, () => 1);
  assert.equal(loss.dice?.awards.length, 16);
  const afterIntake = await actingOverview(session, nextDay);
  for (const scope of scopes) {
    const pool = afterIntake.people.filter(person => person.country === scope.country && person.category === scope.category).map(person => person.id);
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
  assert.equal((await actingStatus(session, 'one', undefined, date)).ballots['demo:daily:2026-12-07:KR:male'].length, 43);

  const chinaActresses = afterIntake.people.filter(person => person.country === 'CN' && person.category === 'female')
    .map(person => person.id);
  assert.equal(chinaActresses.length, 24);
  const chinaVote = { country: 'CN', category: 'female' };
  const chinaDaily = { ...chinaVote, kind: 'daily', ids: chinaActresses.slice(0, 11) };
  await assert.rejects(submitActing(session, 'china', undefined, nextDay, { ...chinaDaily, ids: chinaActresses.slice(0, 12) }),
    { code: 'ACTING_SELECTION' });
  const chinaDailyStatus = await submitActing(session, 'china', undefined, nextDay, chinaDaily);
  const chinaPoints = chinaDailyStatus.ballots['demo:daily:2026-12-08:CN:female'].map(award => award.points);
  assert.deepEqual(chinaPoints, [45, 41, 37, 32, 28, 24, 20, 16, 11, 7, 3]);

  const chinaWeekly = { ...chinaVote, kind: 'weekly', ids: chinaActresses.slice(0, 13), discovery: chinaActresses.slice(13, 15) };
  const chinaWeeklyStatus = await submitActing(session, 'china', undefined, nextDay, chinaWeekly);
  const weeklyPoints = chinaWeeklyStatus.ballots['demo:weekly:2026-12-07:CN:female'].map(award => award.points);
  assert.equal(weeklyPoints.length, 15);
  assert.equal(weeklyPoints[0], 65);
  assert.deepEqual(weeklyPoints.slice(-3), [9, 20, 20]);

  const chinaMonthly = { ...chinaVote, kind: 'monthly', ids: chinaActresses.slice(0, 6) };
  const chinaMonthlyStatus = await submitActing(session, 'china', undefined, nextDay, chinaMonthly);
  assert.deepEqual(chinaMonthlyStatus.ballots['demo:monthly:2026-12:CN:female'].map(award => award.points), [70, 62, 54, 46, 38, 30]);

  const oldPoints = [{ id: chinaActresses[0], points: 14 }, { id: chinaActresses[1], points: 3 }];
  const oldKey = 'demo:daily:2026-12-08:CN:female';
  await session.save({ participantId: 'old-cap', key: oldKey, day: '2026-12-08', seasonId: 'demo',
    kind: 'daily', awards: oldPoints, dice: null });
  assert.deepEqual((await actingStatus(session, 'old-cap', undefined, nextDay)).ballots[oldKey], oldPoints);
  await assert.rejects(submitActing(session, 'old-cap', undefined, nextDay, chinaDaily), { code: 'ACTING_DUPLICATE' });

  // Dilraba takes over the existing ballot slot so saved awards still count.
  const replacement = createActingDemo(new Date('2026-12-01T05:00:00Z'));
  await replacement.save({ participantId: 'one', seasonId: 'demo', key: 'existing-vote',
    day: '2026-12-08', kind: 'weekly', awards: [{ id: 'cn-f-022', points: 45 }], dice: null });
  const replaced = await actingOverview(replacement, nextDay);
  assert.equal(replaced.people.find(person => person.id === 'cn-f-022')?.name, 'Dilraba Dilmurat');
  assert(!replaced.people.some(person => person.name === 'Zheng Shuang'));
  assert.equal(replaced.ranking.find(award => award.id === 'cn-f-022')?.points, 45);
  const birthday = await actingOverview(replacement, new Date('2027-06-02T16:00:00Z'));
  assert(birthday.celebrations.some(event => event.id === 'cn-f-022' && event.date === '2027-06-03'));
  assert.equal(birthday.ranking.find(award => award.id === 'cn-f-022')?.points, 95);

  const newPeople = afterIntake.people.filter(person => person.joinedAt);
  assert.equal(afterIntake.people.length, 327);
  assert.equal(newPeople.length, 97);
  assert.equal(new Set(afterIntake.people.map(person => person.id)).size, 327);
  assert.equal(newPeople.filter(person => person.originCountry === 'TW' && person.country === 'CN').length, 5);
  assert.equal(new Set(afterIntake.people.map(person => person.portrait)).size, 327);
  assert(afterIntake.people.every(person => person.portrait && existsSync('public' + person.portrait)));
  assert.deepEqual(newPeople.filter(person => !person.portraitSource).map(person => person.id), ['kr-m-115']);
  assert.equal((await actingStatus(session, 'one', undefined, date)).openingRounds.length, 0);
  const round = (await actingStatus(session, 'one', undefined, nextDay)).openingRounds[0];
  assert.deepEqual(round.ids, newPeople.map(person => person.id));
  const yuta = newPeople.find(person => person.name === 'Nakamoto Yuta')!;
  const beforeFavorites = (await actingOverview(session, nextDay)).ranking.find(row => row.id === yuta.id)!.points;
  const earlierSeason = createActingDemo(new Date('2026-10-01T05:00:00Z'));
  assert.equal((await actingOverview(earlierSeason, nextDay)).ranking.find(row => row.id === yuta.id)?.points, 0);
  const newFavorites = { kind: 'new-opening', batch: round.id, ids: [yuta.id, newPeople[0].id] };
  await assert.rejects(submitActing(session, 'one', undefined, date, newFavorites), { code: 'ACTING_CLOSED' });
  await assert.rejects(submitActing(session, 'one', undefined, nextDay, { ...newFavorites, ids: [korea[0]] }),
    { code: 'ACTING_SELECTION' });
  await assert.rejects(submitActing(session, 'one', undefined, nextDay, { ...newFavorites, ids: [yuta.id, yuta.id] }),
    { code: 'ACTING_SELECTION' });
  const response = await submitActing(session, 'one', undefined, nextDay, newFavorites);
  assert.deepEqual(response.openingRounds, []);
  assert.equal(response.ballots['demo:opening:season:KR:male'].length, korea.length);
  const intakeAwards = (await session.load()).entries.find(entry => entry.key.includes(':opening-new:'))!.awards;
  assert.deepEqual(intakeAwards, newFavorites.ids.map(id => ({ id, points: 5 })));
  assert.equal((await actingOverview(session, nextDay)).ranking.find(row => row.id === yuta.id)?.points, beforeFavorites + 5);
  assert.equal((await actingStatus(session, 'two', undefined, nextDay)).openingRounds.length, 1);
  assert.deepEqual((await submitActing(session, 'two', undefined, nextDay, { ...newFavorites, ids: [] })).openingRounds, []);
  await assert.rejects(submitActing(session, 'one', undefined, nextDay, newFavorites), { code: 'ACTING_DUPLICATE' });

  const earlySeason = createActingDemo(new Date('2026-12-07T05:00:00Z'));
  await assert.rejects(submitActing(earlySeason, 'one', undefined, nextDay,
    { kind: 'opening', country: 'JP', category: 'male', ids: [yuta.id] }), { code: 'ACTING_SELECTION' });
  const laterSeason = createActingDemo(new Date('2026-12-09T05:00:00Z'));
  const nextSeasonDay = new Date('2026-12-09T06:00:00Z');
  assert.deepEqual((await actingStatus(laterSeason, 'one', undefined, nextSeasonDay)).openingRounds, []);
  await submitActing(laterSeason, 'one', undefined, nextSeasonDay,
    { kind: 'opening', country: 'JP', category: 'male', ids: [yuta.id] });

  const afterJapanIntake = new Date('2026-12-10T03:31:00Z');
  const japanOverview = await actingOverview(session, afterJapanIntake);
  assert.equal(japanOverview.people.length, 329);
  const japanAdditions = japanOverview.people.filter(person => person.joinedAt === '2026-12-10T03:30:00.000Z');
  assert.deepEqual(japanAdditions.map(({ name, country, category }) => ({ name, country, category })), [
    { name: 'Sano Hayato', country: 'JP', category: 'male' },
    { name: 'Murakami Maito Raul', country: 'JP', category: 'male' },
  ]);
  assert(japanAdditions.every(person => person.portrait && existsSync('public' + person.portrait)));
  assert.equal(japanOverview.people.filter(person => person.name === 'Yoshikawa Ai').length, 1);
  const japanRounds = (await actingStatus(session, 'one', undefined, afterJapanIntake)).openingRounds;
  assert.equal(japanRounds.length, 1);
  assert.deepEqual(japanRounds[0].ids, japanAdditions.map(person => person.id));
  const japanFavorites = { kind: 'new-opening', batch: japanRounds[0].id, ids: ['jp-f-012'] };
  await assert.rejects(submitActing(session, 'one', undefined, afterJapanIntake, japanFavorites), { code: 'ACTING_SELECTION' });
  await submitActing(session, 'one', undefined, afterJapanIntake, { ...japanFavorites, ids: [japanAdditions[0].id] });
  assert.deepEqual((await actingStatus(session, 'one', undefined, afterJapanIntake)).openingRounds, []);
  assert.equal((await actingStatus(session, 'two', undefined, afterJapanIntake)).openingRounds.length, 1);

  assert.equal(releaseDay('05/03/2018'), '2018-03-05');
  assert.equal(releaseDay('05032018'), '2018-03-05');
  assert.equal(releaseDay('2018-03-05'), '2018-03-05');
  assert.equal(releaseDay('29/02/2018'), '');
  const movie = { title: 'Obra de prueba', countedOn: '2026-10-01', country: 'KR', season: null,
    cast: korea.slice(0, 4), source: 'https://example.test/cast' };
  for (const countedOn of ['1887-09-30', '2201-11-01', '2027-02-30', '2026-2-01']) {
    await assert.rejects(addActingWork(session, { ...movie, countedOn }), { code: 'ACTING_WATCH_WINDOW' });
  }
  const { id } = await addActingWork(session, movie);
  const upcoming = await addActingWork(session, { ...movie, title: 'El último episodio', season: 2, countedOn: '2027-10-31' });
  await assert.rejects(addActingWork(session, { ...movie, title: 'obra de prueba!' }), { code: 'ACTING_WORK_DUPLICATE' });
  const watch = { kind: 'watch', workId: id, completed: true, favoriteId: korea[1] };
  await assert.rejects(submitActing(session, 'one', undefined, date, { ...watch, completed: false }), { code: 'ACTING_WATCH_INCOMPLETE' });
  await assert.rejects(submitActing(session, 'one', undefined, date, { ...watch, favoriteId: korea[4] }), { code: 'ACTING_WATCH_FAVORITE' });
  await assert.rejects(submitActing(session, 'one', undefined, date, { ...watch, workId: upcoming.id }), { code: 'ACTING_WATCH_NOT_RELEASED' });
  const older = await addActingWork(session, { ...movie, title: 'Clásico', countedOn: '1997-03-06' });
  for (const watchedOn of ['2026-09-30', '2026-12-08', '2026-11-31', '2027-11-01']) {
    await assert.rejects(submitActing(session, 'one', undefined, date, { ...watch, watchedOn, workId: older.id }), { code: 'ACTING_WATCH_WINDOW' });
  }
  await assert.rejects(submitActing(session, 'one', undefined, date, { ...watch, mode: 'fresh', workId: older.id }), { code: 'ACTING_WATCH_WINDOW' });
  await submitActing(session, 'archive', undefined, date, { ...watch, workId: older.id, watchedOn: '2026-10-01' });
  await submitActing(session, 'archive', undefined, date, { ...watch, favoriteId: undefined, workId: 'hidden-love-s1' });
  const savedWatch = await submitActing(session, 'one', undefined, date, watch);
  assert(savedWatch.watched.includes(id));
  assert.deepEqual((await session.load()).entries.find(entry => entry.key === 'watch:' + id)?.awards,
    movie.cast.map(personId => ({ id: personId, points: personId === korea[1] ? 75 : 50 })));
  await submitActing(session, 'two', undefined, date, { ...watch, favoriteId: undefined });
  await assert.rejects(submitActing(session, 'one', undefined, date, watch), { code: 'ACTING_DUPLICATE' });
  assert((await actingOverview(session, date)).works.some(work => work.id === id && work.countedOn === movie.countedOn));

  const legacyWatch = createActingDemo(new Date('2026-12-01T05:00:00Z'));
  const legacyWork = await addActingWork(legacyWatch, movie);
  await legacyWatch.save({ participantId: 'one', key: 'watch:' + legacyWork.id, seasonId: 'demo',
    day: '2026-12-06', kind: 'watch', dice: null, awards: [
      { id: korea[0], points: 3 }, { id: korea[1], points: 7 },
    ] });
  await legacyWatch.save({ participantId: 'one', key: 'daily:legacy', seasonId: 'demo',
    day: '2026-12-06', kind: 'daily', dice: null, awards: [{ id: korea[0], points: 3 }] });
  const recalculated = await actingOverview(legacyWatch, date);
  assert.equal(recalculated.ranking.find(award => award.id === korea[0])?.points, 53);
  assert.equal(recalculated.ranking.find(award => award.id === korea[1])?.points, 75);
  const favoriteProfile = await actingProfileData(legacyWatch, korea[1], date);
  assert.equal(favoriteProfile.breakdownThrough('2026-12-06').get('watch'), 75);
  await assert.rejects(submitActing(legacyWatch, 'one', undefined, date, { ...watch, workId: legacyWork.id }),
    { code: 'ACTING_DUPLICATE' });
  const legacyClosure = await actingClosure(legacyWatch, date, 'demo');
  await legacyWatch.advance('Segunda temporada', date, legacyClosure);
  assert.equal((await actingOverview(legacyWatch, date, 'demo')).ranking.find(award => award.id === korea[1])?.points, 75);

  const views = createActingDemo(new Date('2026-12-01T05:00:00Z'));
  const weeklySeries = await addActingWork(views, { ...movie, season: 1, weeklyRelease: true, countedOn: '2026-11-01' });
  const batch = await addActingWork(views, { ...movie, season: 2, weeklyRelease: false, countedOn: '2026-11-01' });
  const air = { ...watch, workId: weeklySeries.id, mode: 'air', watchedOn: '2026-11-08', followedWeekly: true };
  for (const change of [{ watchedOn: '2026-11-09' }, { watchedOn: '2026-10-31' }, { mode: 'fake' },
    { followedWeekly: false }, { mode: 'fresh', watchedOn: '2026-12-02' }]) {
    await assert.rejects(submitActing(views, 'two', undefined, date, { ...air, ...change }));
  }
  await views.save({ participantId: 'one', key: 'watch:' + weeklySeries.id, seasonId: 'demo', day: '2026-12-06',
    kind: 'watch', dice: null, awards: [{ id: korea[0], points: 3 }, { id: korea[1], points: 7 }] });
  const upgrade = { ...air, kind: 'watch-update', favoriteId: undefined };
  await assert.rejects(submitActing(views, 'two', undefined, date, upgrade));
  await assert.rejects(submitActing(views, 'one', undefined, date, { ...upgrade, favoriteId: korea[0] }));
  const updated = await submitActing(views, 'one', undefined, date, upgrade);
  assert.equal(updated.views.length, 1);
  assert.equal(updated.views[0].editable, true);
  await submitActing(views, 'one', undefined, date, upgrade);
  await submitActing(views, 'two', undefined, date, { ...air, mode: 'fresh', watchedOn: '2026-12-01' });
  const stats = await actingProfileData(views, korea[1], date);
  assert.deepEqual(stats.watchStats, { works: 1, views: 2, favorites: 2, fresh: 1, air: 1, points: 225 });
  assert.equal(stats.breakdownThrough('2026-12-06').get('watch'), 75);
  assert.equal((await actingProfileData(views, korea[0], date)).watchStats.points, 150);
  assert.equal((await actingProfileData(views, korea[2], date)).watchStats.points, 70);
  await submitActing(views, 'one', undefined, date, { ...upgrade, mode: 'catalog' });
  assert.equal((await actingProfileData(views, korea[0], date)).watchStats.points, 120);
  await submitActing(views, 'one', undefined, date, upgrade);
  assert.equal((await actingProfileData(views, korea[0], date)).watchStats.points, 150);
  await submitActing(views, 'two', undefined, date, { ...air, workId: batch.id });
  assert.equal((await views.works()).find(work => work.id === batch.id)?.weeklyRelease, true);

  const gamesSession = createActingDemo(new Date('2026-12-01T05:00:00Z'));
  const gameDay = new Date('2026-12-14T12:00:00Z');
  const gameStatus = (await actingStatus(gamesSession, 'one', undefined, gameDay)).activities!;
  assert.equal(gameStatus.discovery.country, 'KR');
  const gameOverview = await actingOverview(gamesSession, gameDay);
  const koreanIds = new Set(gameOverview.people.filter(person => person.country === 'KR').map(person => person.id));
  const koreanRanking = gameOverview.ranking.filter(row => koreanIds.has(row.id));
  const discoveryGame = { kind: 'country-discovery', week: gameStatus.week, id: gameStatus.discovery.eligible[0] };
  await assert.rejects(submitActing(gamesSession, 'one', undefined, gameDay, { ...discoveryGame, id: koreanRanking[0].id }),
    { code: 'ACTING_SELECTION' });
  const discoverySaved = await submitActing(gamesSession, 'one', undefined, gameDay, discoveryGame);
  assert.equal(discoverySaved.activities?.discovery.selected, discoveryGame.id);
  await assert.rejects(submitActing(gamesSession, 'one', undefined, gameDay, discoveryGame), { code: 'ACTING_DUPLICATE' });

  const mover = koreanRanking.at(-1)!.id;
  const prediction = { kind: 'prediction', week: gameStatus.week, id: mover };
  await submitActing(gamesSession, 'one', undefined, gameDay, prediction);
  await submitActing(gamesSession, 'two', undefined, gameDay, { ...prediction, id: koreanRanking[0].id });
  await assert.rejects(submitActing(gamesSession, 'one', undefined, gameDay, prediction), { code: 'ACTING_DUPLICATE' });
  await gamesSession.save({ participantId: 'test-voter', seasonId: 'demo', day: '2026-12-20',
    key: 'test-vote', kind: 'weekly', dice: null, awards: [{ id: mover, points: 200 }] });
  const beforeSettling = new Date('2026-12-21T04:59:59Z');
  const nextWeek = new Date('2026-12-21T05:00:00Z');
  assert.equal((await actingOverview(gamesSession, beforeSettling)).ranking.find(row => row.id === mover)?.points, 200);
  const nextOverview = await actingOverview(gamesSession, nextWeek);
  assert.equal(nextOverview.ranking.find(row => row.id === mover)?.points, 220);
  const sunday = new Date(Date.parse(actingPeriods(nextWeek).week) - 86_400_000).toISOString().slice(0, 10);
  const snapshots = await actingProfilePeriods(gamesSession, nextWeek, sunday);
  assert.deepEqual(nextOverview.weekly?.highlights, selectWeeklyHighlights(snapshots.current, snapshots.baseline));
  assert.equal((await actingOverview(gamesSession, nextWeek)).ranking.find(row => row.id === discoveryGame.id)?.points, 25);
  const gameProfile = await actingProfileData(gamesSession, mover, nextWeek);
  assert.equal(gameProfile.breakdownThrough('2026-12-21').get('prediction'), 20);
  assert.equal(gameProfile.breakdownThrough('2026-12-20').get('prediction'), undefined);
  const afterGame = (await actingStatus(gamesSession, 'one', undefined, nextWeek)).activities!;
  assert.equal(afterGame.discovery.country, 'CN');
  assert.deepEqual(afterGame.prediction.previous, { id: mover, week: gameStatus.week, won: true });
  assert.equal((await actingStatus(gamesSession, 'two', undefined, nextWeek)).activities?.prediction.previous?.won, false);
  await assert.rejects(submitActing(gamesSession, 'one', undefined, nextWeek, prediction), { code: 'ACTING_PERIOD_CHANGED' });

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
