import {currentPeriod,periodicPoints,scoringVersionForPeriod,validSelections} from './periodicVoting';
import type {PeriodicSubmission} from '../types/idols';
import {rankIdols} from './idolService';
import {IDOLS} from '../data/idols';
import { dailyArtistPoints, dailyIdolPoints, pointsForPeriodicPosition } from '../data/voteRules';

export function runPeriodicVotingTests(){
 let passed=0;const assert=(ok:boolean,msg:string)=>{if(!ok)throw new Error(`Periodic voting: ${msg}`);passed++;};
 assert(currentPeriod('weekly_artists','2026-11-23')==='2026-11-23','weekly period starts Monday');
 assert(currentPeriod('weekly_idols','2026-11-29')==='2026-11-23','Sunday belongs to Monday period');
 assert(currentPeriod('monthly_artists','2026-11-30')==='2026-11','monthly key is stable');
 const votes:PeriodicSubmission[]=[{seasonId:'s',participantId:'p',kind:'weekly_artists',periodKey:'2026-11-23',submittedDate:'2026-11-24',selections:{male:['a','b'],female:['c']}}];
 const points=periodicPoints(votes,'s','weekly_artists',['a','b','z'],'male');
 assert(points.find(x=>x.id==='a')?.points===25,'weekly artist first place gets 25');
 assert(points.find(x=>x.id==='b')?.points===15,'weekly artist second gets 15');
 assert(points.find(x=>x.id==='z')?.points===0,'unselected artist gets zero');
 assert(periodicPoints(votes,'s','weekly_artists',['a'],'male',undefined,'2026-11-23')[0].points===0,'future submissions stay out of historical standings');
 const artists=Array.from({length:20},(_,i)=>({id:`m${i}`,category:'male',artistType:'group',status:'approved',isEligible:true}));
 const idols=Array.from({length:10},(_,i)=>({id:`i${i}`,category:'female'}));
 const artistSelections = {male:artists.slice(0,15).map(x=>x.id),female:artists.slice(0,15).map((_,i)=>`f${i}`)};
 assert(!validSelections('monthly_idols',{male:['i0','i1'],female:['i0','i1']},{artists,idols}),'monthly idol ballot rejects cross-category selection');
 assert(!validSelections('weekly_artists',{male:['m0'],female:[]},{artists,idols}),'incomplete ballot is rejected');
 const soloCatalog=[...artists,...artists.map((x,i)=>({...x,id:`f${i}`,category:'female'}))].map((x,i)=>i===0?{...x,artistType:'soloist'}:x);
 assert(validSelections('weekly_artists',artistSelections,{artists:soloCatalog,idols}),'weekly artist ballots accept 15 selections including approved eligible soloists');
 for (const category of ['male','female'] as const) {
   const oversized = {...artistSelections,[category]:[...artistSelections[category],category==='male'?'m15':'f15']};
   assert(!validSelections('weekly_artists',oversized,{artists:soloCatalog,idols}),'weekly artist ballots reject 16 selections in either category');
 }
 const expanded = {...votes[0], selections:{male:artists.map(x=>x.id),female:[]}};
 assert(periodicPoints([expanded],'s','weekly_artists',['m9','m10','m14'],'male').map(x=>x.points).join(',')==='15,10,10','weekly artist positions 11–15 award 10 points');
 assert(scoringVersionForPeriod(votes,'s','weekly_artists','2026-11-23')===4 &&
   scoringVersionForPeriod(votes,'s','weekly_artists','2026-11-30')===4,'New ballots use the current scale');
 assert(dailyArtistPoints(1)===100 && dailyArtistPoints(10)===55 &&
   dailyIdolPoints(1)===150 && dailyIdolPoints(35)===25 && dailyIdolPoints(26,2)===0,
   'Daily scales have the expected endpoints and preserve older limits');
 assert(Array.from({length:10},(_,i)=>i+1).every(rank=>pointsForPeriodicPosition('weekly_artists',rank)>dailyArtistPoints(rank)),
   'Weekly artist awards exceed daily awards');
 assert(Array.from({length:35},(_,i)=>i+1).every(rank=>pointsForPeriodicPosition('weekly_idols',rank)>dailyIdolPoints(rank)),
   'Weekly idol awards exceed daily awards');
 const previouslySubmitted = {...expanded, scoringVersion: 2 as const};
 assert(periodicPoints([previouslySubmitted],'s','weekly_artists',['m14','m15','m19'],'male').map(x=>x.points).join(',')==='25,15,15',
   'Previously submitted weekly artist ballots retain points through position 20');
 assert(pointsForPeriodicPosition('weekly_idols',35)===65 && pointsForPeriodicPosition('weekly_idols',36)===0,'Weekly idol awards remain unchanged');
 assert(pointsForPeriodicPosition('monthly_artists',1)>pointsForPeriodicPosition('weekly_artists',1) && pointsForPeriodicPosition('monthly_idols',2)>pointsForPeriodicPosition('weekly_idols',1),'Monthly awards exceed weekly awards');
 const female=IDOLS.filter(i=>i.category==='female').slice(0,2);
 const monthlyIdol:PeriodicSubmission={seasonId:'s',participantId:'p',kind:'monthly_idols',periodKey:'2026-11',submittedDate:'2026-11-24',selections:{male:[],female:female.map(i=>i.id)}};
 const historicRanking=rankIdols([{
   seasonId:'s',participantId:'p',kind:'daily',category:'female',competitionDate:'2026-11-24',idolIds:female.map(i=>i.id),
 }],'s');
 assert(historicRanking.female.find(i=>i.id===female[0].id)?.votePoints===10,'Older daily idol votes keep their original points');
 const ranked=rankIdols([],'s',false,[monthlyIdol]);
 assert(ranked.female.find(i=>i.id===female[0].id)?.periodicPoints===75,'monthly bias receives 75 idol points');
 assert(ranked.female.find(i=>i.id===female[1].id)?.periodicPoints===50,'monthly wrecker receives 50 idol points');
 return passed;
}
