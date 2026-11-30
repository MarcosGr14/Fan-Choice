export const dailyLuckGroups = [
  { key: 'maleArtists', label: 'Artistas · Hombres', count: 1, kind: 'artist', category: 'male' },
  { key: 'femaleArtists', label: 'Artistas · Mujeres', count: 1, kind: 'artist', category: 'female' },
  { key: 'maleIdols', label: 'Idols · Hombres', count: 2, kind: 'idol', category: 'male' },
  { key: 'femaleIdols', label: 'Idols · Mujeres', count: 2, kind: 'idol', category: 'female' },
] as const;

export type LuckGroup = typeof dailyLuckGroups[number]['key'];
export type LuckSelections = Record<LuckGroup, string[]>;

export interface LuckCandidate {
  id: string;
  name: string;
  detail?: string;
}

export type LuckCatalog = Record<LuckGroup, LuckCandidate[]>;

export const dailyLuckPoints = { artist: 20, idol: 10 };

export interface DailyLuckRoll {
  seasonId: string;
  participantId: string;
  date: string;
  face: number;
  selections: LuckSelections | null;
  artistPoints: number;
  idolPoints: number;
}

export interface DailyLuckStatus {
  date: string;
  seasonId: string | null;
  roll: Omit<DailyLuckRoll, 'participantId'> | null;
  catalog: LuckCatalog;
  recipientNames: Record<string, string>;
  canRoll: boolean;
  canChoose: boolean;
}
