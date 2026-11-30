import { matchesArtistCategory } from '../types/artistCategory';
import { randomInt } from 'node:crypto';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { leagueStore } from '../repositories/leagueStore';
import { IDOLS } from '../data/idols';
import { today } from '../services/dates';
import { hasLuckCandidates, randomLuckSelections, validLuckSelections } from '../services/dailyLuck';
import { dailyLuckPoints, type DailyLuckRoll, type DailyLuckStatus, type LuckCatalog } from '../types/dailyLuck';

function snapshot(participantId: string, date = today()) {
  const season = leagueStore.getActiveSeason();
  const seasonId = season && season.startDate <= date ? season.id : null;
  const artists = leagueStore.getAllArtists().filter(artist =>
    artist.isEligible && artist.status === 'approved' && artist.eligibilityEffectiveDate <= date);
  const artistOptions = (category: 'male' | 'female') => artists.filter(artist => matchesArtistCategory(artist, category))
    .map(artist => ({ id: artist.id, name: artist.displayName }));
  const idolOptions = (category: 'male' | 'female') => IDOLS.filter(idol => idol.category === category)
    .map(idol => ({ id: idol.id, name: idol.name, detail: idol.group }));
  const catalog: LuckCatalog = {
    maleArtists: artistOptions('male'), femaleArtists: artistOptions('female'),
    maleIdols: idolOptions('male'), femaleIdols: idolOptions('female'),
  };
  const roll = leagueStore.dailyLuckRolls.find(row => row.participantId === participantId && row.date === date);
  const ready = Boolean(seasonId && leagueStore.dailyLuckAvailable && hasLuckCandidates(catalog));
  return { date, seasonId, catalog, roll, canRoll: ready && !roll,
    canChoose: Boolean(ready && roll && roll.seasonId === seasonId && roll.face >= 4 && !roll.selections) };
}

function publicStatus(state: ReturnType<typeof snapshot>): DailyLuckStatus {
  const { roll, ...rest } = state;
  if (!roll) return { ...rest, roll: null, recipientNames: {} };
  const { participantId: _participantId, ...result } = roll;
  const recipientNames = Object.fromEntries(Object.values(roll.selections ?? {}).flat().map(id =>
    [id, leagueStore.getArtistById(id)?.displayName ?? IDOLS.find(idol => idol.id === id)?.name ?? 'Participante del catálogo']));
  return { ...rest, roll: result, recipientNames };
}

export function status(req: AuthenticatedRequest, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  if (!leagueStore.dailyLuckAvailable) return res.status(503).json({ error: 'La suerte diaria todavía no está habilitada.' });
  return res.json(publicStatus(snapshot(req.user!.id)));
}

export async function mutate(req: AuthenticatedRequest, res: Response, action: 'roll' | 'choose') {
  const participantId = req.user!.id;
  res.setHeader('Cache-Control', 'no-store');
  if (!leagueStore.dailyLuckAvailable) return res.status(503).json({ error: 'La suerte diaria todavía no está habilitada.' });
  const state = snapshot(participantId);
  if (!state.seasonId) return res.status(403).json({ error: 'La suerte diaria requiere una temporada activa.' });
  if (req.body?.date !== state.date || req.body?.seasonId !== state.seasonId) {
    return res.status(409).json({ error: 'Cambió el día o la temporada. Actualiza la página.' });
  }
  if (action === 'roll') {
    if (state.roll) return res.json(publicStatus(state));
    if (!state.canRoll) return res.status(409).json({ error: 'No hay suficientes candidatos para repartir los puntos.' });
    const face = randomInt(1, 7);
    const roll: DailyLuckRoll = {
      participantId, date:state.date, seasonId:state.seasonId, face,
      selections: face < 4 ? randomLuckSelections(state.catalog) : null,
      artistPoints: dailyLuckPoints.artist, idolPoints: dailyLuckPoints.idol,
    };
    try {
      await leagueStore.saveDailyLuckRoll(roll);
    } catch (error: any) {
      if (error.code === '23505') return res.status(409).json({ error: 'Ya hay una tirada guardada para hoy. Actualiza la página.' });
      throw error;
    }
  } else {
    if (!state.roll || !state.canChoose) return res.status(409).json({ error: 'Esta tirada no admite una elección pendiente.' });
    const selections: unknown = req.body?.selections;
    if (!validLuckSelections(selections, state.catalog)) return res.status(400).json({ error: 'Elige un artista y dos idols por categoría, sin repetir participantes en la tirada.' });
    if (!await leagueStore.claimDailyLuckRoll({ ...state.roll, selections })) {
      return res.status(409).json({ error: 'Los puntos de esta tirada ya se repartieron.' });
    }
  }
  return res.json(publicStatus(snapshot(participantId, state.date)));
}
