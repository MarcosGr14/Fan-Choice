import { IDOLS } from '../data/idols';
import { artistIdolLinks, misamoMembers } from '../data/profileLinks';
import type { LeagueStore } from '../repositories/leagueStore';
import { listeningPoints, presencePoints, idolOfDayPoints, type MusicEngagement, type EngagementAward } from '../types/musicEngagement';
import { today } from './dates';

const normalize = (s:string) => {
  const key=s.normalize('NFKD').toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu,'');
  return key==='gidle' ? 'idle' : key;
};
export function musicWeek(day:string) {
  const date=new Date(day+'T12:00:00Z');
  return new Date(date.getTime()-((date.getUTCDay()+6)%7)*86400000).toISOString().slice(0,10);
}
export function engagementAwards(store:LeagueStore, entry:Pick<MusicEngagement,'kind'|'artists'|'idols'|'idolOfDay'>): EngagementAward[] {
  if (entry.kind==='presence') {
    const awards:EngagementAward[]=entry.idols.map((id,i)=>({target:'idol',id,points:presencePoints[i]}));
    if (entry.idolOfDay) awards.push({target:'idol',id:entry.idolOfDay,points:idolOfDayPoints});
    return awards;
  }
  const artists=store.getAllArtists();
  const awards:EngagementAward[]=[];
  const bonuses=new Map<string,number>();
  entry.artists.forEach((id,i)=>{
    const artist=artists.find(a=>a.id===id)!;
    const points=listeningPoints[i];
    awards.push({target:'artist',id,points});
    const group=normalize(artist.displayName);
    const linked=artistIdolLinks[artist.spotifyArtistId];
    const members=artist.artistType==='soloist' ? IDOLS.filter(m=>m.id===linked)
      : IDOLS.filter(m=>group==='misamo' ? misamoMembers.includes(m.id) :
        normalize(m.group)===group || (group==='tomorrowxtogether' && normalize(m.group)==='txt'));
    for (const member of members) bonuses.set(member.id,Math.max(bonuses.get(member.id)??0,Math.round(points*.2)));
  });
  for (const [id,points] of bonuses) awards.push({target:'idol',id,points});
  return awards;
}
export async function musicEngagement(store:LeagueStore, participantId:string, body?:unknown, nowDay=today()) {
  const season=store.getActiveSeason();
  if (!season || season.startDate>nowDay) return {error:'No hay temporada activa.',status:409} as const;
  const rows=store.getMusicEngagement(season.id).filter(r=>r.participantId===participantId);
  const week=musicWeek(nowDay);
  if (body===undefined) return {data:{seasonId:season.id,day:nowDay,week,
    listening:rows.find(r=>r.kind==='listening'&&r.period===week)??null,
    presence:rows.find(r=>r.kind==='presence'&&r.period===nowDay)??null,
    artists:store.getAllArtists().filter(a=>a.isEligible && a.status==='approved').map(a=>({id:a.id,name:a.displayName,portrait:a.imageUrl})),
    idols:IDOLS.map(i=>({id:i.id,name:i.name,group:i.group}))}} as const;
  const {kind,artists=[],idols=[],idolOfDay=null,seasonId,period,preview}=body as Record<string,unknown>;
  if (seasonId!==season.id || (kind!=='listening'&&kind!=='presence') || period!==(kind==='listening'?week:nowDay))
    return {error:'Cambió la fecha o la temporada. Actualiza la pantalla.',status:409} as const;
  const valid=(ids:unknown,allowed:string[],max:number):ids is string[]=>Array.isArray(ids)&&ids.length<=max&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&allowed.includes(id));
  const artistIds=store.getAllArtists().filter(a=>a.isEligible&&a.status==='approved').map(a=>a.id);
  const idolIds=IDOLS.map(i=>i.id);
  if (!valid(artists,artistIds,10)||!valid(idols,idolIds,3)||
      (idolOfDay!==null && (typeof idolOfDay!=='string'||!idolIds.includes(idolOfDay))) ||
      (kind==='listening' && (artists.length!==10||idols.length||idolOfDay!==null)) ||
      (kind==='presence' && (artists.length || (!idols.length&&!idolOfDay))))
    return {error:'Revisa la cantidad y los participantes seleccionados.',status:400} as const;
  const entry:MusicEngagement={seasonId:season.id,participantId,kind,period:period as string,day:nowDay,
    artists,idols,idolOfDay: idolOfDay as string|null,awards:[]};
  entry.awards=engagementAwards(store,entry);
  if (!preview) await store.saveMusicEngagement(entry);
  return {data:{entry}} as const;
}
