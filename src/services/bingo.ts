import { randomInt } from 'node:crypto';
import type { ActingSession } from '../repositories/actingPersistence';
import { IDOLS } from '../data/idols';
import questions from '../data/bingoQuestions.json' with { type: 'json' };
import { actingOriginLabel } from '../types/acting';
import { bingoIds, bingoSeparator, bingoSize, type BingoLeague, type BingoPerson, type BingoState } from '../types/bingo';
import { ActingError, actingPeriods, actingRoster } from './actingLeague';

// Stable bank indices, just like the question IDs persisted on each board.
// Only explicit pairs and the love triangle require more than one name.
const pairs = {
  acting: new Set([20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 65, 82, 99, 104, 118, 162, 170, 173, 178, 192]),
  idols: new Set([90, 91, 92, 93, 94, 96, 97, 98, 160, 163, 164]),
};

export function bingoRequired(league: BingoLeague, index: number) {
  if (league === 'acting' && index === 109) return 3;
  return pairs[league].has(index) ? 2 : 1;
}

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

export function bingoPeriod(now: Date) {
  // Shift the Monday-based calendar by two days to anchor each round on Wednesday in Panama.
  const { week } = actingPeriods(new Date(now.getTime() - 2 * dayMs));
  const wednesday = Date.parse(week) + 2 * dayMs;
  const day = dateKey(wednesday);
  return { day, wednesday, end: dateKey(wednesday + 7 * dayMs) };
}

export async function wednesdayBingo(session: ActingSession, league: BingoLeague, participantId: string,
  now: Date, payload: unknown, canScoreIdols?: (day: string) => boolean): Promise<BingoState> {
  const input = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
  const { day: expected, cell, personId, personIds } = input;
  const ids = personId === undefined ? personIds : [personId];
  const answering = expected !== undefined || cell !== undefined || ids !== undefined;

  const { day, wednesday } = bingoPeriod(now);
  if (answering && (typeof cell !== 'number' || !Number.isInteger(cell) || cell < 0 || cell >= bingoSize ||
    !Array.isArray(ids) || (personIds !== undefined && personId !== undefined) || typeof expected !== 'string')) {
    throw new ActingError('BINGO_SELECTION', 'Elige una casilla y un participante válidos.');
  }
  if (answering && expected !== day) throw new ActingError('BINGO_STALE', 'La ronda cambió. Abre el nuevo tablero.', 409);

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
    if (available.length < bingoSize) throw new ActingError('BINGO_POOL', 'El sorteo semanal llegó a su límite.', 409);
    board = { league, day, participantId, questions: draw(fresh.length >= bingoSize ? fresh : available),
      answers: Array<string | null>(bingoSize).fill(null) };
    await session.saveBingoBoard(board);
  }

  const people = await roster(session, league, now);
  if (typeof cell === 'number' && Array.isArray(ids)) {
    const required = bingoRequired(league, board.questions[cell]);
    if (ids.length !== required || new Set(ids).size !== required) {
      throw new ActingError('BINGO_SELECTION', required === 1 ? 'Elige una sola persona.' : `Elige ${required} personas diferentes.`);
    }
    if (!ids.every(id => typeof id === 'string' && !id.includes(bingoSeparator) && people.some(person => person.id === id))) {
      throw new ActingError('BINGO_PERSON', 'Esa persona no participa en esta liga.');
    }
    const active = league === 'acting' ? await session.activeSeasonId(now) : undefined;
    const canScore = league === 'idols' ? canScoreIdols?.(day)
      : active && await session.actingBingoSeasonId(day) === active;
    if (!canScore) throw new ActingError('BINGO_SEASON', 'La temporada de esta ronda está cerrada.', 409);
    board.answers[cell] = ids.join(bingoSeparator);
    await session.saveBingoBoard(board);
  }
  return { day, opensAt: panamaMidnight(day), closesAt: panamaMidnight(dateKey(wednesday + 7 * dayMs)),
    cells: board.questions.map((index, cell) => {
      const answers = bingoIds(board.answers[cell]);
      return { question: bank[index], required: bingoRequired(league, index), answers, answer: answers[0] ?? null };
    }),
    ...(answering ? {} : { people }) };
}
