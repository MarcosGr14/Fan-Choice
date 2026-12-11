import { createHash, randomInt } from 'node:crypto';
import type { ActingSession } from '../repositories/actingPersistence';
import type { LeagueStore } from '../repositories/leagueStore';
import { IDOLS } from '../data/idols';
import { actingOriginLabel } from '../types/acting';
import { isMixedArtist } from '../types/artistCategory';
import { duelPoints, matchPoints, superMatchLimit, type GameCard, type GameCategory,
  type GameDecks, type GameLeague, type GameRound, type GameSlot, type GameState, type GameVote } from '../types/weeklyGames';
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
  if (league === 'groups') {
    const groups = store.getAllArtists().filter(artist => artist.artistType === 'group' && artist.isEligible &&
      artist.status === 'approved' && artist.eligibilityEffectiveDate <= day && !alreadyPlayed.has(artist.id));
    const kept = played.duels ?? [];
    const remaining = duelSize - kept.length;
    const cards = draw(groups, remaining * 2, used, recent).map((group): GameCard => ({
      id: group.id, name: group.displayName, portrait: group.imageUrl,
      detail: isMixedArtist(group) ? 'Grupo mixto' : group.category === 'male' ? 'Grupo masculino' : 'Grupo femenino',
    }));
    return { duels: [...kept, ...Array.from({ length: remaining }, (_, index) => cards.slice(index * 2, index * 2 + 2))] };
  }

  const people = league === 'acting'
    ? (await actingRoster(session)).filter(person => !person.joinedAt || Date.parse(person.joinedAt) <= +now)
      .map(person => ({ ...person, detail: actingOriginLabel(person) }))
    : IDOLS.map(idol => ({ ...idol, detail: idol.group, portrait: `/images/idols/${encodeURIComponent(idol.id)}.webp` }));
  const cards = (category: typeof matchCategories[number]) => {
    const kept = played[category] ?? [];
    const pool = people.filter(person => person.category === category && !alreadyPlayed.has(person.id));
    return [...kept, ...draw(pool, matchSize - kept.length, used, recent)
      .map(({ id, name, detail, portrait }): GameSlot => [{ id, name, detail, portrait }])];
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
  const categories = round.league === 'groups' ? ['duels'] as const : matchCategories;
  return Object.fromEntries(categories.map(category => [category, legacyDeck(round, category, participantId)
    .slice(0, votes.filter(vote => vote.participantId === participantId && vote.category === category).length)]));
}

function gameState(round: GameRound, decks: GameDecks, category: GameCategory, votes: GameVote[]): GameState {
  const progress: GameState['progress'] = {};
  for (const option of round.league === 'groups' ? ['duels'] as const : matchCategories) {
    const recorded = votes.filter(vote => vote.category === option);
    progress[option] = { played: recorded.length, total: decks[option]?.length ?? 0,
      supersLeft: superMatchLimit - recorded.filter(vote => vote.decision === 'super').length };
  }
  const position = progress[category]!.played;
  return { seasonId: round.seasonId, week: round.week, category, position, progress,
    closesAt: new Date(Date.parse(`${round.week}T00:00:00-05:00`) + weekMs).toISOString(),
    cards: decks[category]?.[position] ?? [],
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
    const lastWeek = new Date(Date.parse(week) - weekMs).toISOString().slice(0, 10);
    const previous = (await session.gameRound(league, seasonId, lastWeek))?.decks;
    const previousDecks = previous?.byParticipant?.[participantId] ??
      { male: previous?.male, female: previous?.female, duels: previous?.duels };
    // Preserve completed positions on rounds created with the old shared draw.
    decks = await makeDecks(session, store, league, day, now, playedLegacyDecks(round, participantId, votes), otherDecks, previousDecks);
    await session.saveGameRound({ ...round, decks: { ...round.decks, byParticipant: { ...savedDecks, [participantId]: decks } } });
  }
  const state = gameState(round, decks, scope, votes);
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
  return { state: gameState(round, decks, scope, [...votes, vote]), vote };
}
