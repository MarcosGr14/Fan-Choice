export const matchPoints = { pass: 0, match: 25, super: 50 } as const;
export const superMatchLimit = 5;
export const duelPoints = 25;
export const gameLeagues = ['acting', 'idols', 'groups', 'acting-duels', 'idol-duels'] as const;
export type GameLeague = typeof gameLeagues[number];

export function isGameLeague(league: string): league is GameLeague {
  return gameLeagues.some(candidate => candidate === league);
}

export function isDuelGame(league: GameLeague) {
  return league === 'groups' || league === 'acting-duels' || league === 'idol-duels';
}

export function isActingGame(league: GameLeague) {
  return league === 'acting' || league === 'acting-duels';
}
export type GameCategory = 'male' | 'female' | 'duels';
export type MatchDecision = keyof typeof matchPoints;
export type GameCard = { id: string; name: string; detail: string; portrait: string | null };
export type GameSlot = GameCard[];
export type GameDecks = Partial<Record<GameCategory, GameSlot[]>>;
export type GameRound = {
  league: GameLeague;
  seasonId: string;
  week: string;
  decks: GameDecks & { byParticipant?: Record<string, GameDecks> };
};
export type GameVote = {
  league: GameLeague; seasonId: string; week: string; participantId: string; day: string;
  category: GameCategory; position: number; cardId: string; decision: MatchDecision | 'duel'; points: number;
};
export type GameScore = Pick<GameVote, 'league' | 'seasonId' | 'day' | 'cardId' | 'points'>;
export type GameProgress = { played: number; total: number; supersLeft: number };
export type GameState = {
  seasonId: string; week: string; closesAt: string; category: GameCategory;
  progress: Partial<Record<GameCategory, GameProgress>>; cards: GameSlot; position: number;
};
