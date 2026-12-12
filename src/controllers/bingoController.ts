import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { leagueStore } from '../repositories/leagueStore';
import { ActingError } from '../services/actingLeague';
import { wednesdayBingo } from '../services/bingo';

export async function playBingo(req: AuthenticatedRequest, res: Response) {
  const { league } = req.params;
  res.set('Cache-Control', 'no-store');
  if (league !== 'acting' && league !== 'idols') return res.status(404).json({ error: 'Liga no encontrada.' });
  try {
    const state = await leagueStore.withActing(true, session =>
      wednesdayBingo(session, league, req.user!.id, new Date(), req.body, day => {
        const active = leagueStore.getActiveSeason();
        return Boolean(active && leagueStore.idolBingoSeasonOn(day) === active.id);
      }));
    return res.json(state);
  } catch (error) {
    if (error instanceof ActingError) return res.status(error.status).json({ errorCode: error.code, error: error.message });
    if (['42P01', 'ACTING_PENDING'].includes((error as { code?: string })?.code ?? '')) {
      return res.status(503).json({ errorCode: 'BINGO_PENDING', error: 'El Bingo está pendiente de activación.' });
    }
    throw error;
  }
}
