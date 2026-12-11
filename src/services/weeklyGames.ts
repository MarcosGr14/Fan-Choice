import { createHash, randomInt } from 'node:crypto';
import type { ActingSession } from '../repositories/actingPersistence';
import type { LeagueStore } from '../repositories/leagueStore';
import { IDOLS } from '../data/idols';
import { actingOriginLabel } from '../types/acting';
import { isMixedArtist } from '../types/artistCategory';
import { duelPoints, matchPoints, superMatchLimit, type GameCard, type GameCategory,
  type GameLeague, type GameRound, type GameSlot, type GameState, type GameVote } from '../types/weeklyGames';
import { actingPeriods, actingRoster, ActingError } from './actingLeague';

const matchCategories = ['male', 'female'] as const;
const matchSize = 25;
const duelSize = 5;
const weekMs = 7 * 86_400_000;

function shuffled<T>(source: readonly T[]) {
  const items = [...source];
  for (let index = items.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

function draw<T>(pool: readonly T[], size: number) {
  if (pool.length < size) throw new ActingError('GAME_POOL', 'Todavía faltan participantes para completar el sorteo.', 409);
  return shuffled(pool).slice(0, size);
}

async function makeDecks(session: ActingSession, store: LeagueStore, league: GameLeague, day: string, now: Date): Promise<GameRound['decks']> {
  if (league === 'groups') {
    const groups = store.getAllArtists().filter(artist => artist.artistType === 'group' && artist.isEligible &&
      artist.status === 'approved' && artist.eligibilityEffectiveDate <= day);
    const cards = draw(groups, duelSize * 2).map((group): GameCard => ({
      id: group.id, name: group.displayName, portrait: group.imageUrl,
      detail: isMixedArtist(group) ? 'Grupo mixto' : group.category === 'male' ? 'Grupo masculino' : 'Grupo femenino',
    }));
    return { duels: Array.from({ length: duelSize }, (_, index) => cards.slice(index * 2, index * 2 + 2)) };
  }

  const people = league === 'acting'
    ? (await actingRoster(session)).filter(person => !person.joinedAt || Date.parse(person.joinedAt) <= +now)
      .map(person => ({ ...person, detail: actingOriginLabel(person) }))
    : IDOLS.map(idol => ({ ...idol, detail: idol.group, portrait: `/images/idols/${encodeURIComponent(idol.id)}.webp` }));
  const cards = (category: typeof matchCategories[number]) => draw(people.filter(person => person.category === category), matchSize)
    .map(({ id, name, detail, portrait }): GameSlot => [{ id, name, detail, portrait }]);
  return { male: cards('male'), female: cards('female') };
}

function playerDeck(round: GameRound, category: GameCategory, participantId: string) {
  const slots = round.decks[category] ?? [];
  if (category === 'duels') return slots;
  return slots.map(slot => ({ slot, key: createHash('sha256').update(
    JSON.stringify([round.league, round.seasonId, round.week, category, participantId, slot[0].id])).digest('hex') }))
    .sort((a, b) => a.key.localeCompare(b.key)).map(({ slot }) => slot);
}

function gameState(round: GameRound, category: GameCategory, participantId: string, votes: GameVote[]): GameState {
  const progress: GameState['progress'] = {};
  for (const option of round.league === 'groups' ? ['duels'] as const : matchCategories) {
    const recorded = votes.filter(vote => vote.category === option);
    progress[option] = { played: recorded.length, total: round.decks[option]?.length ?? 0,
      supersLeft: superMatchLimit - recorded.filter(vote => vote.decision === 'super').length };
  }
  const position = progress[category]!.played;
  return { seasonId: round.seasonId, week: round.week, category, position, progress,
    closesAt: new Date(Date.parse(`${round.week}T00:00:00-05:00`) + weekMs).toISOString(),
    cards: playerDeck(round, category, participantId)[position] ?? [],
  };
}

export async function weeklyGame(session: ActingSession, store: LeagueStore, league: GameLeague,
  participantId: string, now: Date, payload: unknown) {
  const { category, decision, seasonId: expectedSeason, week: expectedWeek, position, cardId } =
    (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  if (league === 'groups' ? category !== 'duels' : category !== 'male' && category !== 'female') {
    throw new ActingError('GAME_CATEGORY', 'Elige una categoría del juego.');
  }
  const scope = category as GameCategory;
  const { date: day, week } = actingPeriods(now);
  const musicSeason = league === 'acting' ? undefined : store.getActiveSeason();
  const seasonId = league === 'acting' ? await session.activeSeasonId(now) :
    musicSeason && musicSeason.startDate <= day ? musicSeason.id : undefined;
  if (!seasonId) throw new ActingError('GAME_SEASON', 'La liga está entre temporadas.', 409);
  if (decision !== undefined && (expectedSeason !== seasonId || expectedWeek !== week)) {
    throw new ActingError('GAME_PERIOD', 'Cambió la semana o la temporada. Vuelve a abrir el juego.', 409);
  }

  let round = await session.gameRound(league, seasonId, week);
  if (!round) {
    if (decision !== undefined) throw new ActingError('GAME_ROUND', 'Vuelve a abrir el juego para iniciar la ronda.', 409);
    round = { league, seasonId, week, decks: await makeDecks(session, store, league, day, now) };
    await session.saveGameRound(round);
    return { state: gameState(round, scope, participantId, []) };
  }
  const votes = await session.gameVotes(league, seasonId, week, participantId);
  const state = gameState(round, scope, participantId, votes);
  if (decision === undefined) return { state };

  if (scope === 'duels' ? decision !== 'duel' : decision !== 'pass' && decision !== 'match' && decision !== 'super') {
    throw new ActingError('GAME_DECISION', 'La jugada no es válida.');
  }
  if (position !== state.position || typeof cardId !== 'string' || !state.cards.some(card => card.id === cardId)) {
    throw new ActingError('GAME_CARD', 'La tarjeta cambió. Recupera el avance de tu ronda.', 409);
  }
  if (decision === 'super' && !state.progress[scope]?.supersLeft) {
    throw new ActingError('GAME_SUPERS', 'Ya usaste los cinco Super Match de esta categoría.', 409);
  }

  const points = decision === 'duel' ? duelPoints : matchPoints[decision as keyof typeof matchPoints];
  const vote: GameVote = { league, seasonId, week, participantId, day, category: scope, position: state.position,
    cardId, decision: decision as GameVote['decision'], points };
  await session.saveGameVote(vote);
  if (points && league === 'acting') {
    await session.save({ participantId, key: `${seasonId}:match-pass:${week}:${scope}:${position}`, seasonId,
      kind: 'match-pass', day, awards: [{ id: cardId, points }], dice: null });
  }
  return { state: gameState(round, scope, participantId, [...votes, vote]), vote };
}
