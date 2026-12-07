import type { ProfileTarget } from './competitorProfile';

export type HighlightKind = 'climbed' | 'gained' | 'entered';
export type HighlightEntry = ProfileTarget & { name: string; portrait: string | null; category: string; value: number };
export type WeeklyHighlights = { from: string; through: string; highlights: Partial<Record<HighlightKind, HighlightEntry>> };
