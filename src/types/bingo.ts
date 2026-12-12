export type BingoLeague = 'acting' | 'idols';
export const bingoPoints = 50;
export type BingoAward = { day: string; id: string; points: number };

// The first board eligible for a season may have opened up to six days earlier.
export function bingoFrom(startDate: string) {
  return new Date(Date.parse(startDate) - 6 * 86_400_000).toISOString().slice(0, 10);
}

export function bingoSeasonOn(day: string, seasons: { id: string; startedAt: string; closedAt?: string | null }[]) {
  const midnight = Date.parse(day + 'T00:00:00-05:00');
  // Keep a round in its first overlapping season so archived points never move.
  return seasons.filter(season => Date.parse(season.startedAt) < midnight + 7 * 86_400_000 &&
    (!season.closedAt || Date.parse(season.closedAt) > midnight))
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))[0]?.id;
}

export type BingoPerson = {
  id: string;
  name: string;
  detail: string;
  portrait?: string | null;
};

// Each of the nine text slots stores a single legacy ID or a list of distinct IDs.
export const bingoSeparator = '|';
export function bingoIds(value: string | null) {
  return value ? value.split(bingoSeparator) : [];
}

export type BingoBoard = {
  league: BingoLeague;
  day: string;
  participantId: string;
  questions: number[];
  answers: (string | null)[];
};

export type BingoState = {
  day: string;
  opensAt: string;
  closesAt: string;
  cells: { question: string; answer: string | null; answers: string[]; required: number }[];
  people?: BingoPerson[];
};

export const bingoSize = 9;
export const bingoLines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
] as const;
