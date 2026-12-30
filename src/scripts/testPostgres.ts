import type { GameRound, GameState } from '../types/weeklyGames';
import type { ActingOverview, ActingStatus } from '../types/acting';
// Destructive setup is restricted to a disposable loopback test database.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://postgres@127.0.0.1:55439/league_test';
process.env.JWT_SECRET = 'local-integration-tests-only-secret';
process.env.USE_MOCK_LISTENING_DATA = 'false';
process.env.SPOTIFY_DUO_CHARTS_API_URL = 'https://provider.invalid';
const { default: pg } = await import('pg');
const { readFile } = await import('node:fs/promises');
const { hashPassword } = await import('../services/passwordHash');
const { today } = await import('../services/dates');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
await pool.query(await readFile('db/migrations/001_initial_schema.sql','utf8'));
await pool.query(await readFile('db/migrations/002_lifetime_listening.sql','utf8'));
for (const file of ['004_idol_voting.sql','005_periodic_voting.sql','006_expand_daily_ballots.sql','007_update_daily_scoring.sql','008_version_periodic_scoring.sql','009_daily_luck.sql']) {
  await pool.query(await readFile(`db/migrations/${file}`,'utf8'));
}
await pool.query(await readFile('db/seeds/001_seed_initial_data.sql','utf8'));
const mixedMigration = await readFile('db/migrations/010_mixed_groups_and_artist_catalog.sql','utf8');
await pool.query(mixedMigration);
await pool.query(mixedMigration);
const eventMigration = await readFile('db/migrations/011_special_events.sql','utf8');
await pool.query(eventMigration);
const firstActivation = (await pool.query('SELECT starts_at FROM special_event_settings')).rows[0].starts_at;
await pool.query(eventMigration);
if (+firstActivation !== +(await pool.query('SELECT starts_at FROM special_event_settings')).rows[0].starts_at) {
  throw new Error('Reapplying event migration changed the activation time');
}
const policyMigration = await readFile('db/migrations/012_protect_league_tables.sql','utf8');
await pool.query(policyMigration);
await pool.query(policyMigration);
const catalogMigration = await readFile('db/migrations/013_add_the_boyz_and_hwasa.sql','utf8');
await pool.query(catalogMigration);
await pool.query(catalogMigration);
const policyClient = await pool.connect();
try {
  await policyClient.query(`BEGIN;
    CREATE ROLE test_data_api NOLOGIN;
    GRANT USAGE ON SCHEMA public TO test_data_api;
    GRANT SELECT ON public.participants, public.artists_catalog TO test_data_api;
    SET LOCAL ROLE test_data_api`);
  const { rows } = await policyClient.query(`SELECT (SELECT count(*) FROM public.participants)::int AS participants,
    (SELECT count(*) FROM public.artists_catalog)::int AS artists`);
  if (rows[0].participants || rows[0].artists) throw new Error('Public database role could read league rows');
} finally {
  await policyClient.query('ROLLBACK');
  policyClient.release();
}
// The backfill below spans yesterday and today in the league timezone.
await pool.query('UPDATE seasons SET start_date=$1::date-1', [today()]);
await pool.query('UPDATE artists_catalog SET eligibility_effective_date=$1::date-1', [today()]);
await pool.query('UPDATE participants SET password_hash=$1', [hashPassword('TestPassword2026!')]);
const actingMigration = await readFile('db/migrations/014_acting_league.sql','utf8');
const { app } = await import('../server');
const { leagueStore, LeagueStore } = await import('../repositories/leagueStore');
await leagueStore.initFromDatabase();
const server = app.listen(0, '127.0.0.1');
await new Promise<void>(resolve => server.once('listening',resolve));
const base = `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
let checks = 0;
function check(value: unknown, message: string) { if (!value) throw new Error(message); checks++; }
async function request(path: string, method='GET', body?: unknown, token?: string) {
  const response = await fetch(base+path,{method, headers:{'Content-Type':'application/json', ...(token?{Authorization:`Bearer ${token}`}:{})}, ...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:response.status,data:await response.json()};
}
const realFetch = globalThis.fetch;
try {
  check((await request('/acting')).data.available === false, 'Acting safe pending state before migration');
  await pool.query(actingMigration);
  await pool.query(actingMigration);
  const modesMigration = await readFile('db/migrations/022_acting_watch_modes.sql', 'utf8');
  await pool.query(modesMigration);
  await pool.query(modesMigration);
  check((await pool.query('SELECT count(*)::int AS count FROM acting_seasons')).rows[0].count === 1, 'Idempotent acting migration');
  check((await request('/acting')).data.available === true, 'Acting overview works before the Vistos migration');
  const watchMigration = await readFile('db/migrations/015_acting_watch_dates.sql', 'utf8');
  await pool.query(watchMigration);
  await pool.query(watchMigration);
  const protection = await pool.query(`SELECT relrowsecurity FROM pg_class WHERE relname IN ('acting_seasons','acting_entries','acting_works')`);
  check(protection.rows.length === 3 && protection.rows.every(row => row.relrowsecurity), 'Acting RLS enabled');
  const admin = await request('/auth/login','POST',{username:'marcos',password:'TestPassword2026!'});
  check(admin.status===200,'Admin login');
  const member = await request('/auth/login','POST',{username:'jackie',password:'TestPassword2026!'});
  check(member.status===200,'Participant login');
  const actingAuth = member.data.token;
  const beforeActing = await pool.query('SELECT count(*) FROM daily_votes');
  await pool.query("UPDATE public.acting_seasons SET started_at = '2026-12-06T00:00:00Z'");
  const actingCatalog = (await request('/acting')).data;
  check(actingCatalog.available && actingCatalog.people.length === 329, 'Acting catalog in Postgres');
  check((await request('/acting/me')).status === 401, 'Acting status requires session');
  const dailyActing = { kind: 'daily', country: 'KR', category: 'male', ids: ['kr-m-001', 'kr-m-002'] };
  const race = await Promise.all([request('/acting', 'POST', dailyActing, actingAuth), request('/acting', 'POST', dailyActing, actingAuth)]);
  check(race.map(result => result.status).sort().join() === '200,409', 'Exactly one simultaneous acting vote');
  const ledger = await pool.query("SELECT awards FROM acting_entries WHERE kind = 'daily'");
  check(ledger.rowCount === 1 && ledger.rows[0].awards[0].points === 45, 'Acting vote persisted with correct points');
  check((await pool.query('SELECT count(*) FROM daily_votes')).rows[0].count === beforeActing.rows[0].count, 'Acting leaves music votes intact');
  const rounds = ((await request('/acting/me', 'GET', undefined, actingAuth)).data as ActingStatus).openingRounds;
  check(rounds.length === 2 && rounds[0].ids.length === 97 && rounds[1].ids.join() === 'jp-m-022,jp-m-023',
    'Pending opening rounds group new acting participants by their admission date');
  const newOpening = { kind: 'new-opening', batch: rounds[0].id, ids: [rounds[0].ids[0]] };
  const openingRace = await Promise.all([request('/acting', 'POST', newOpening, actingAuth),
    request('/acting', 'POST', newOpening, actingAuth)]);
  check(openingRace.map(result => result.status).sort().join() === '200,409', 'Exactly one concurrent acting opening round vote');
  const skipped = await request('/acting', 'POST', { ...newOpening, ids: [] }, admin.data.token);
  check(skipped.status === 200 && skipped.data.openingRounds.length === 1 && skipped.data.openingRounds[0].id === rounds[1].id,
    'Dismissing one round leaves the next round available');
  const openingLedger = await pool.query("SELECT awards FROM acting_entries WHERE kind = 'opening'");
  check(openingLedger.rowCount === 2 && openingLedger.rows.some(row => row.awards.length === 0) &&
    openingLedger.rows.some(row => row.awards.length === 1 && row.awards[0].points === 5), 'Opening round records votes and dismissals');
  const diceRace = await Promise.all([request('/acting', 'POST', { kind: 'roll' }, actingAuth),
    request('/acting', 'POST', { kind: 'roll' }, actingAuth)]);
  const roll: ActingStatus['dice'] = diceRace[0].data.dice;
  check(roll && 'scopes' in roll && roll.scopes.length === 8 && diceRace[1].data.dice.face === roll.face,
    'Acting dice shares one result across eight categories and concurrent requests');
  check((await pool.query("SELECT count(*)::int AS count FROM acting_entries WHERE kind='dice'")).rows[0].count === 1,
    'Only one acting roll was stored');
  if (roll && 'scopes' in roll && roll.pending) {
    const people: ActingOverview['people'] = actingCatalog.people;
    const ids = roll.scopes.flatMap(scope => people.filter(person => person.country === scope.country && person.category === scope.category)
      .slice(0, scope.quota).map(person => person.id));
    const result = await request('/acting', 'POST', { kind: 'claim', ids }, actingAuth);
    check(result.status === 200 && result.data.dice.awards.length === 16, 'Acting dice stores all confirmed recipients');
  } else {
    check(roll?.awards.length === 16, 'Acting dice stores all randomized recipients');
  }
  const movie = { title: 'Local Acting Test', countedOn: today(), country: 'KR', season: null, cast: ['kr-m-001', 'kr-m-002'], source: 'https://example.test/credits' };
  check((await request('/acting/works', 'POST', movie)).status === 401, 'Adding a work requires a session');
  const added = await request('/acting/works', 'POST', movie, actingAuth);
  check(added.status === 201, 'A participant can add a work');
  check(((await request('/acting')).data as ActingOverview).works.some(work => work.id === added.data.id), 'Participant work persists');
  check((await request('/acting/works', 'POST', movie, admin.data.token)).status === 409, 'Both accounts share one works catalog');
  const watched = { kind: 'watch', workId: added.data.id, completed: true, favoriteId: 'kr-m-002' };
  const watchRace = await Promise.all([request('/acting', 'POST', watched, actingAuth), request('/acting', 'POST', watched, actingAuth)]);
  check(watchRace.map(result => result.status).sort().join() === '200,409', 'Exactly one simultaneous Vistos record');
  const watchLedger = await pool.query("SELECT awards FROM acting_entries WHERE kind = 'watch'");
  check(watchLedger.rowCount === 1 && watchLedger.rows[0].awards.map((award: {points: number}) => award.points).join() === '50,75',
    'Vistos persists points for the full cast and favorite');
  const beforeLegacy: ActingOverview = (await request('/acting')).data;
  await pool.query(`INSERT INTO public.acting_entries (participant_id, entry_key, season_id, kind, day, awards)
    SELECT id, $1, $2, 'watch', $3, $4::jsonb FROM public.participants WHERE username = 'marcos'`,
    ['watch:' + added.data.id, actingCatalog.season.id, today(),
      JSON.stringify([{ id: 'kr-m-001', points: 3 }, { id: 'kr-m-002', points: 7 }])]);
  const afterLegacy: ActingOverview = (await request('/acting')).data;
  const legacyDelta = (id: string) => afterLegacy.ranking.find(award => award.id === id)!.points -
    beforeLegacy.ranking.find(award => award.id === id)!.points;
  check(legacyDelta('kr-m-001') === 50 && legacyDelta('kr-m-002') === 75, 'Existing Vistos entries use the new scale once');
  check((await request('/acting', 'POST', watched, admin.data.token)).status === 409, 'An existing Vistos record still blocks a duplicate');
  const updateWatch = { ...watched, kind: 'watch-update', favoriteId: undefined, mode: 'fresh', watchedOn: today() };
  const adjustments = await Promise.all([1, 2].map(() => request('/acting', 'POST', updateWatch, admin.data.token)));
  check(adjustments.map(r => r.status).sort().join() === '200,409', 'A legacy view can be completed exactly once');
  const extra = await pool.query("SELECT awards,watch_mode FROM acting_entries WHERE entry_key LIKE 'watch-extra:%'");
  check(extra.rowCount === 1 && extra.rows[0].watch_mode === 'fresh' && extra.rows[0].awards[1].points === 30,
    'Legacy favorite receives the difference only');
  const watchStats = (await request('/profiles/acting/kr-m-002')).data.participations.find((p: any) => p.league === 'acting').watchStats;
  check(watchStats.views === 2 && watchStats.favorites === 2 && watchStats.works === 1 && watchStats.points === 180, 'Profile totals combine views and adjustment');
  const candidate = { name: 'Intérprete de prueba', birthday: '1990-05-01', country: 'JP', category: 'female' };
  check((await request('/admin/acting/participants', 'POST', candidate, admin.data.token)).status === 503,
    'The acting catalog works before the optional admin migration');
  const participantMigration = await readFile('db/migrations/016_acting_participants.sql', 'utf8');
  await pool.query(participantMigration);
  await pool.query(participantMigration);
  check((await request('/admin/acting/participants', 'POST', candidate, actingAuth)).status === 403,
    'Only admins can add an acting participant');
  const candidateCreated = await request('/admin/acting/participants', 'POST', candidate, admin.data.token);
  check(candidateCreated.status === 201, 'Admin can add an acting participant');
  check((await request('/admin/acting/participants', 'POST', candidate, admin.data.token)).status === 409,
    'Admin catalog rejects duplicate acting participants');
  check((await request('/profiles/acting/' + candidateCreated.data.id)).data.name === candidate.name,
    'A new acting participant has a public profile');
  const candidateRounds = ((await request('/acting/me', 'GET', undefined, actingAuth)).data as ActingStatus).openingRounds;
  check(candidateRounds.some(round => round.ids.length === 1 && round.ids[0] === candidateCreated.data.id),
    'A new acting participant appears in an opening round');
  const activitiesMigration = await readFile('db/migrations/017_acting_weekly_activities.sql', 'utf8');
  await pool.query(activitiesMigration);
  await pool.query(activitiesMigration);
  const games = ((await request('/acting/me', 'GET', undefined, actingAuth)).data as ActingStatus).activities!;
  const discoveryPlay = { kind: 'country-discovery', id: games.discovery.eligible[0], week: games.week };
  const simultaneousDiscovery = await Promise.all([request('/acting', 'POST', discoveryPlay, actingAuth),
    request('/acting', 'POST', discoveryPlay, actingAuth)]);
  check(simultaneousDiscovery.map(result => result.status).sort().join() === '200,409', 'Country discovery awards once per account');
  const predictionPlay = { kind: 'prediction', id: games.prediction.eligible[0], week: games.week };
  check((await request('/acting', 'POST', predictionPlay, actingAuth)).status === 200, 'Weekly prediction persists');
  const gameLedger = await pool.query("SELECT kind, awards FROM acting_entries WHERE kind IN ('country-discovery', 'prediction') ORDER BY kind");
  check(gameLedger.rows.map(row => row.awards[0].points).join() === '25,0', 'Discovery scores now and prediction waits for settlement');
  const matchMigration = await readFile('db/migrations/018_weekly_match_and_duels.sql', 'utf8');
  check((await request('/weekly-games/acting', 'POST', { category: 'male' }, actingAuth)).status === 503,
    'The weekly game reports a pending migration without affecting Actuación');
  await pool.query(matchMigration);
  await pool.query(matchMigration);
  check((await request('/weekly-games/acting', 'POST', { category: 'male' })).status === 401, 'Weekly games require authentication');
  async function openGame(league: string, category: GameState['category'], auth = actingAuth): Promise<GameState> {
    const result = await request('/weekly-games/' + league, 'POST', { category }, auth);
    if (result.status !== 200) throw new Error(`Could not open ${league}: ${result.status} ${result.data.error}`);
    return result.data;
  }
  function playGame(league: string, state: GameState, decision: string, cardId = state.cards[0]?.id) {
    return request('/weekly-games/' + league, 'POST', { category: state.category, position: state.position,
      week: state.week, seasonId: state.seasonId, cardId, decision }, actingAuth);
  }
  let match = await openGame('acting', 'male');
  check(match.cards.length === 1 && match.progress.male?.total === 25 && match.progress.female?.total === 25 &&
    !Object.hasOwn(match, 'decks'), 'Match o Pass reveals one card and draws 25 people per category');
  check((await playGame('acting', match, 'super', 'not-a-card')).status === 409, 'Cannot vote for an unrevealed card');
  const stale = { ...match, week: '2020-01-06' };
  check((await playGame('acting', stale, 'match')).status === 409, 'Cannot reuse a previous weekly ballot');
  const actorId = match.cards[0].id;
  const beforeMatch = ((await request('/acting')).data as ActingOverview).ranking.find(row => row.id === actorId)?.points ?? 0;
  const superRace = await Promise.all([playGame('acting', match, 'super'), playGame('acting', match, 'super')]);
  check(superRace.map(result => result.status).sort().join() === '200,409', 'Concurrent Super Match is credited just once');
  const afterMatch = ((await request('/acting')).data as ActingOverview).ranking.find(row => row.id === actorId)?.points ?? 0;
  check(afterMatch - beforeMatch === 50, 'Acting ranking gets exactly 50 Super Match points');
  match = await openGame('acting', 'male');
  check(match.position === 1 && match.progress.male?.supersLeft === 4, 'Reload preserves progress');
  for (let index = 1; index < 5; index++) {
    const result = await playGame('acting', match, 'super');
    check(result.status === 200, 'Super Match within allowance');
    match = result.data;
  }
  check((await playGame('acting', match, 'super')).data.errorCode === 'GAME_SUPERS', 'Sixth Super Match is rejected');
  check((await playGame('acting', match, 'pass')).status === 200, 'Pass remains available with no Super Match left');
  const femaleMatch = await openGame('acting', 'female');
  check(femaleMatch.progress.female?.supersLeft === 5 && femaleMatch.position === 0, 'Women have separate progress and allowance');
  const otherPlayer = await openGame('acting', 'male', admin.data.token);
  check(otherPlayer.position === 0 && otherPlayer.progress.male?.supersLeft === 5, 'Players have independent progress');
  async function checkSeparateDraws(league: string, state: GameState) {
    const { rows: [storedRound] } = await pool.query<Pick<GameRound, 'decks'>>(
      'SELECT decks FROM public.weekly_game_rounds WHERE league = $1 AND season_id = $2 AND week = $3',
      [league, state.seasonId, state.week]);
    const players = Object.values(storedRound.decks.byParticipant ?? {});
    const categories = league === 'groups' ? ['duels'] as const : ['male', 'female'] as const;
    const size = league === 'groups' ? 10 : 25;
    check(players.length === 2 && categories.every(category => {
      const first = new Set(players[0][category]?.flat().map(card => card.id));
      const second = new Set(players[1][category]?.flat().map(card => card.id));
      return first.size === size && second.size === size && [...second].every(id => !first.has(id));
    }), `${league} saves separate draws for the two accounts`);
  }
  await checkSeparateDraws('acting', match);

  const idolMatch = await openGame('idols', 'male');
  check((await playGame('idols', idolMatch, 'match')).status === 200, 'Idol Match saves on its own league');
  await openGame('idols', 'male', admin.data.token);
  await checkSeparateDraws('idols', idolMatch);
  check((await openGame('idols', 'male')).position === 1, 'Idol progress is restored after opening the other account');
  const idolRow = (await request('/idols')).data.rankings.male.find((row: { id: string }) => row.id === idolMatch.cards[0].id);
  check(idolRow.gamePoints === 25, 'Idol ranking gets exactly 25 Match points');
  let duel = await openGame('groups', 'duels');
  await openGame('groups', 'duels', admin.data.token);
  await checkSeparateDraws('groups', duel);
  const allGroups = new Set<string>();
  const chosenGroup = duel.cards[0].id;
  for (let index = 0; index < 5; index++) {
    check(duel.cards.length === 2 && duel.cards.every(card => card.detail.startsWith('Grupo') && !allGroups.has(card.id)),
      'Each duel offers two distinct groups with no repeats across the week');
    duel.cards.forEach(card => allGroups.add(card.id));
    const result = await playGame('groups', duel, 'duel');
    check(result.status === 200, 'Select one winner per duel');
    duel = result.data;
  }
  check(duel.cards.length === 0 && duel.position === 5 && (await playGame('groups', duel, 'duel', chosenGroup)).status === 409,
    'No sixth duel after the round ends');
  check((await openGame('groups', 'duels')).position === 5 &&
    (await openGame('groups', 'duels', admin.data.token)).position === 0, 'Duel progress persists independently for each account');
  const freshGamesStore = new LeagueStore();
  await freshGamesStore.initFromDatabase();
  check(freshGamesStore.getWeeklyGamePoints(duel.seasonId, 'groups').get(chosenGroup) === 25 &&
    freshGamesStore.getWeeklyGamePoints(idolMatch.seasonId, 'idols').get(idolMatch.cards[0].id) === 25,
    'Music game points survive a new store initialization');
  const gameStandings = freshGamesStore.computeCumulativeStandings();
  check([...gameStandings.maleStats, ...gameStandings.femaleStats].some(row => row.artist.id === chosenGroup && row.gamePoints === 25),
    'Duel points are included in the group standings');
  await freshGamesStore.close();
  const gameProtection = await pool.query("SELECT relrowsecurity FROM pg_class WHERE relname IN ('weekly_game_rounds','weekly_game_votes')");
  check(gameProtection.rows.length === 2 && gameProtection.rows.every(row => row.relrowsecurity), 'Weekly game data has RLS');
  const newGamesMigration = await readFile('db/migrations/020_duels_for_idols_and_acting.sql', 'utf8');
  await pool.query(newGamesMigration);
  await pool.query(newGamesMigration);
  // The temporary music season starts yesterday, even on later test runs.
  const doubleRoundDate = new Date(Math.max(Date.now(), Date.parse('2026-12-14T16:00:00Z')));
  const { weeklyGame } = await import('../services/weeklyGames');
  for (const league of ['acting-duels', 'idol-duels'] as const) {
    const account = member.data.user.id;
    const handle = (payload: unknown) => leagueStore.withActing(true, session =>
      weeklyGame(session, leagueStore, league, account, doubleRoundDate, payload));
    const round = (await handle({ category: 'duels' })).state;
    const winner = round.cards[0].id;
    const payload = { category: 'duels', decision: 'duel', week: round.week, seasonId: round.seasonId, position: 0, cardId: winner };
    const saved = await handle(payload);
    check(saved.vote?.points === 25 && (await handle({ category: 'duels' })).state.position === 1,
      `${league} records an award and restores progress from PostgreSQL`);
    const recorded = await pool.query('SELECT points FROM weekly_game_votes WHERE league=$1 AND card_id=$2', [league, winner]);
    check(recorded.rowCount === 1 && recorded.rows[0].points === 25, `${league} stores one 25-point vote`);
    if (league === 'acting-duels') {
      const ledger = await pool.query("SELECT awards FROM acting_entries WHERE kind='duels'");
      check(ledger.rowCount === 1 && ledger.rows[0].awards[0].id === winner && ledger.rows[0].awards[0].points === 25,
        'Acting duels award points in the Acting ledger');
    } else {
      const reader = new LeagueStore();
      await reader.initFromDatabase();
      try {
        check(reader.getWeeklyGamePoints(round.seasonId, 'idols').get(winner)! >= 25, 'Idol duel points reach the Idol ranking after restart');
      } finally { await reader.close(); }
    }
  }
  const bingoMigration = await readFile('db/migrations/021_wednesday_bingo.sql', 'utf8');
  await pool.query(bingoMigration);
  await pool.query(bingoMigration);
  check((await request('/bingo/acting', 'POST', {})).status === 401, 'Bingo requires authentication');
  const { wednesdayBingo } = await import('../services/bingo');
  const bingoDay = new Date(Math.max(Date.now(), Date.parse('2026-12-16T16:00:00Z')));
  const bingoPlayer = member.data.user.id;
  const openBingo = (account: string, payload = {}) => leagueStore.withActing(true, session =>
    wednesdayBingo(session, 'acting', account, bingoDay, payload));
  const [bingo, otherBingo] = await Promise.all([openBingo(bingoPlayer), openBingo(admin.data.user.id)]);
  check(bingo.cells.length === 9 && otherBingo.cells.every(cell => !bingo.cells.some(other => other.question === cell.question)),
    'Concurrent account openings receive separate bingo draws');
  // Fix the first two question types after testing the random draw.
  await pool.query('UPDATE bingo_boards SET questions[1]=0, questions[2]=109 WHERE league=$1 AND participant_id=$2 AND day=$3',
    ['acting', bingoPlayer, bingo.day]);
  const bingoPick = bingo.people![0].id;
  const { actingOverview, actingStatus, actingPeriods, overviewFromSnapshot, statusFromSnapshot } = await import('../services/actingLeague');
  const actingScore = () => leagueStore.withActing(false, async session =>
    (await actingOverview(session, bingoDay)).ranking.find(row => row.id === bingoPick)!.points);
  const beforeBingo = await actingScore();
  await openBingo(bingoPlayer, { day: bingo.day, cell: 0, personId: bingoPick });
  await openBingo(bingoPlayer, { day: bingo.day, cell: 0, personId: bingoPick });
  check((await openBingo(bingoPlayer)).cells[0].answer === bingoPick &&
    (await openBingo(admin.data.user.id)).cells[0].answer === null, 'Bingo restores saved choices privately');
  check(await actingScore() === beforeBingo + 50, 'Acting Bingo adds exactly 50 points after retry');
  const trio = bingo.people!.slice(1, 4).map(person => person.id);
  await openBingo(bingoPlayer, { day: bingo.day, cell: 1, personIds: trio });
  const awards = await leagueStore.withActing(false, session => session.bingoAwards('acting', bingo.day, bingo.day));
  check(trio.every(id => awards.some(row => row.id === id && row.points === 50)), 'All three acting winners score individually');
  const { isDeepStrictEqual } = await import('node:util');
  const { readActiveActing } = await import('../repositories/actingPersistence');
  const actingSnapshot = await readActiveActing(pool, {});
  check(isDeepStrictEqual(overviewFromSnapshot(actingSnapshot, bingoDay),
    await leagueStore.withActing(false, session => actingOverview(session, bingoDay))),
    'Single-query acting overview matches the full transaction including bingo and works');
  for (const participantId of [bingoPlayer, admin.data.user.id]) {
    const personal = await readActiveActing(pool, { participantId, since: actingPeriods(bingoDay).cutoff });
    check(isDeepStrictEqual(statusFromSnapshot(personal, participantId, undefined, bingoDay),
      await leagueStore.withActing(false, session => actingStatus(session, participantId, undefined, bingoDay))),
      'Single-query status matches the private transaction for each account');
  }
  await openBingo(bingoPlayer, { day: bingo.day, cell: 0, personId: bingo.people!.at(-1)!.id });
  check(await actingScore() === beforeBingo, 'Changing an Acting Bingo choice removes the previous award');
  const idolSeason = leagueStore.getActiveSeason()!;
  const idolBingo = (payload = {}) => leagueStore.withActing(true, session =>
    wednesdayBingo(session, 'idols', bingoPlayer, bingoDay, payload, day => leagueStore.idolBingoSeasonOn(day) === idolSeason.id));
  const idolBoard = await idolBingo();
  await pool.query('UPDATE bingo_boards SET questions[1]=0, questions[2]=90 WHERE league=$1 AND participant_id=$2 AND day=$3',
    ['idols', bingoPlayer, idolBoard.day]);
  const idolPick = idolBoard.people!.at(-1)!.id;
  const idolGamePoints = async (id: string) => leagueStore.getIdolGamePoints(idolSeason.id,
    await leagueStore.getIdolBingoAwards(idolSeason, idolBoard.day)).get(id) ?? 0;
  const beforeIdolBingo = await idolGamePoints(idolPick);
  await idolBingo({ day: idolBoard.day, cell: 0, personId: idolPick });
  check(await idolGamePoints(idolPick) === beforeIdolBingo + 50, 'Idol Bingo credits a participant beyond the initial picker page');
  await idolBingo({ day: idolBoard.day, cell: 0, personId: idolBoard.people![0].id });
  check(await idolGamePoints(idolPick) === beforeIdolBingo, 'Changing an Idol Bingo choice removes the previous award');
  const duo = idolBoard.people!.slice(1, 3).map(person => person.id);
  await idolBingo({ day: idolBoard.day, cell: 1, personIds: duo });
  check(await idolGamePoints(duo[0]) === 50 && await idolGamePoints(duo[1]) === 50, 'Both idols receive 50 bingo points');
  const bingoProtection = await pool.query("SELECT relrowsecurity FROM pg_class WHERE relname = 'bingo_boards'");
  check(bingoProtection.rows[0]?.relrowsecurity, 'Bingo boards have RLS enabled');

  const intakeMigration = await readFile('db/migrations/019_a2o_music_intake.sql', 'utf8');
  await pool.query(intakeMigration);
  await pool.query(intakeMigration);
  const originalFavorite = 'twice-nayeon';
  const { competitionDate, seasonId: openingSeason } = (await request('/idols/me', 'GET', undefined, actingAuth)).data;
  const originalBallot = { kind: 'favorites', category: 'all', idolIds: [originalFavorite], seasonId: openingSeason, competitionDate };
  check((await request('/idols/votes', 'POST', originalBallot, actingAuth)).status === 201, 'Normal idol opening is saved first');
  const intake = (await request('/idols/me', 'GET', undefined, actingAuth)).data.openingRounds[0];
  check(intake?.id === 'a2o-lite-soul' && intake.groups.length === 2 && intake.idolIds.length === 24,
    'Existing account can choose all new A2O groups and idols');
  const openingGame = { kind: 'opening-new', batch: intake.id, seasonId: openingSeason, competitionDate,
    idolIds: ['a2o-lite-young', 'a2o-soul-moon'], groupIds: [intake.groups[0].id] };
  check((await request('/idols/votes', 'POST', { ...openingGame, idolIds: [originalFavorite] }, actingAuth)).status === 400,
    'A supplementary opening cannot award a previous idol');
  const openingRaceResults = await Promise.all([request('/idols/votes', 'POST', openingGame, actingAuth),
    request('/idols/votes', 'POST', openingGame, actingAuth)]);
  check(openingRaceResults.map(result => result.status).sort().join() === '201,409', 'Opening batch saves once per account');
  const savedOpening = (await request('/idols/me', 'GET', undefined, actingAuth)).data;
  check(savedOpening.favorites.join() === originalFavorite && !savedOpening.openingRounds.length,
    'New favorites leave original favorites intact and close only their batch');
  check((await request('/idols/votes', 'POST', { ...originalBallot, idolIds: ['a2o-lite-young'] }, admin.data.token)).status === 201,
    'Second account can include A2O in the normal opening');
  const otherOpening = (await request('/idols/me', 'GET', undefined, admin.data.token)).data.openingRounds[0];
  check(otherOpening.idolIds.length === 23 && !otherOpening.idolIds.includes('a2o-lite-young'),
    'Supplementary ballot excludes anyone already awarded by the same account');
  check((await request('/idols/votes', 'POST', { ...openingGame, idolIds: [], groupIds: [] }, admin.data.token)).status === 201,
    'Second account can independently close the round with no picks');
  const afterOpening = (await request('/idols')).data.rankings;
  check(afterOpening.female.find((row: { id: string; favoritePoints: number }) => row.id === 'a2o-lite-young').favoritePoints === 10 &&
    afterOpening.male.find((row: { id: string; favoritePoints: number }) => row.id === 'a2o-soul-moon').favoritePoints === 5,
    'Committed opening points add once per account in the Idol ranking');
  const { maleStats: afterMale, femaleStats: afterFemale } = (await request('/league/overview')).data.standings;
  check([...afterMale, ...afterFemale].find(row => row.artist.id === intake.groups[0].id)?.openingPoints === 5,
    'The favorite group receives five points in the Music ranking');
  const a2oProfile = (await request('/profiles/artist/' + intake.groups[0].id)).data;
  check(a2oProfile.members.length === 9 && a2oProfile.description.includes('NEON'), 'A2O LITE profile lists its nine members and debut single');
  const a2oSoulProfile = (await request('/profiles/artist/' + intake.groups[1].id)).data;
  check(a2oSoulProfile.members.length === 15 && a2oSoulProfile.description.includes('SUPERSTAR'), 'A2O SOUL profile lists its fifteen members and first single');
  const ultimateMigration = await readFile('db/migrations/023_acting_ultimate.sql', 'utf8');
  await pool.query(ultimateMigration);
  await pool.query(ultimateMigration);
  const globalTop = { kind: 'ultimate', category: 'male', ids: ['kr-m-001', 'jp-m-001'] };
  const sameWeek = await Promise.all([1, 2].map(() => request('/acting', 'POST', globalTop, actingAuth)));
  check(sameWeek.map(r => r.status).sort().join() === '200,409', 'Only one simultaneous Ultimate vote is accepted');
  const privateStatus: ActingStatus = (await request('/acting/me', 'GET', undefined, actingAuth)).data;
  const globalKey = privateStatus.submitted.find(key => key.endsWith(':global:male'));
  check(globalKey && privateStatus.ballots[globalKey][1].points === 233, 'Global ballot and partial vote scale persist');
  const archiveId = actingCatalog.season.id;
  check((await request('/acting/season', 'POST', { name: 'Segunda temporada', expected: archiveId }, admin.data.token)).status === 200, 'Open independent acting season');
  const savedActing: ActingOverview = (await request('/acting?season=' + archiveId)).data;
  check(savedActing.season?.closedAt && (savedActing.ranking.find(entry => entry.id === 'kr-m-001')?.points ?? 0) >= 22, 'Acting archive preserves points');
  check(Object.hasOwn(savedActing, 'closingClimb'), 'Acting saves the gala comparison at closure');
  check((await request('/acting', 'POST', watched, actingAuth)).status === 409, 'Watch duplicate blocked across seasons');
  const actorProfileResponse = await request('/profiles/acting/kr-m-001');
  check(actorProfileResponse.status === 200 && actorProfileResponse.data.participations[0].history[0].id === archiveId,
    'Acting profile includes the closed season snapshot');


  const token=admin.data.token;
  const beforeHistory=(await request('/league/overview')).data.standings;
  const snapshot={success:true,scope:'lifetime',summary:{combined_streams:123456},records:[],
    accounts:[{ id:1, spotify_user_id:'internal-fixture-id', nombre_display:'Cuenta 1', necesita_reconexion:false, position:1 }]};
  await leagueStore.saveLifetime(snapshot);
  const history = (await request('/league/listening-history')).data.snapshot;
  check(history.summary.combined_streams===123456,'Lifetime snapshot API reads persisted data');
  check(history.accounts[0].nombre_display==='Cuenta 1' && !('spotify_user_id' in history.accounts[0]) &&
    !('id' in history.accounts[0]), 'Public listening history omits provider account identifiers');
  const historyReader=new LeagueStore();await historyReader.initFromDatabase();
  check((await historyReader.loadLifetime())?.snapshot.summary.combined_streams===123456,'Lifetime survives restart');await historyReader.close();
  check(JSON.stringify((await request('/league/overview')).data.standings)===JSON.stringify(beforeHistory),'Lifetime import does not change season points');
  check((await request('/admin/sync/history','POST',{},member.data.token)).status===403,'Lifetime sync requires admin');
  check((await request('/auth/login','POST',{username:'jackie',password:'incorrect'})).status===401,'Reject wrong password');
  check((await request('/admin/artists','POST',{},member.data.token)).status===403,'Participant cannot manage artists');
  const catalog=(await request('/league/artists')).data.artists;
  check(catalog.filter((artist: any) => artist.spotifyArtistId === '0CmvFWTX9zmMNCUi6fHtAx' &&
    artist.category === 'male' && artist.artistType === 'group').length === 1, 'THE BOYZ has one male group entry');
  check(catalog.filter((artist: any) => artist.spotifyArtistId === '7bmYpVgQub656uNTu6qGNQ' &&
    artist.category === 'female' && artist.artistType === 'soloist').length === 1, 'Hwasa has one female soloist entry');
  // The history assertions need artists eligible on both days, even when a new group joins today.
  const previousDay = new Date(`${today()}T12:00:00Z`);
  previousDay.setUTCDate(previousDay.getUTCDate() - 1);
  const priorDate = previousDay.toISOString().slice(0, 10);
  const selected = catalog.filter((a: { category: string; eligibilityEffectiveDate: string }) =>
    a.category === 'male' && a.eligibilityEffectiveDate <= priorDate).slice(0, 5);
  const ballot={category:'male',items:selected.map((a:any,i:number)=>({artistId:a.id,rankPosition:i+1}))};
  check((await request('/votes/ballot','PUT',ballot,token)).status===200,'Save real PostgreSQL ballot');
  check((await request('/votes/today','GET',undefined,token)).data.maleBallot.items.length===5,'Reload saved ballot');
  check((await request('/votes/ballot','PUT',{category:'male',items:[null,null,null,null,null]},token)).status===400,'Malformed ballot rejected');
  const second = new LeagueStore();await second.initFromDatabase();
  check(second.getBallot(admin.data.user.id,'male',today())?.items.length===5,'Ballot survives separate store initialization');
  const leader=second.computeCumulativeStandings().maleStats.find(s=>s.artist.id===selected[0].id);
  check(leader?.cumulativeVotePoints===50,'Vote points survive restart without streams');await second.close();
  globalThis.fetch = async (input:any,init?:any) => {
    if(String(input).startsWith('https://provider.invalid')) return new Response(JSON.stringify({success:true,date:today(),records:[{spotify_artist_id:selected[0].spotifyArtistId,artist_name:selected[0].displayName,competition_date:today(),account_1_streams:3,account_2_streams:1,combined_streams:4,image_url:'https://example.com/artist.jpg'}]}),{status:200});
    return realFetch(input,init);
  };
  const providerFetch = globalThis.fetch;
  let markProviderStarted!: () => void;
  let releaseProvider!: () => void;
  const providerStarted = new Promise<void>(resolve => { markProviderStarted = resolve; });
  const providerRelease = new Promise<void>(resolve => { releaseProvider = resolve; });
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith('https://provider.invalid')) {
      markProviderStarted();
      await providerRelease;
    }
    return providerFetch(input, init);
  };
  const blockedSync = request('/admin/sync/trigger','POST',{date:today()},token);
  await providerStarted;
  try {
    const overviewWhileSyncing = await realFetch(base+'/league/overview', {signal:AbortSignal.timeout(1500)});
    check(overviewWhileSyncing.ok, 'Rankings remain available while the external sync is waiting');
    await overviewWhileSyncing.body?.cancel();
  } finally {
    releaseProvider();
    globalThis.fetch = providerFetch;
  }
  check((await blockedSync).status===200,'Sync commits streams');
  check((await request('/admin/sync/trigger','POST',{date:today()},token)).status===200,'Repeated sync succeeds');
  check(Number((await pool.query('SELECT sum(combined_streams) n FROM daily_listening_stats')).rows[0].n)===4,'Sync does not duplicate streams');
  check((await pool.query('SELECT image_url FROM artists_catalog WHERE id=$1',[selected[0].id])).rows[0].image_url==='https://example.com/artist.jpg','Image persisted');
  const makeRecord=(date:string,streams:number)=>({spotifyArtistId:selected[0].spotifyArtistId,artistName:selected[0].displayName,competitionDate:date,account1Streams:streams,account2Streams:0,combinedStreams:streams,dataStatus:'available' as const});
  const imported=new Map([[priorDate,[makeRecord(priorDate,6)]],[today(),[makeRecord(today(),4)]]]);
  await leagueStore.saveListeningRange(priorDate,today(),imported);
  await leagueStore.saveListeningRange(priorDate,today(),imported);
  const importedStandings=(await request('/league/overview')).data.standings.maleStats.find((s:any)=>s.artist.id===selected[0].id);
  check(importedStandings.cumulativeStreams===10,'Year backfill is idempotent');
  check(importedStandings.cumulativeBonusPoints===5,'Historical bonus uses daily tiers (6 streams=3, 4 streams=2)');
  // Earlier random duels can also award the artist chosen for this ballot.
  const duelTotal = await pool.query(`SELECT COALESCE(sum(points),0)::int AS points FROM weekly_game_votes
    WHERE league='groups' AND season_id=$1 AND card_id=$2`, [duel.seasonId, selected[0].id]);
  check(importedStandings.cumulativePoints === 50 + 5 + duelTotal.rows[0].points,
    'Historical daily bonuses combine with votes and independently recorded duel points');
  const newArtist={displayName:'Test Artist',spotifyArtistId:'1234567890123456789012',category:'female',artistType:'soloist',musicScene:'jpop',originCountry:'JP'};
  check((await request('/admin/artists','POST',newArtist,token)).status===201,'Create artist with UUID');
  check((await request('/admin/artists','POST',newArtist,token)).status===409,'Duplicate artist rejected');
  check((await pool.query('SELECT count(*) n FROM artists_catalog WHERE spotify_artist_id=$1',[newArtist.spotifyArtistId])).rows[0].n==='1','Artist persisted');
  const season=(await request('/league/overview')).data.season;
  check((await request('/admin/seasons','POST',{name:'Duplicate'},token)).status===409,'Only one active season');
  check((await request(`/admin/seasons/${season.id}/close`,'POST',{confirmCode:'wrong'},token)).status===400,'Closure needs explicit code');
  const { SeasonService } = await import('../services/seasonService');
  const { PostgresPersistence } = await import('../repositories/postgresPersistence');
  const stats=leagueStore.computeCumulativeStandings();
  const proposed=new SeasonService().closeSeason(leagueStore.getActiveSeason()!, {seasonId:season.id,adminParticipantId:admin.data.user.id,adminDisplayName:'Marcos',maleStats:stats.maleStats,femaleStats:stats.femaleStats});
  const persistence=new PostgresPersistence(process.env.DATABASE_URL!);
  let rolledBack=false;
  try { await persistence.archiveSeason(proposed.archivedRecord,[...proposed.frozenResults,proposed.frozenResults[0]]); }
  catch { rolledBack=true; }
  finally { await persistence.close(); }
  check(rolledBack,'Invalid archive fails');
  check((await pool.query('SELECT status FROM seasons WHERE id=$1',[season.id])).rows[0].status==='active','Failed closure rolls back season status');
  check((await pool.query('SELECT count(*) n FROM season_results WHERE season_id=$1',[season.id])).rows[0].n==='0','Failed closure leaves no partial archive');
  const closed=await request(`/admin/seasons/${season.id}/close`,'POST',{confirmCode:'FREEZE_SEASON'},token);
  check(closed.status===200,'Close season transaction');
  check(closed.data.archivedRecord.totalVotesCast===5,'Archive vote count');
  check(closed.data.archivedRecord.totalStreamsLogged===10,'Archive stream count');
  check(Object.hasOwn(closed.data.archivedRecord, 'closingClimb'), 'Music saves the gala comparison at closure');
  const third = new LeagueStore();await third.initFromDatabase();
  check(third.archivedSeasons.get(season.id)?.totalStreamsLogged===10,'Archive survives restart');
  check(!third.getActiveSeason(),'Closed season remains closed');await third.close();
  check((await request(`/archive/seasons/${season.id}`)).data.archive.totalVotesCast===5,'Archive API restores snapshot');
  const outsideTop = proposed.frozenResults.find(result => result.finalRank > 10)!;
  const artistProfile = await request('/profiles/artist/' + outsideTop.artistId);
  const historicalResult = artistProfile.data.participations[0]?.history.find((row: {id: string}) => row.id === season.id);
  check(artistProfile.status === 200 && historicalResult?.points === outsideTop.finalPoints &&
    historicalResult.places.some((place: {rank: number}) => place.rank === outsideTop.finalRank),
  'Artist profile reads archived places outside the Top 10');

  check((await request('/votes/ballot','PUT',ballot,token)).status===403,'Cannot vote without active season');
  const nextDate=new Date(`${today()}T12:00:00Z`);nextDate.setUTCDate(nextDate.getUTCDate()+1);
  const created=await request('/admin/seasons','POST',{name:'Season 2',startDate:nextDate.toISOString().slice(0,10)},token);
  check(created.status===201,'Create next season');
  check((await request('/votes/ballot','PUT',ballot,token)).status===403,'Cannot vote before future season starts');
  check((await request('/league/overview')).data.standings.maleStats.every((s:any)=>s.cumulativePoints===0),'New season starts with zero points');
  const frozenCounts = (await pool.query(`SELECT
    (SELECT count(*) FROM season_results WHERE season_id = $1) AS archived,
    (SELECT count(*) + count(*) FILTER (WHERE group_type = 'mixed_group')
      FROM artists_catalog WHERE status = 'approved' AND is_eligible) AS expected`, [season.id])).rows[0];
  check(frozenCounts.archived === frozenCounts.expected, 'Frozen results include all artists and both categories for mixed groups');
  const frozenMixed = await pool.query(`SELECT a.display_name, sr.category, sr.final_points
    FROM season_results sr JOIN artists_catalog a ON a.id=sr.artist_id
    WHERE sr.season_id=$1 AND a.group_type='mixed_group'`, [season.id]);
  for (const name of ['KARD','ALLDAY PROJECT']) {
    const rows = frozenMixed.rows.filter(row=>row.display_name===name);
    check(rows.length===2 && rows[0].category!==rows[1].category && rows[0].final_points===rows[1].final_points,
      `${name} is archived for both categories with one shared total`);
  }
  const participantId = admin.data.user.id;
  await pool.query(`INSERT INTO periodic_submissions
    (season_id,participant_id,kind,period_key,submitted_date,selections)
    VALUES ($1,$2,'monthly_idols','2000-01','2000-01-01','{"male":[],"female":[]}')`, [season.id, participantId]);
  const periodicPersistence = new PostgresPersistence(process.env.DATABASE_URL!);
  try {
    await periodicPersistence.savePeriodicSubmission({
      seasonId:season.id, participantId, kind:'monthly_idols', periodKey:'2000-02',
      submittedDate:'2000-02-01', selections:{male:[],female:[]}, scoringVersion:2,
    });
    const ballots = await periodicPersistence.loadPeriodicSubmissions();
    check(ballots.find(b=>b.periodKey==='2000-01')?.scoringVersion===1,'Original periodic writes default to old scoring');
    check(ballots.find(b=>b.periodKey==='2000-02')?.scoringVersion===2,'New periodic scoring version survives reload');
    const roll = {participantId, seasonId:season.id, date:today(), face:4, selections:null, artistPoints:10, idolPoints:5};
    await periodicPersistence.saveDailyLuckRoll(roll);
    let duplicateRollRejected = false;
    try { await periodicPersistence.saveDailyLuckRoll(roll); }
    catch (error: any) { duplicateRollRejected = error.code === '23505'; }
    check(duplicateRollRejected, 'PostgreSQL enforces one roll per participant and date');
    const claim = {...roll, selections:{maleArtists:['a'],femaleArtists:['b'],maleIdols:['c','d'],femaleIdols:['e','f']}};
    check(await periodicPersistence.claimDailyLuckRoll(claim), 'PostgreSQL stores the first claim');
    check(!await periodicPersistence.claimDailyLuckRoll(claim), 'PostgreSQL rejects duplicate claims');
    const specialRoll = { participantId, seasonId: season.id, eventId: 'holiday:2026-12-24',
      date: '2026-12-24', face: 4, selections: null, points: 80 };
    check(await periodicPersistence.saveSpecialEvent(specialRoll), 'PostgreSQL stores the special roll');
    check(!await periodicPersistence.saveSpecialEvent(specialRoll), 'PostgreSQL rejects a duplicate special roll');
    check(await periodicPersistence.saveSpecialEvent({ ...specialRoll, selections: claim.selections }), 'Winner claims the special roll');
    check(!await periodicPersistence.saveSpecialEvent({ ...specialRoll, selections: claim.selections }), 'Special roll cannot be claimed twice');
    await pool.query("INSERT INTO special_event_birthdays VALUES ($1, DATE '2000-02-20')", [participantId]);
    const events = await periodicPersistence.loadSpecialEvents();
    check(events?.birthdays[participantId] === '2000-02-20' &&
      events.entries[0].selections?.maleArtists[0] === 'a', 'Special selections and birthday settings can be reloaded');
    const rolls = await periodicPersistence.loadDailyLuckRolls();
    check(rolls?.[0]?.selections?.femaleIdols.join(',') === 'e,f', 'Daily luck selection survives reload');
  } finally {
    await periodicPersistence.close();
  }
  for (const name of ['025_soloist_intake.sql', '026_scoped_ballots_and_soloists.sql']) {
    const sql = await readFile(`db/migrations/${name}`, 'utf8');
    await pool.query(sql);
    await pool.query(sql);
  }
  const scopedPersistence = new PostgresPersistence(process.env.DATABASE_URL!);
  try {
    const existing = (await scopedPersistence.loadBallots(second.getActiveSeason()!.id))
      .find(b => b.participantId === admin.data.user.id && b.competitionDate === today() && b.category === 'male')!;
    for (const scope of ['group', 'soloist'] as const) await scopedPersistence.saveBallot({ ...existing, scope });
    const restored = (await scopedPersistence.loadBallots(existing.seasonId))
      .filter(b => b.participantId === existing.participantId && b.competitionDate === today() && b.category === 'male');
    check(['all', 'group', 'soloist'].every(scope => restored.some(b => b.scope === scope)),
      'Three daily ballot scopes persist without overwriting the original ballot');
    check((await pool.query("SELECT count(*)::int AS n FROM artists_catalog WHERE spotify_artist_id='6nWKAdMv1BDq1zHfZzkdbR'")).rows[0].n === 1,
      'Soloist migration is idempotent');
  } finally { await scopedPersistence.close(); }
  console.log(`PostgreSQL lifecycle: ${checks} checks passed.`);
} finally {
  globalThis.fetch=realFetch;
  await new Promise<void>(resolve=>server.close(()=>resolve()));
  await leagueStore.close();await pool.end();
}
