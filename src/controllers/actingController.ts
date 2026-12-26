import type { Request, Response } from 'express';
import { leagueStore } from '../repositories/leagueStore';
import type { AuthenticatedRequest } from '../middleware/auth';
import { addActingParticipant, addActingWork, actingClosure, actingPeriods, overviewFromSnapshot, statusFromSnapshot, ActingError, submitActing } from '../services/actingLeague';

function respondError(res: Response, error: unknown, overview = false) {
  if (error instanceof ActingError) return res.status(error.status).json({ errorCode: error.code, error: error.message });
  const code = (error as { code?: string } | null)?.code;
  if (code === '42P01' || code === 'ACTING_PENDING') {
    if (overview) return res.json({ available: false, season: null, seasons: [], people: [], ranking: [], celebrations: [], works: [] });
    return res.status(503).json({ errorCode: 'ACTING_PENDING', error: 'La liga de Actuación está pendiente de activación.' });
  }
  throw error;
}

export async function overview(req: Request, res: Response) {
  const season = req.query.season;
  if (season !== undefined && (typeof season !== 'string' || !/^(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|demo(?:-\d+)?)$/i.test(season))) {
    return res.status(400).json({ errorCode: 'ACTING_SEASON', error: 'Temporada inválida.' });
  }
  try {
    res.set('Cache-Control', 'no-store');
    const data = overviewFromSnapshot(await leagueStore.readActing({}, season), new Date(), season);
    if (season && !data.season) return res.status(404).json({ errorCode: 'ACTING_SEASON', error: 'Temporada desconocida.' });
    res.json(data);
  } catch (error) { return respondError(res, error, true); }
}

// Reuse one consistent snapshot for the signed-in UI. Never send raw entries to the client.
export async function dashboard(req: AuthenticatedRequest, res: Response) {
  const participant = req.user!.id;
  const now = new Date();
  res.set('Cache-Control', 'private, no-store');
  try {
    const snapshot = await leagueStore.readActing({ participantId: participant, since: actingPeriods(now).cutoff, includeWorks: true });
    res.json({ overview: overviewFromSnapshot(snapshot, now),
      mine: statusFromSnapshot(snapshot, participant, leagueStore.specialEventBirthdays[participant], now) });
  } catch (error) { return respondError(res, error); }
}

export async function status(req: AuthenticatedRequest, res: Response) {
  const participant = req.user!.id;
  try {
    const now = new Date();
    const snapshot = await leagueStore.readActing({ participantId: participant, since: actingPeriods(now).cutoff });
    res.json(statusFromSnapshot(snapshot, participant, leagueStore.specialEventBirthdays[participant], now));
  } catch (error) { return respondError(res, error); }
}

export async function submit(req: AuthenticatedRequest, res: Response) {
  const participant = req.user!.id;
  try {
    res.json(await leagueStore.withActing(true, session =>
      submitActing(session, participant, leagueStore.specialEventBirthdays[participant], new Date(), req.body)));
  } catch (error) { return respondError(res, error); }
}

export async function advance(req: Request, res: Response) {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 80 || typeof req.body?.expected !== 'string') {
    return res.status(400).json({ errorCode: 'ACTING_SEASON_NAME', error: 'Escribe un nombre de hasta 80 caracteres.' });
  }
  try {
    await leagueStore.withActing(true, async session => {
      const now = new Date();
      const ranking = await actingClosure(session, now, req.body.expected);
      await session.advance(name, now, ranking);
    });
    res.json({ success: true });
  } catch (error) { return respondError(res, error); }
}


export async function addWork(req: Request, res: Response) {
  try {
    res.status(201).json(await leagueStore.withActing(true, session => addActingWork(session, req.body)));
  } catch (error) {
    if ((error as { code?: string } | null)?.code === '42703') {
      return res.status(503).json({ errorCode: 'ACTING_PENDING', error: 'El registro de obras está pendiente de activación.' });
    }
    return respondError(res, error);
  }
}

export async function addParticipant(req: Request, res: Response) {
  try {
    res.status(201).json(await leagueStore.withActing(true, session => addActingParticipant(session, req.body, new Date())));
  } catch (error) {
    if ((error as { code?: string } | null)?.code === '42P01') {
      return res.status(503).json({ errorCode: 'ACTING_CATALOG_PENDING', error: 'El alta de participantes está pendiente de activación.' });
    }
    return respondError(res, error);
  }
}
