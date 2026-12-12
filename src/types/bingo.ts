export type BingoLeague = 'acting' | 'idols';
export const bingoPoints = 50;
export type BingoAward = { day: string; id: string; points: number };

export function bingoSeasonOn(day: string, seasons: { id: string; startedAt: string; closedAt?: string | null }[]) {
  const midnight = Date.parse(day + 'T00:00:00-05:00');
  // The first season open on Wednesday owns that day's board.
  return seasons.filter(season => Date.parse(season.startedAt) < midnight + 86_400_000 &&
    (!season.closedAt || Date.parse(season.closedAt) > midnight))
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))[0]?.id;
}

export type BingoPerson = {
  id: string;
  name: string;
  detail: string;
  portrait?: string | null;
};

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
  cells: { question: string; answer: string | null }[];
  people?: BingoPerson[];
};

export const bingoSize = 9;
export const bingoLines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
] as const;
