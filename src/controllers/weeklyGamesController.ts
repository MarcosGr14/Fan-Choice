import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { leagueStore } from '../repositories/leagueStore';
import { ActingError } from '../services/actingLeague';
import { isGameLeague } from '../types/weeklyGames';
import { weeklyGame } from '../services/weeklyGames';

export async function playWeeklyGame(req: AuthenticatedRequest, res: Response) {
  const { league } = req.params;
  res.set('Cache-Control', 'no-store');
  if (!isGameLeague(league)) {
    return res.status(404).json({ error: 'Liga no encontrada.' });
  }
  try {
    const { state, vote } = await leagueStore.withActing(true, session =>
      weeklyGame(session, leagueStore, league, req.user!.id, new Date(), req.body));
    if (vote) leagueStore.addWeeklyGameAward(vote);
    return res.json(state);
  } catch (error) {
    if (error instanceof ActingError) return res.status(error.status).json({ errorCode: error.code, error: error.message });
    if (['42P01', 'ACTING_PENDING'].includes((error as { code?: string })?.code ?? '')) {
      return res.status(503).json({ errorCode: 'GAME_PENDING', error: 'El juego semanal está pendiente de activación.' });
    }
    throw error;
  }
}
