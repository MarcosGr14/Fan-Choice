import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { leagueStore as store } from '../repositories/leagueStore';
import { actingPeriods } from '../services/actingLeague';
import { bingoPeriod, bingoRequired } from '../services/bingo';
import { gamePeriod, matchSize, duelSize } from '../services/weeklyGames';
import { bingoIds, bingoSize } from '../types/bingo';
import { nextMonth, plusDays, type Task } from '../types/journey';
import { pendingMusicOpenings } from '../services/musicOpening';
import { currentPeriod } from '../services/periodicVoting';
import { personalEvents } from '../services/specialEvents';

function musicTasks(user: string, now: Date) {
  const tasks: Task[] = [];
  const { date, week, month } = actingPeriods(now);
  const season = store.getActiveSeason();
  if (!season || season.startDate > date) return tasks;
  const until = plusDays(date, 1);
  if (store.specialEventsStartsAt && Date.parse(store.specialEventsStartsAt) <= +now) {
    for (const event of personalEvents(date, store.specialEventBirthdays[user])) {
      const saved = store.specialEventEntries.find(row => row.participantId === user && row.eventId === event.id);
      tasks.push({label:event.title, path:'/musica/suerte/evento', done:Number(!!saved?.selections), total:1, until});
    }
  }
  const idols = store.idolSubmissions.filter(row => row.seasonId === season.id && row.participantId === user);
  const openings = pendingMusicOpenings(store.getAllArtists(), season, date, idols);
  if (!idols.some(row => row.kind === 'favorites' && !row.openingBatch) || openings.length) {
    tasks.push({label:openings.length ? 'Nuevas incorporaciones' : 'Favoritos de apertura', path:'/musica/idols/votar', done:0, total:openings.length || 1});
  }
  for (const [scope,label] of [['all','Voto de artistas'],['group','Voto de grupos'],['soloist','Voto de solistas']] as const) {
    const left = (['male','female'] as const).filter(category => !store.getBallot(user, category, date, scope));
    tasks.push({label, done:2-left.length, total:2, until,
      path:`/musica/votar?scope=${scope}&categoria=${left[0] ?? 'male'}`});
  }
  const leftIdols = (['male','female'] as const).filter(category =>
    !idols.some(row => row.kind === 'daily' && row.category === category && row.competitionDate === date));
  tasks.push({label:'Voto de idols', done:2-leftIdols.length, total:2, until,
    path:`/musica/idols/votar?categoria=${leftIdols[0] ?? 'male'}`});
  if (store.dailyLuckAvailable) {
    const roll = store.dailyLuckRolls.find(row => row.participantId === user && row.date === date);
    tasks.push({label:roll && !roll.selections ? 'Repartir puntos del dado' : 'Suerte diaria',
      path:'/musica/suerte', done:Number(!!roll?.selections), total:1, until});
  }
  const names = {weekly_artists:'Mega Voto de artistas', weekly_idols:'Mega Voto de idols',
    monthly_artists:'Favorito mensual', monthly_idols:'Bias del mes'};
  for (const kind of Object.keys(names) as (keyof typeof names)[]) {
    const done = store.periodicSubmissions.some(row => row.participantId === user && row.seasonId === season.id &&
      row.kind === kind && row.periodKey === currentPeriod(kind,date));
    tasks.push({label:names[kind], path:'/musica/mega-voto/'+kind, done:Number(done), total:1,
      until:kind.startsWith('weekly') ? plusDays(week,7) : nextMonth(month)});
  }
  return tasks;
}

export async function journey(req: AuthenticatedRequest, res: Response) {
  res.set('Cache-Control','private, no-store');
  const area = req.params.area;
  if (area !== 'music' && area !== 'acting') return res.sendStatus(404);
  const acting = area === 'acting';
  const user = req.user!.id, now = new Date();
  const { date, start, end } = gamePeriod(now);
  const bingo = bingoPeriod(now);
  const tasks = acting ? [] : musicTasks(user, now);
  if (!acting && !tasks.length) return res.json({date,tasks});
  const league = acting ? 'acting' : 'idols';
  const path = acting ? '/actuacion/juegos/' : '/musica/juegos/';
  const {votes, board} = await store.journeyGames(user, league, start, bingo.day, now);
  const matches = votes.filter(v => v.league === league);
  const female = matches.filter(v => v.category === 'male').length >= matchSize;
  tasks.push({label:'Match o Pass', path:path+'match'+(female ? '?categoria=female' : ''),
    done:matches.length, total:matchSize*2, until:end});
  for (const id of acting ? ['acting-duels'] : ['idol-duels','groups']) {
    tasks.push({label:acting ? 'Duelos' : id === 'groups' ? 'Duelos de grupos' : 'Duelos de idols',
      path:path+(id === 'groups' ? 'grupos' : 'duelos'), done:votes.filter(v=>v.league===id).length, total:duelSize, until:end});
  }
  if (acting || store.idolBingoSeasonOn(bingo.day) === store.getActiveSeason()?.id) {
    const done = board?.questions.filter((q,i)=>bingoIds(board.answers[i]).length===bingoRequired(league,q)).length ?? 0;
    tasks.push({label:'Bingo', path:path+'bingo', done, total:bingoSize, until:bingo.end});
  }
  return res.json({date,tasks});
}
