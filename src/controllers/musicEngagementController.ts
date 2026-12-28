import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { leagueStore } from '../repositories/leagueStore';
import { musicEngagement } from '../services/musicEngagement';

export async function engagement(req:AuthenticatedRequest,res:Response) {
  res.set('Cache-Control','no-store');
  try {
    // Mutations already use the fresh-state queue in the API middleware.
    const result=await musicEngagement(leagueStore,req.user!.id,req.method==='GET'?undefined:req.body??{});
    if ('error' in result) return res.status(result.status ?? 400).json({error:result.error});
    return res.json(result.data);
  } catch (error) {
    if ((error as {code?:string}).code==='42P01') return res.status(503).json({error:'La actividad aún no está disponible. Falta aplicar su migración.'});
    throw error;
  }
}
