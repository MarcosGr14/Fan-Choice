import { createHash, randomInt } from 'node:crypto';
import type { ActingSession } from '../repositories/actingPersistence';
import type { LeagueStore } from '../repositories/leagueStore';
import { IDOLS } from '../data/idols';
import { actingOriginLabel } from '../types/acting';
import { isMixedArtist } from '../types/artistCategory';
import { duelPoints, isActingGame, isDuelGame, matchPoints, superMatchLimit, type GameCard, type GameCategory,
  type GameDecks, type GameLeague, type GameRound, type GameSlot, type GameState, type GameVote } from '../types/weeklyGames';
import { actingPeriods, actingRoster, ActingError } from './actingLeague';

const matchCategories = ['male', 'female'] as const;
const matchSize = 25;
const duelSize = 5;
const dayMs = 86_400_000;
// Keep the already opened rounds through the end of their original week.
const twoRoundStart = '2026-12-14';

function addDays(day: string, days: number) {
  return new Date(Date.parse(day) + days * dayMs).toISOString().slice(0, 10);
}

function gamePeriod(now: Date) {
  const { date, week: monday } = actingPeriods(now);
  const thursday = addDays(monday, 3);
  if (monday < twoRoundStart) return { date, start: monday, previous: addDays(monday, -7), end: addDays(monday, 7) };
  if (date >= thursday) return { date, start: thursday, previous: monday, end: addDays(monday, 7) };
  return { date, start: monday, previous: addDays(monday, monday === twoRoundStart ? -7 : -4), end: thursday };
}

function gameCategories(league: GameLeague) {
  return isDuelGame(league) ? ['duels'] as const : matchCategories;
}

function shuffled<T>(source: readonly T[]) {
  const items = [...source];
  for (let index = items.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

function draw<T extends { id: string }>(pool: readonly T[], size: number, used: Set<string>, recent: Set<string>) {
  if (pool.length < size) throw new ActingError('GAME_POOL', 'Todavía faltan participantes para completar el sorteo.', 409);
  const priority = (id: string) => (used.has(id) ? 2 : 0) + (recent.has(id) ? 1 : 0);
  const selected = shuffled(pool).sort((a, b) => priority(a.id) - priority(b.id)).slice(0, size);
  return shuffled(selected);
}

function deckIds(decks: GameDecks) {
  return (['male', 'female', 'duels'] as const).flatMap(category => (decks[category] ?? []).flat().map(card => card.id));
}

async function makeDecks(session: ActingSession, store: LeagueStore, league: GameLeague, day: string, now: Date,
  played: GameDecks, otherDecks: GameDecks[], previous: GameDecks): Promise<GameDecks> {
  const used = new Set(otherDecks.flatMap(deckIds));
  const recent = new Set(deckIds(previous));
  const alreadyPlayed = new Set(deckIds(played));
  const people = league === 'groups'
    ? store.getAllArtists().filter(artist => artist.artistType === 'group' && artist.isEligible &&
        artist.status === 'approved' && artist.eligibilityEffectiveDate <= day)
      .map(group => ({ id: group.id, name: group.displayName, category: group.category, portrait: group.imageUrl,
        detail: isMixedArtist(group) ? 'Grupo mixto' : group.category === 'male' ? 'Grupo masculino' : 'Grupo femenino' }))
    : isActingGame(league)
      ? (await actingRoster(session)).filter(person => !person.joinedAt || Date.parse(person.joinedAt) <= +now)
        .map(person => ({ ...person, detail: actingOriginLabel(person) }))
      : IDOLS.map(idol => ({ ...idol, detail: idol.group, portrait: `/images/idols/${encodeURIComponent(idol.id)}.webp` }));
  const available = people.filter(person => !alreadyPlayed.has(person.id));
  const toCard = ({ id, name, detail, portrait }: GameCard): GameCard => ({ id, name, detail, portrait });
  if (isDuelGame(league)) {
    const kept = played.duels ?? [];
    const remaining = duelSize - kept.length;
    const cards = draw(available, remaining * 2, used, recent).map(toCard);
    return { duels: [...kept, ...Array.from({ length: remaining }, (_, index) => cards.slice(index * 2, index * 2 + 2))] };
  }

  const cards = (category: typeof matchCategories[number]) => {
    const kept = played[category] ?? [];
    const pool = available.filter(person => person.category === category);
    return [...kept, ...draw(pool, matchSize - kept.length, used, recent)
      .map((person): GameSlot => [toCard(person)])];
  };
  return { male: cards('male'), female: cards('female') };
}

function legacyDeck(round: GameRound, category: GameCategory, participantId: string) {
  const slots = round.decks[category] ?? [];
  if (category === 'duels') return slots;
  return slots.map(slot => ({ slot, key: createHash('sha256').update(
    JSON.stringify([round.league, round.seasonId, round.week, category, participantId, slot[0].id])).digest('hex') }))
    .sort((a, b) => a.key.localeCompare(b.key)).map(({ slot }) => slot);
}

function playedLegacyDecks(round: GameRound, participantId: string, votes: GameVote[]): GameDecks {
  const categories = gameCategories(round.league);
  return Object.fromEntries(categories.map(category => [category, legacyDeck(round, category, participantId)
    .slice(0, votes.filter(vote => vote.participantId === participantId && vote.category === category).length)]));
}

function gameState(round: GameRound, decks: GameDecks, category: GameCategory, votes: GameVote[], end: string): GameState {
  const progress: GameState['progress'] = {};
  for (const option of gameCategories(round.league)) {
    const recorded = votes.filter(vote => vote.category === option);
    progress[option] = { played: recorded.length, total: decks[option]?.length ?? 0,
      supersLeft: superMatchLimit - recorded.filter(vote => vote.decision === 'super').length };
  }
  const position = progress[category]!.played;
  return { seasonId: round.seasonId, week: round.week, category, position, progress,
    closesAt: new Date(`${end}T00:00:00-05:00`).toISOString(),
    cards: decks[category]?.[position] ?? [],
  };
}

export async function weeklyGame(session: ActingSession, store: LeagueStore, league: GameLeague,
  participantId: string, now: Date, payload: unknown) {
  const { category, decision, seasonId: expectedSeason, week: expectedWeek, position, cardId } =
    (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  if (!gameCategories(league).some(option => option === category)) {
    throw new ActingError('GAME_CATEGORY', 'Elige una categoría del juego.');
  }
  const scope = category as GameCategory;
  const { date: day, start: week, previous: previousStart, end } = gamePeriod(now);
  if ((league === 'acting-duels' || league === 'idol-duels') && day < twoRoundStart) {
    throw new ActingError('GAME_NOT_STARTED', 'Los duelos abren el lunes 14 de diciembre a las 00:00, hora de Panamá.', 409);
  }
  const musicSeason = isActingGame(league) ? undefined : store.getActiveSeason();
  const seasonId = isActingGame(league) ? await session.activeSeasonId(now) :
    musicSeason && musicSeason.startDate <= day ? musicSeason.id : undefined;
  if (!seasonId) throw new ActingError('GAME_SEASON', 'La liga está entre temporadas.', 409);
  if (decision !== undefined && (expectedSeason !== seasonId || expectedWeek !== week)) {
    throw new ActingError('GAME_PERIOD', 'Cambió la ronda o la temporada. Vuelve a abrir el juego.', 409);
  }

  const round = await session.gameRound(league, seasonId, week) ?? { league, seasonId, week, decks: {} };
  const savedDecks = round.decks.byParticipant ?? {};
  let decks = savedDecks[participantId];
  let votes: GameVote[];
  if (decks) {
    votes = await session.gameVotes(league, seasonId, week, participantId);
  } else {
    if (decision !== undefined) throw new ActingError('GAME_ROUND', 'Vuelve a abrir el juego para iniciar la ronda.', 409);
    const hasLegacy = Boolean(round.decks.male || round.decks.female || round.decks.duels);
    const legacyVotes = hasLegacy ? await session.gameVotes(league, seasonId, week) : [];
    votes = legacyVotes.filter(vote => vote.participantId === participantId);
    const otherLegacyPlayers = new Set(legacyVotes.map(vote => vote.participantId)
      .filter(id => id !== participantId && !savedDecks[id]));
    const otherDecks = [...Object.values(savedDecks),
      ...[...otherLegacyPlayers].map(id => playedLegacyDecks(round, id, legacyVotes))];
    const previous = (await session.gameRound(league, seasonId, previousStart))?.decks;
    const previousDecks = previous?.byParticipant?.[participantId] ??
      { male: previous?.male, female: previous?.female, duels: previous?.duels };
    // Preserve completed positions on rounds created with the old shared draw.
    decks = await makeDecks(session, store, league, day, now, playedLegacyDecks(round, participantId, votes), otherDecks, previousDecks);
    await session.saveGameRound({ ...round, decks: { ...round.decks, byParticipant: { ...savedDecks, [participantId]: decks } } });
  }
  const state = gameState(round, decks, scope, votes, end);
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
  if (points && isActingGame(league)) {
    const kind = league === 'acting-duels' ? 'duels' : 'match-pass';
    await session.save({ participantId, key: `${seasonId}:${kind}:${week}:${scope}:${position}`, seasonId,
      kind, day, awards: [{ id: cardId, points }], dice: null });
  }
  return { state: gameState(round, decks, scope, [...votes, vote], end), vote };
}
