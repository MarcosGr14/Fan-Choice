import { currentDailyScoringVersion, dailyIdolLimits, validVoteCount } from '../data/voteRules';
import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { leagueStore } from '../repositories/leagueStore';
import { IDOLS } from '../data/idols';
import { today } from '../services/dates';
import { pendingMusicOpenings } from '../services/musicOpening';
import { rankIdols } from '../services/idolService';

export async function overview(req: Request, res: Response) {
  const season = req.query.seasonId ? leagueStore.seasons.get(String(req.query.seasonId)) : leagueStore.getActiveSeason();
  if (req.query.seasonId && (!season || season.status === 'draft')) return res.status(404).json({error:'Temporada no encontrada.'});
  const frozen = season ? leagueStore.archivedSeasons.get(season.id)?.idolRankings : undefined;
  res.setHeader('Cache-Control','no-store');
  const rankings = frozen || rankIdols(leagueStore.idolSubmissions, season?.id || '',
    season?.status === 'archived', leagueStore.periodicSubmissions, leagueStore.dailyLuckRolls,
    leagueStore.getEventPoints(season, 'idol'), leagueStore.getIdolGamePoints(season?.id ?? '',
      season ? await leagueStore.getIdolBingoAwards(season) : []), leagueStore.musicEngagementPoints(season?.id ?? '', 'idol'));
  if (req.query.view === 'leaders') {
    return res.json({ rankings: { male: rankings.male.slice(0, 1), female: rankings.female.slice(0, 1) } });
  }
  return res.json({ season: season || null, catalog: IDOLS, competitionDate: today(),
    seasons: leagueStore.getAllSeasons().filter(s => s.status !== 'draft'), rankings });
}
export function status(req: AuthenticatedRequest, res: Response) {
  const season = leagueStore.getActiveSeason();
  const date = today();
  const submissions = leagueStore.idolSubmissions.filter(s=>s.seasonId===season?.id && s.participantId===req.user!.id);
  const daily = submissions.filter(s => s.kind === 'daily' && s.competitionDate === date);
  const male = daily.find(s => s.category === 'male');
  const female = daily.find(s => s.category === 'female');
  res.setHeader('Cache-Control','no-store');
  return res.json({
    seasonId: season?.id ?? null, competitionDate: date,
    favorites: submissions.find(s => s.kind === 'favorites' && !s.openingBatch)?.idolIds ?? null,
    openingRounds: pendingMusicOpenings(leagueStore.getAllArtists(), season, date, submissions),
    male: male?.idolIds ?? null,
    female: female?.idolIds ?? null,
    dailyScoringVersions: { male: male?.scoringVersion ?? 1, female: female?.scoringVersion ?? 1 },
  });
}
export async function submit(req: AuthenticatedRequest, res: Response) {
  const {kind,category,idolIds,seasonId,competitionDate,batch,groupIds} = req.body || {};
  const season = leagueStore.getActiveSeason();
  const date = today();
  if (!season || season.startDate>date) return res.status(403).json({error:'No hay una temporada activa para votar.'});
  if (seasonId!==season.id || competitionDate!==date) return res.status(409).json({error:'Cambió el día o la temporada. Actualiza antes de votar.'});
  const own = leagueStore.idolSubmissions.filter(s=>s.seasonId===season.id && s.participantId===req.user!.id);
  if (kind === 'opening-new') {
    const round = pendingMusicOpenings(leagueStore.getAllArtists(), season, date, own).find(candidate => candidate.id === batch);
    if (!round) return res.status(409).json({error:'Esta ronda de favoritos ya se guardó o no está disponible.'});
    const valid = (ids: unknown, available: string[]): ids is string[] =>
      Array.isArray(ids) && ids.length <= available.length && new Set(ids).size === ids.length &&
      ids.every(id => typeof id === 'string' && available.includes(id));
    if (!valid(idolIds, round.idolIds) || !valid(groupIds, round.groups.map(group => group.id))) {
      return res.status(400).json({error:'Elige únicamente incorporaciones de esta ronda y evita repetir participantes.'});
    }
    try {
      await leagueStore.saveIdolSubmission({ seasonId: season.id, participantId: req.user!.id, kind: 'favorites',
        category: 'all', competitionDate: date, idolIds, openingBatch: round.id, groupIds });
      return res.status(201).json({ success: true });
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === '42P01') return res.status(503).json({error:'La ronda de incorporaciones está pendiente de activación.'});
      if (code === '23505') return res.status(409).json({error:'Esta ronda ya está guardada.'});
      throw error;
    }
  }
  if (!['favorites','daily'].includes(kind) || !Array.isArray(idolIds) || idolIds.some(id=>typeof id!=='string') || new Set(idolIds).size!==idolIds.length || idolIds.length>IDOLS.length) return res.status(400).json({error:'Selección inválida o repetida.'});
  if ((kind==='favorites' && category!=='all') || (kind==='daily' && (!['male','female'].includes(category) || !validVoteCount(idolIds.length, dailyIdolLimits)))) return res.status(400).json({error:`Elige entre ${dailyIdolLimits.min} y ${dailyIdolLimits.max} idols diferentes de la misma categoría.`});
  if (idolIds.some(id=>!IDOLS.some(i=>i.id===id && (kind==='favorites' || i.category===category)))) return res.status(400).json({error:'La selección contiene idols no elegibles.'});
  if (kind==='daily' && !own.some(s=>s.kind==='favorites' && !s.openingBatch)) return res.status(409).json({error:'Guarda primero tus favoritos de temporada.'});
  if (own.some(s=>s.kind===kind && !s.openingBatch && (kind==='favorites' || (s.category===category && s.competitionDate===date)))) return res.status(409).json({error:kind==='favorites'?'Ya guardaste tus favoritos de temporada.':'Ya votaste hoy en esta categoría.'});
  try {
    await leagueStore.saveIdolSubmission({seasonId:season.id,participantId:req.user!.id,kind,category,competitionDate:date,idolIds,scoringVersion:kind === 'daily' ? currentDailyScoringVersion : 1});
  } catch (error: any) {
    if (error.code==='42P01') return res.status(503).json({error:'La votación de idols estará disponible cuando se complete su configuración en la base de datos.'});
    if (error.code==='23505') return res.status(409).json({error:'Esta selección ya está guardada.'});
    throw error;
  }
  return res.status(201).json({success:true});
}
