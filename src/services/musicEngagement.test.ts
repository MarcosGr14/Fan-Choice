import assert from 'node:assert/strict';
import { LeagueStore } from '../repositories/leagueStore';
import { IDOLS } from '../data/idols';
import { engagementAwards, musicEngagement, musicWeek } from './musicEngagement';
import { rankIdols } from './idolService';
import { repriceDailyPresence, type MusicEngagement } from '../types/musicEngagement';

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
  assert.equal(presence.reduce((n,a) => n+a.points,0),200);
  const three = engagementAwards(store, {kind:'presence', artists:[], idols:IDOLS.slice(0,3).map(i=>i.id), idolOfDay:null});
  assert.deepEqual(three.map(a=>a.points),[50,50,50]);
  assert.equal(presence[1].points,150);
  const legacy: MusicEngagement = { seasonId:'season', participantId:'user', kind:'presence', period:'2026-12-28',
    day:'2026-12-28', artists:[], idols:['a','b','c'], idolOfDay:'a', awards:[
      {target:'idol',id:'a',points:30},{target:'idol',id:'b',points:20},{target:'idol',id:'c',points:15},
      {target:'idol',id:'a',points:40}] };
  const updated = repriceDailyPresence(legacy, legacy.day)!;
  assert.deepEqual(updated.awards.map(a=>a.points),[50,50,50,150]);
  assert.equal(repriceDailyPresence(updated, legacy.day),null);
  assert.equal(repriceDailyPresence(legacy,'2026-12-29'),null);
  assert.equal(repriceDailyPresence({...legacy,kind:'listening'},legacy.day),null);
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
