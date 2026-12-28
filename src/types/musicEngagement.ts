export type EngagementKind = 'listening' | 'presence';
export type EngagementAward = { target: 'artist' | 'idol'; id: string; points: number };
export type MusicEngagement = {
  seasonId: string; participantId: string; kind: EngagementKind; period: string; day: string;
  artists: string[]; idols: string[]; idolOfDay: string | null; awards: EngagementAward[];
};
export const listeningPoints = [150,130,130,110,110,90,90,90,70,70] as const;
export const presencePoints = [50,50,50] as const;
export const idolOfDayPoints = 150;

export function repriceDailyPresence(entry: MusicEngagement, day: string): MusicEngagement | null {
  if (entry.kind !== 'presence' || entry.period !== day || entry.day !== day) return null;
  const awards: EngagementAward[] = entry.idols.map(id => ({ target: 'idol', id, points: presencePoints[0] }));
  if (entry.idolOfDay) awards.push({ target: 'idol', id: entry.idolOfDay, points: idolOfDayPoints });
  if (JSON.stringify(awards) === JSON.stringify(entry.awards)) return null;
  return { ...entry, awards };
}
