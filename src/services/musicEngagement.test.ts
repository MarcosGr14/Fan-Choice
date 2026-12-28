import assert from 'node:assert/strict';
import { LeagueStore } from '../repositories/leagueStore';
import { IDOLS } from '../data/idols';
import { engagementAwards, musicEngagement, musicWeek } from './musicEngagement';
import { rankIdols } from './idolService';

export async function runMusicEngagementTests() {
  const store = new LeagueStore();
  assert.equal(musicWeek('2026-12-13'), '2026-12-07');
  assert.equal(musicWeek('2026-12-14'), '2026-12-14');
  const artists = store.getAllArtists().filter(a => a.isEligible && a.status === 'approved');
  const twice = artists.find(a => a.displayName === 'TWICE')!;
  assert.ok(twice);
  const awards = engagementAwards(store, {kind:'listening', artists:[twice.id], idols:[], idolOfDay:null});
  assert.equal(awards.find(a => a.target === 'artist')?.points, 150);
  assert.equal(awards.find(a => a.id === 'twice-nayeon')?.points, 30);
  const presence = engagementAwards(store, {kind:'presence', artists:[], idols:['twice-nayeon'], idolOfDay:'twice-nayeon'});
  assert.equal(presence.reduce((n,a) => n+a.points,0),70);
  const season = store.getActiveSeason()!;
  const day = season.startDate > '2026-12-09' ? season.startDate : '2026-12-09';
  const input = {seasonId:season.id, period:musicWeek(day), kind:'listening',
    artists:[twice.id,...artists.filter(a=>a.id!==twice.id).slice(0,9).map(a=>a.id)], idols:[], idolOfDay:null};
  const invalid = await musicEngagement(store,'test-a',{...input,artists:[twice.id,twice.id]},day);
  assert.ok('error' in invalid);
  const preview = await musicEngagement(store,'test-a',{...input,preview:true},day);
  assert.ok('data' in preview);
  assert.equal(store.getMusicEngagement(season.id).length,0);
  const saved = await musicEngagement(store,'test-a',input,day);
  assert.ok('data' in saved);
  await musicEngagement(store,'test-a',input,day);
  assert.equal(store.getMusicEngagement(season.id).length,1);
  await musicEngagement(store,'test-b',input,day);
  assert.equal(store.musicEngagementPoints(season.id,'idol').get('twice-nayeon'),60);
  const ranking = rankIdols([],season.id,false,[],[],new Map(),new Map(),store.musicEngagementPoints(season.id,'idol'));
  assert.equal([...ranking.male,...ranking.female].find(r=>r.id==='twice-nayeon')?.points,60);
  const daily = {seasonId:season.id,period:day,kind:'presence',artists:[],idols:[IDOLS[0].id],idolOfDay:null};
  assert.ok('data' in await musicEngagement(store,'test-a',daily,day));
  assert.ok('data' in await musicEngagement(store,'test-a',daily,day));
  assert.equal(store.getMusicEngagement(season.id).length,3);
}
