import type { LuckCatalog, LuckSelections } from './dailyLuck';

export interface SpecialEventEntry {
  eventId: string;
  participantId: string;
  seasonId: string;
  date: string;
  points: number;
  face: number | null;
  selections: LuckSelections | null;
}

export interface CatalogCelebration {
  id: string;
  kind: 'artist' | 'idol';
  targetId: string;
  name: string;
  imageUrl?: string;
  points: number;
}

export interface SpecialEvent {
  id: string;
  title: string;
  kind: 'roll' | 'gift';
  points: number;
  maxPerCategory: number | null;
  entry: Pick<SpecialEventEntry, 'face' | 'selections'> | null;
}

export interface SpecialEventsStatus {
  date: string;
  seasonId: string | null;
  events: SpecialEvent[];
  catalog: LuckCatalog | null;
}
