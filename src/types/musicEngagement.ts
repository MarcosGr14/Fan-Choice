export type EngagementKind = 'listening' | 'presence';
export type EngagementAward = { target: 'artist' | 'idol'; id: string; points: number };
export type MusicEngagement = {
  seasonId: string; participantId: string; kind: EngagementKind; period: string; day: string;
  artists: string[]; idols: string[]; idolOfDay: string | null; awards: EngagementAward[];
};
export const listeningPoints = [150,130,130,110,110,90,90,90,70,70] as const;
export const presencePoints = [30,20,15] as const;
