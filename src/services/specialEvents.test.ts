import assert from 'node:assert/strict';
import { artistDebutDays, idolBirthdayDays } from '../data/eventAnniversaries';
import { IDOLS } from '../data/idols';
import { soloIntake } from '../data/musicSoloIntake';
import { LeagueStore } from '../repositories/leagueStore';
import type { LuckSelections } from '../types/dailyLuck';
import type { Season } from '../types';
import { catalogCelebrations, eventDay, personalEvents, specialEventCatalog, todayCelebrations, validGiftSelections } from './specialEvents';
import { rankIdols } from './idolService';

export async function runSpecialEventTests() {
  const season: Season = { id: 'event-test', name: 'Eventos', startDate: '2026-11-01', daysActive: 1, status: 'active' };
  const store = new LeagueStore();
  store.specialEventsStartsAt = '2026-11-01T05:00:00.000Z';
  store.activeSeasonId = season.id;
  store.seasons.set(season.id, season);
  const makeDate = (s: string) => new Date(s);
  const artists = store.getAllArtists().map(artist => ({
    ...artist,
    spotifyArtistId: artist.displayName === 'ENHYPEN' ? '5t5FqBwTcgKTaWmfEbwQY9' : artist.spotifyArtistId,
    eligibilityEffectiveDate: season.startDate,
  }));
  store.artists = new Map(artists.map(artist => [artist.id, artist]));

  assert.equal(artistDebutDays['1upcOMqQPeePrD1BmZV6vm'], '12-04');
  assert.equal(idolBirthdayDays['solista-daichi-yamamoto'], '03-14');
  assert.equal(idolBirthdayDays['solista-nene'], '06-21');
  assert.equal(IDOLS.length, 308 + soloIntake.filter(entry => entry.idolId.startsWith('solista-') || entry.idolId.startsWith('bts-')).length);
  assert.equal(new Set(IDOLS.map(idol => idol.id)).size, IDOLS.length);
  const undatedNewIds = new Set(soloIntake.filter(entry => !entry.birthday).map(entry => entry.idolId));
  assert(IDOLS.every(({ id }) => idolBirthdayDays[id] || undatedNewIds.has(id)));
  assert.equal(eventDay(makeDate('2026-12-25T04:59:59Z')), '2026-12-24');
  assert.equal(eventDay(makeDate('2026-12-25T05:00:00Z')), '2026-12-25');

  const winner = artists.find(artist => artist.displayName === 'ENHYPEN')!;
  const threshold = makeDate('2026-11-29T15:00:00Z');
  assert(winner);
  const before = catalogCelebrations(artists, season, store.specialEventsStartsAt, makeDate('2026-11-29T14:59:59Z'));
  assert(!before.some(event => event.targetId === winner.id));
  const at = catalogCelebrations(artists, season, store.specialEventsStartsAt, threshold);
  assert.equal(todayCelebrations(at, threshold).filter(event => event.targetId === winner.id).length, 1);
  assert.equal(store.getEventPoints(season, 'artist', threshold).get(winner.id), 150);
  assert.equal(store.computeCumulativeStandings(undefined, threshold).maleStats.find(row => row.artist.id === winner.id)?.eventPoints, 150);
  assert(!catalogCelebrations(artists, season, '2026-11-29T15:00:01Z', makeDate('2026-11-30T00:00:00Z'))
    .some(event => event.targetId === winner.id), 'Events before activation stay out of the totals');
  assert(!catalogCelebrations(artists, { ...season, status: 'archived', closedAt: '2026-11-29T14:59:59Z' },
    store.specialEventsStartsAt, threshold).some(event => event.targetId === winner.id));
  const idolEvent = at.find(event => event.kind === 'idol');
  assert(idolEvent, 'At least one idol birthday occurred in November');
  const idolRanks = rankIdols([], season.id, true, [], [], store.getEventPoints(season, 'idol', threshold));
  assert([...idolRanks.male, ...idolRanks.female].some(row => row.id === idolEvent.targetId && row.points === 150));

  assert.equal(personalEvents('2026-12-24', undefined)[0].points, 80);
  assert.equal(personalEvents('2026-12-25', undefined)[0].maxPerCategory, null);
  assert.equal(personalEvents('2026-12-31', undefined)[0].points, 80);
  assert.equal(personalEvents('2027-01-01', undefined)[0].maxPerCategory, 10);
  assert.equal(personalEvents('2027-02-20', '2000-02-20')[0].points, 50);
  assert.equal(personalEvents('2027-02-20', '2000-02-21').length, 0);

  const catalog = specialEventCatalog(artists, '2026-12-25');
  const picks: LuckSelections = { maleArtists: catalog.maleArtists.slice(0, 11).map(artist => artist.id),
    femaleArtists: [], maleIdols: [], femaleIdols: [] };
  assert(validGiftSelections(picks, catalog, null));
  assert.equal(validGiftSelections(picks, catalog, 10), false);
  assert(!validGiftSelections({ ...picks, maleIdols: picks.maleArtists }, catalog, null));
  const shared = catalog.maleArtists.find(artist => catalog.femaleArtists.some(female => female.id === artist.id));
  assert(shared && !validGiftSelections({ ...picks, maleArtists: [shared.id], femaleArtists: [shared.id] }, catalog, null));

  const entry = { eventId: 'holiday:2026-12-25', participantId: 'test-1', seasonId: season.id,
    date: '2026-12-25', points: 100, selections: picks, face: null };
  assert(await store.saveSpecialEvent(entry));
  assert(!await store.saveSpecialEvent(entry));
  assert.equal(store.getEventPoints(season, 'artist', makeDate('2026-12-25T12:00:00Z')).get(picks.maleArtists[0]),
    (store.getEventPoints(season, 'artist', makeDate('2026-12-24T12:00:00Z')).get(picks.maleArtists[0]) ?? 0) + 100);
  const roll = { ...entry, eventId: 'holiday:2026-12-31', date: '2026-12-31', points: 80, face: 6, selections: null };
  assert(await store.saveSpecialEvent(roll));
  assert(await store.saveSpecialEvent({ ...roll, selections: picks }));
  assert(!await store.saveSpecialEvent({ ...roll, selections: picks }));
  console.log('✅ Special event checks passed (time zones, season cutoffs, rankings, gift limits and duplicate protection).');
}
