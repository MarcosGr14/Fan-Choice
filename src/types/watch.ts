import { actingWatchInWindow, type ActingWork } from './acting';

export const modes = {
  catalog: { label: 'Normal', badge: 'CATALOG', percent: 0 },
  fresh: { label: 'Estreno reciente', badge: 'FRESH', percent: 40 },
  air: { label: 'En emisión', badge: 'ON AIR', percent: 60 },
} as const;
export type WatchMode = keyof typeof modes;
export type WatchRecord = {
  workId: string; mode: WatchMode | null; watchedOn: string | null;
  favoriteId?: string; registered: string; editable: boolean; cast: string[];
};

export function validDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

export function releaseDay(value: string) {
  const iso = value.replace(/^(\d{2})\/?(\d{2})\/?(\d{4})$/, '$3-$2-$1');
  return validDay(iso) && iso >= '1888-01-01' && iso <= '2200-12-31' ? iso : '';
}

export function watchBlock(work: ActingWork, day: string, latest: string, mode: WatchMode) {
  if (!validDay(day) || !actingWatchInWindow(day)) return 'Elige una fecha de finalización dentro de la temporada.';
  if (day > latest) return 'La fecha no puede superar el día de registro.';
  const release = work.countedOn;
  if (release && day < release) return 'La fecha es anterior al estreno o al último episodio.';
  if (mode === 'catalog') return '';
  if (!actingWatchInWindow(release)) return 'El estreno o final queda fuera de la temporada.';
  const days = (Date.parse(day) - Date.parse(release)) / 86400000;
  if (mode === 'fresh') return days <= 30 ? '' : 'Pasaron más de 30 días desde el estreno o final.';
  if (!work.season || work.weeklyRelease === false) return 'Solo para series de emisión semanal.';
  return days <= 7 ? '' : 'Pasaron más de 7 días desde el final.';
}

export function watchPoints(base: number, mode: WatchMode) {
  return Math.round(base * (100 + modes[mode].percent) / 100);
}
