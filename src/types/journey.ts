import type { ActingStatus } from './acting';
import { actingCountries } from './acting';

export type Task = { label: string; path: string; done: number; total: number; until?: string };
export type Journey = { date: string; tasks: Task[] };
export function plusDays(day: string, days: number) {
  return new Date(Date.parse(day) + days * 86400000).toISOString().slice(0, 10);
}
export function nextMonth(month: string) {
  const date = new Date(month + '-01');
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

// Deadlines are exclusive Panama dates. Open the first unfinished scope on each visit.
export function actingTasks(mine: ActingStatus, start: string): Task[] {
  if (!mine.seasonId) return [];
  const tasks: Task[] = [];
  const next = plusDays(mine.date, 1), monday = plusDays(mine.week, 7);
  function vote(label: string, path: string, kind: string, period: string, until: string, global = false) {
    const scopes = (global ? ['global'] : Object.keys(actingCountries)).flatMap(country =>
      ['male', 'female'].map(category => ({country, category})));
    const left = scopes.filter(({country, category}) =>
      !mine.submitted.includes(`${mine.seasonId}:${kind}:${period}:${country}:${category}`));
    const { country, category } = left[0] ?? scopes[0];
    tasks.push({label, path: `/actuacion/${path}?pais=${country}&categoria=${category}`, until,
      done: scopes.length - left.length, total: scopes.length});
  }
  if (mine.holiday?.kind === 'gift') vote(mine.holiday.title, 'votar/holiday', 'holiday', mine.date, next, true);
  if (mine.holiday?.kind === 'roll') tasks.push({label: mine.holiday.title, path: '/actuacion/suerte/extra',
    done: Number(mine.holidayDice?.pending === false), total: 1, until: next});
  if (mine.birthday) vote('Tu cumpleaños', 'votar/birthday', 'birthday', mine.date, next);
  if (mine.openingRounds.length) tasks.push({label:'Nuevas incorporaciones', path:'/actuacion/incorporaciones', done:0, total:mine.openingRounds.length});
  if (mine.opening) vote('Favoritos de apertura', 'votar/opening', 'opening', 'season', plusDays(start, 7));
  vote('Voto diario', 'votar', 'daily', mine.date, next);
  tasks.push({label: mine.dice?.pending ? 'Repartir puntos del dado' : 'Suerte diaria', path:'/actuacion/suerte',
    done:Number(mine.dice?.pending === false), total:1, until:next});
  vote('Mega Voto', 'mega-voto', 'weekly', mine.week, monday);
  vote('Ultimate Voto', 'mega-voto/ultimate', 'ultimate', mine.week, monday, true);
  vote('Favorito mensual', 'mega-voto/monthly', 'monthly', mine.month, nextMonth(mine.month));
  if (mine.activities) {
    for (const id of ['discovery','prediction'] as const) {
      const activity = mine.activities[id];
      if (activity.eligible.length || activity.selected) tasks.push({label:id === 'prediction' ? 'Predicción' : 'Descubrimiento',
        path:'/actuacion/juegos/actividades' + (id === 'prediction' ? '?prediccion=1' : ''),
        done:Number(!!activity.selected), total:1, until:monday});
    }
  }
  return tasks;
}
