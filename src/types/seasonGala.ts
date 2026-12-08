import type { ProfileTarget } from './competitorProfile';

export type GalaWinner = ProfileTarget & { name: string; portrait?: string | null; category: string; points: number };
export type GalaRank = GalaWinner & { rank: number };
export type GalaClimb = GalaRank & { previousRank: number };
export type GalaMoment = { label: string; value: number };
