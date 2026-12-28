import { engagement } from '../controllers/musicEngagementController';
import { version } from '../../package.json' with { type: 'json' };
import { getWeeklyHighlights } from '../services/weeklyHighlights';
import { getCompetitorProfile } from '../services/competitorProfiles';
import { playWeeklyGame } from '../controllers/weeklyGamesController';
import { journey } from '../controllers/journeyController';
import { playBingo } from '../controllers/bingoController';
import * as actingController from '../controllers/actingController';
import * as specialEventsController from '../controllers/specialEventsController';
import * as dailyLuckController from '../controllers/dailyLuckController';
import * as idolController from '../controllers/idolController';
import * as periodicController from '../controllers/periodicController';
// ==============================================================================
// K-POP / J-POP RANKINGS LEAGUE: REST API V1 ROUTES ROUTER
// ==============================================================================

import { Router } from 'express';
import { authenticate, requireAdmin } from '../middleware/auth';

// Controllers
import * as authController from '../controllers/authController';
import * as leagueController from '../controllers/leagueController';
import * as voteController from '../controllers/voteController';
import * as archiveController from '../controllers/archiveController';
import * as adminController from '../controllers/adminController';
import { leagueStore } from '../repositories/leagueStore';
import { syncLifetime, type LifetimeSnapshot } from '../services/lifetimeService';
import { CONFIG } from '../config';

const router = Router();

// --- 1. HEALTH CHECK ---
router.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    version,
    service: CONFIG.APP_DISPLAY_NAME,
    timezone: CONFIG.LEAGUE_TIMEZONE,
    timestamp: new Date().toISOString(),
  });
});

// --- 2. AUTHENTICATION ---
router.post('/auth/login', authController.login);
router.get('/auth/me', authenticate, authController.getMe);

// --- 3. LEAGUE PUBLIC DATA ---
router.get('/league/overview', leagueController.getLeagueOverview);
router.get('/league/artists', leagueController.getArtistsCatalog);

router.get('/weekly-highlights/:league', async (req, res) => {
  const { league } = req.params;
  if (league !== 'artist' && league !== 'idol' && league !== 'acting') {
    return res.status(404).json({ error: 'Liga no encontrada.' });
  }
  res.set('Cache-Control', 'no-store');
  return res.json(await getWeeklyHighlights(leagueStore, league, new Date()));
});

router.get('/profiles/:league/:id', async (req, res) => {
  const { league, id } = req.params;
  if ((league !== 'artist' && league !== 'idol' && league !== 'acting') || !/^[a-z0-9._-]{1,100}$/i.test(id)) {
    return res.status(404).json({ error: 'Perfil no encontrado.' });
  }
  const profile = await getCompetitorProfile(leagueStore, { league, id }, new Date());
  res.set('Cache-Control', 'no-store');
  return profile ? res.json(profile) : res.status(404).json({ error: 'Perfil no encontrado.' });
});

// --- 4. VOTING (AUTHENTICATED) ---
router.get('/votes/today', authenticate, voteController.getTodayVotes);
router.put('/votes/ballot', authenticate, voteController.submitBallot);

router.get('/idols', idolController.overview);
router.get('/idols/me', authenticate, idolController.status);
router.post('/idols/votes', authenticate, idolController.submit);
router.get('/periodic', periodicController.catalog);
router.get('/periodic/me', authenticate, periodicController.mine);
router.post('/periodic/votes', authenticate, periodicController.submit);
router.get('/special-events', authenticate, specialEventsController.status);
router.post('/special-events', authenticate, specialEventsController.submit);
router.get('/daily-luck', authenticate, dailyLuckController.status);
router.post('/daily-luck/:action(roll|choose)', authenticate, (req, res) =>
  dailyLuckController.mutate(req, res, req.params.action === 'roll' ? 'roll' : 'choose'));

router.post('/weekly-games/:league', authenticate, playWeeklyGame);
router.post('/bingo/:league', authenticate, playBingo);

router.get('/music-engagement', authenticate, engagement);
router.post('/music-engagement', authenticate, engagement);
router.get('/acting', actingController.overview);
router.get('/journey/:area', authenticate, journey);
router.get('/acting/dashboard', authenticate, actingController.dashboard);
router.get('/acting/me', authenticate, actingController.status);
router.post('/acting', authenticate, actingController.submit);
router.post('/acting/works', authenticate, actingController.addWork);
router.post('/admin/acting/participants', authenticate, requireAdmin, actingController.addParticipant);
router.post('/acting/season', authenticate, requireAdmin, actingController.advance);

// --- 5. HISTORICAL ARCHIVE ---
router.get('/archive/seasons', archiveController.listArchivedSeasons);
router.get('/archive/seasons/:seasonId', archiveController.getArchivedSeasonDetails);

// --- 6. ADMIN GOVERNANCE (ROLE = 'admin') ---
router.post('/admin/seasons', authenticate, requireAdmin, adminController.createSeason);
router.post('/admin/seasons/:seasonId/close', authenticate, requireAdmin, adminController.closeSeason);
router.post('/admin/artists', authenticate, requireAdmin, adminController.addCuratedArtist);
router.post('/admin/sync/trigger', authenticate, requireAdmin, adminController.triggerSync);

router.get('/league/listening-history', async (_req, res) => {
  const cached = await leagueStore.loadLifetime();
  res.setHeader('Cache-Control', 'no-store');
  if (!cached) return res.json({ success: true, available: false });
  const snapshot = cached.snapshot as Partial<LifetimeSnapshot>;
  const { success, scope, synced_at, timezone, total_records, summary, records } = snapshot;
  const accounts = snapshot.accounts?.map(({ nombre_display, necesita_reconexion, position }) =>
    ({ nombre_display, necesita_reconexion, position })) ?? [];
  return res.json({ success: true, available: true, fetchedAt: cached.fetchedAt,
    snapshot: { success, scope, synced_at, timezone, total_records, summary, records, accounts } });
});
router.post('/admin/sync/history', authenticate, requireAdmin, async (_req, res) => {
  try {
    const snapshot = await syncLifetime();
    res.json({success:true,totalStreams:snapshot.summary.combined_streams,totalArtists:snapshot.total_records});
  } catch (error: any) { res.status(502).json({success:false,error:error.message}); }
});

// Express 4 does not forward rejected async handlers automatically.
for (const layer of (router as any).stack) {
  if (!layer.route) continue;
  for (const handler of layer.route.stack) {
    const original = handler.handle;
    handler.handle = (req: any, res: any, next: any) => {
      try {
        const completion = Promise.resolve(original(req, res, next));
        if (handler === layer.route.stack.at(-1)) res.locals.apiCompletion = completion;
        void completion.catch(next);
      }
      catch (error) { next(error); }
    };
  }
}
export default router;
