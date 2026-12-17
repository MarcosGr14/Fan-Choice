export type ProfileLeague = 'artist' | 'idol' | 'acting';

export type ProfileTarget = { league: ProfileLeague; id: string };
export type ProfilePlace = { label: string; rank: number };
export type ProfileSeason = { id: string; name: string; points: number; places: ProfilePlace[] };
export type PointSource = { label: string; points: number };
export type ProfileWeek = { from: string; through: string; points: number; sources: PointSource[] };

export type ProfileParticipation = {
  league: ProfileLeague;
  watchStats?: { works: number; views: number; favorites: number; air: number; fresh: number; points: number };
  current: ProfileSeason | null;
  breakdown: PointSource[];
  history: ProfileSeason[];
  weeks: ProfileWeek[];
  comparison: { points: number; previous: number } | null;
  unavailable?: boolean;
};

export type CompetitorProfile = {
  key: string;
  name: string;
  portrait: string | null;
  description: string;
  members: { id: string; name: string }[];
  participations: ProfileParticipation[];
};
