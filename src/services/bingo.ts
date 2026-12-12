import { randomInt } from 'node:crypto';
import type { ActingSession } from '../repositories/actingPersistence';
import { IDOLS } from '../data/idols';
import questions from '../data/bingoQuestions.json' with { type: 'json' };
import { actingOriginLabel } from '../types/acting';
import { bingoSize, type BingoLeague, type BingoPerson, type BingoState } from '../types/bingo';
import { ActingError, actingPeriods, actingRoster } from './actingLeague';

const dayMs = 86_400_000;
const dateKey = (time: number) => new Date(time).toISOString().slice(0, 10);
const panamaMidnight = (day: string) => new Date(day + 'T00:00:00-05:00').toISOString();
const idols: BingoPerson[] = IDOLS.map(idol => ({
  id: idol.id, name: idol.name, detail: idol.group, portrait: `/images/idols/${encodeURIComponent(idol.id)}.webp`,
}));

async function roster(session: ActingSession, league: BingoLeague, now: Date): Promise<BingoPerson[]> {
  if (league === 'idols') return idols;
  return (await actingRoster(session)).filter(person => !person.joinedAt || Date.parse(person.joinedAt) <= +now)
    .map(person => ({ id: person.id, name: person.name, portrait: person.portrait, detail: actingOriginLabel(person) }));
}

function draw(pool: number[]) {
  for (let slot = 0; slot < bingoSize; slot++) {
    const pick = randomInt(slot, pool.length);
    [pool[slot], pool[pick]] = [pool[pick], pool[slot]];
  }
  return pool.slice(0, bingoSize);
}

export async function wednesdayBingo(session: ActingSession, league: BingoLeague, participantId: string,
  now: Date, payload: unknown, canScoreIdols?: (day: string) => boolean): Promise<BingoState> {
  const input = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
  const { day: expected, cell, personId } = input;
  const answering = expected !== undefined || cell !== undefined || personId !== undefined;

  const { date, week } = actingPeriods(now);
  const wednesday = Date.parse(week) + 2 * dayMs;
  const day = dateKey(wednesday);
  if (date !== day) {
    if (answering) throw new ActingError('BINGO_CLOSED', 'Las casillas solo se guardan los miércoles.', 409);
    const next = wednesday + (date > day ? 7 * dayMs : 0);
    return { day: dateKey(next), opensAt: panamaMidnight(dateKey(next)),
      closesAt: panamaMidnight(dateKey(next + dayMs)), cells: [] };
  }
  if (answering && (typeof cell !== 'number' || !Number.isInteger(cell) || cell < 0 || cell >= bingoSize ||
    typeof personId !== 'string' || typeof expected !== 'string')) {
    throw new ActingError('BINGO_SELECTION', 'Elige una casilla y un participante válidos.');
  }
  if (answering && expected !== day) throw new ActingError('BINGO_STALE', 'Abre el tablero de este miércoles.', 409);

  // Question numbers are persisted by index. Add future questions at the end of each bank.
  const bank = questions[league];
  const boards = await session.bingoBoards(league, day);
  let board = boards.find(item => item.participantId === participantId);
  if (!board) {
    if (answering) throw new ActingError('BINGO_NOT_OPEN', 'Abre el tablero antes de elegir.', 409);
    const taken = new Set(boards.flatMap(item => item.questions));
    const previous = new Set((await session.bingoBoards(league, dateKey(wednesday - 7 * dayMs))).flatMap(item => item.questions));
    const available = bank.map((_, index) => index).filter(index => !taken.has(index));
    const fresh = available.filter(index => !previous.has(index));
    if (available.length < bingoSize) throw new ActingError('BINGO_POOL', 'El sorteo de hoy llegó a su límite.', 409);
    board = { league, day, participantId, questions: draw(fresh.length >= bingoSize ? fresh : available),
      answers: Array<string | null>(bingoSize).fill(null) };
    await session.saveBingoBoard(board);
  }

  const people = await roster(session, league, now);
  if (typeof cell === 'number' && typeof personId === 'string') {
    if (!people.some(person => person.id === personId)) {
      throw new ActingError('BINGO_PERSON', 'Esa persona no participa en esta liga.');
    }
    const active = league === 'acting' ? await session.activeSeasonId(now) : undefined;
    const canScore = league === 'idols' ? canScoreIdols?.(day)
      : active && await session.actingBingoSeasonId(day) === active;
    if (!canScore) throw new ActingError('BINGO_SEASON', 'La temporada de esta ronda está cerrada.', 409);
    board.answers[cell] = personId;
    await session.saveBingoBoard(board);
  }
  return { day, opensAt: panamaMidnight(day), closesAt: panamaMidnight(dateKey(wednesday + dayMs)),
    cells: board.questions.map((index, cell) => ({ question: bank[index], answer: board.answers[cell] })),
    ...(answering ? {} : { people }) };
}
