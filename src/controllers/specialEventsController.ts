import { randomInt } from 'node:crypto';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { leagueStore } from '../repositories/leagueStore';
import { hasLuckCandidates, randomLuckSelections, validLuckSelections } from '../services/dailyLuck';
import { eventDay, personalEvents, specialEventCatalog, validGiftSelections } from '../services/specialEvents';
import type { SpecialEventEntry, SpecialEventsStatus } from '../types/specialEvents';

function snapshot(participantId: string): SpecialEventsStatus {
  const now = new Date();
  const date = eventDay(now);
  const season = leagueStore.getActiveSeason();
  const startsAt = leagueStore.specialEventsStartsAt;
  const seasonId = season && season.startDate <= date && startsAt && Date.parse(startsAt) <= now.getTime() ? season.id : null;
  const events = seasonId ? personalEvents(date, leagueStore.specialEventBirthdays[participantId]).map(event => {
    const entry = leagueStore.specialEventEntries.find(row => row.eventId === event.id && row.participantId === participantId);
    return { ...event, entry: entry ? { face: entry.face, selections: entry.selections } : null };
  }) : [];
  return { date, seasonId, events,
    catalog: events.length ? specialEventCatalog(leagueStore.getAllArtists(), date) : null };
}

export function status(req: AuthenticatedRequest, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  return res.json(snapshot(req.user!.id));
}

export async function submit(req: AuthenticatedRequest, res: Response) {
  const participantId = req.user!.id;
  const state = snapshot(participantId);
  const { eventId, seasonId, action, selections } = req.body ?? {};
  const event = state.events.find(item => item.id === eventId);
  res.setHeader('Cache-Control', 'no-store');
  if (!event || !state.catalog || !state.seasonId || seasonId !== state.seasonId) {
    return res.status(409).json({ error: 'El evento terminó o cambió la temporada. Actualiza la página.' });
  }

  const entry: SpecialEventEntry = {
    participantId, eventId: event.id, seasonId: state.seasonId, date: state.date,
    points: event.points, face: event.entry?.face ?? null, selections: null,
  };
  if (action === 'roll' && event.kind === 'roll') {
    if (event.entry) return res.json(state);
    if (!hasLuckCandidates(state.catalog)) {
      return res.status(409).json({ error: 'Todavía no hay suficientes candidatos para la tirada.' });
    }
    entry.face = randomInt(1, 7);
    entry.selections = entry.face < 4 ? randomLuckSelections(state.catalog) : null;
  } else if (action === 'select') {
    if (event.entry?.selections) return res.json(state);
    if (event.kind === 'roll' && (entry.face === null || entry.face < 4)) {
      return res.status(409).json({ error: 'Completa una tirada ganadora antes de elegir.' });
    }
    const valid = event.kind === 'roll'
      ? validLuckSelections(selections, state.catalog)
      : validGiftSelections(selections, state.catalog, event.maxPerCategory);
    if (!valid) return res.status(400).json({ error: 'Revisa la cantidad, la categoría y los participantes repetidos.' });
    entry.selections = selections;
  } else {
    return res.status(400).json({ error: 'Acción de evento inválida.' });
  }

  if (!await leagueStore.saveSpecialEvent(entry)) {
    return res.status(409).json({ error: 'El evento ya se guardó. Actualiza el resultado.' });
  }
  return res.json(snapshot(participantId));
}
