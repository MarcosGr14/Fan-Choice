import { repriceDailyPresence, type MusicEngagement } from '../types/musicEngagement';
import { createActingDemo, readActingSession, type ActingRead, type ActingSession } from './actingPersistence';
import { matchesArtistCategory } from '../types/artistCategory';
import { gameLeagues, isActingGame, type GameScore } from '../types/weeklyGames';
import type { DailyLuckRoll } from '../types/dailyLuck';
import { sumLuckPoints } from '../services/dailyLuck';
import { catalogCelebrations, eventDay, eventEntryPoints } from '../services/specialEvents';
import type { SpecialEventEntry } from '../types/specialEvents';
import { intakeGroups } from '../data/musicIntake';
import { soloIntake } from '../data/musicSoloIntake';
import { today } from '../services/dates';
import { musicOpeningAward, type IdolSubmission, type PeriodicSubmission } from '../types/idols';
import { periodicPoints } from '../services/periodicVoting';
import { bingoFrom, bingoSeasonOn, type BingoAward } from '../types/bingo';
// ==============================================================================
// K-POP / J-POP RANKINGS LEAGUE: PERSISTENT STATE REPOSITORY STORE
// ==============================================================================

import {
  Artist,
  Season,
  Participant,
  DailyBallot,
  DailyArtistListeningRecord,
  ArtistDailyScore,
  ArtistCumulativeStats,
  ArchivedSeasonRecord,
  Category,
  BallotScope,
  SyncStatus,
  SeasonFrozenResult,
} from '../types';
import {
  INITIAL_PARTICIPANTS,
  INITIAL_ARTISTS,
  ACTIVE_SEASON,
  SAMPLE_HISTORICAL_SEASON,
  INITIAL_BALLOTS,
  MALE_AVATAR_IMG,
  FEMALE_AVATAR_IMG,
} from '../data/mockData';
import {
  computeDailyScores,
  rankLadder,
  determineAbsoluteChampion,
} from '../engine/scoringEngine';
import { CONFIG } from '../config';
import { hashPassword } from '../services/passwordHash';
import { PostgresPersistence } from './postgresPersistence';

// Public views may lag changes from another server by up to two minutes.
const PUBLIC_SNAPSHOT_TTL_MS = 120_000;
const ballotKey = (participant: string, category: Category, date: string, scope: BallotScope = 'all') =>
  `${participant}-${category}-${date}${scope === 'all' ? '' : '-' + scope}`;

export class LeagueStore {
  public idolSubmissions: IdolSubmission[] = [];
  public periodicSubmissions: PeriodicSubmission[] = [];
  private musicEngagement: MusicEngagement[] = [];
  private weeklyGameAwards: GameScore[] = [];
  public dailyLuckRolls: DailyLuckRoll[] = [];
  public dailyLuckAvailable = true;
  public specialEventsStartsAt: string | null = new Date().toISOString();
  public specialEventBirthdays: Record<string, string> = {};
  public specialEventEntries: SpecialEventEntry[] = [];
  public participants: Map<string, Participant & { passwordHash: string }> = new Map();
  public artists: Map<string, Artist> = new Map();
  public seasons: Map<string, Season> = new Map();
  public activeSeasonId: string = ACTIVE_SEASON.id;
  public ballots: Map<string, DailyBallot> = new Map(); // key: `${participantId}-${category}-${date}`
  public dailyListening: Map<string, DailyArtistListeningRecord[]> = new Map(); // key: date
  public dailyScores: Map<string, Map<string, ArtistDailyScore>> = new Map(); // date -> (artistId -> score)
  public archivedSeasons: Map<string, ArchivedSeasonRecord> = new Map();
  public lastSyncInfo = {
    timestamp: new Date().toISOString(),
    isMock: true,
    status: 'success' as SyncStatus,
    totalRecords: 24,
  };

  // null = modo demo (todo en memoria, con los datos de mockData.ts)
  private persistence: PostgresPersistence | null = null;

  private actingDemo = createActingDemo();
  private actingQueue: Promise<unknown> = Promise.resolve();

  async artistProfileHistory(artistId: string) {
    if (this.persistence) return this.persistence.artistProfileHistory(artistId);
    return [...this.archivedSeasons.values()].sort((a, b) => b.season.startDate.localeCompare(a.season.startDate))
      .flatMap(({ season, maleTop10, femaleTop10 }) => (['male', 'female'] as const).flatMap(category => {
        const row = (category === 'male' ? maleTop10 : femaleTop10).find(item => item.artist.id === artistId);
        return row ? [{ seasonId: season.id, name: season.name, category,
          rank: row.currentRank, points: row.cumulativePoints }] : [];
      }));
  }

  async readActing(options: ActingRead, seasonId?: string) {
    if (this.persistence && !seasonId) {
      try {
        return await this.persistence.readActiveActing(options);
      } catch (error) {
        // Older installations may still lack the participant or bingo tables.
        if ((error as { code?: string })?.code !== '42P01') throw error;
      }
    }
    return this.withActing(false, session => readActingSession(session, options, seasonId));
  }

  async journeyGames(participant: string, league: 'acting' | 'idols', week: string, day: string, now: Date) {
    const music = this.getActiveSeason()?.id ?? null;
    if (this.persistence) return this.persistence.journeyGames(participant, league, music, week, day);
    const season = league === 'acting' ? await this.actingDemo.activeSeasonId(now) : music;
    const votes = (await Promise.all(gameLeagues.filter(id => isActingGame(id) === (league === 'acting'))
      .map(id => this.actingDemo.gameVotes(id, season ?? '', week, participant)))).flat();
    const board = (await this.actingDemo.bingoBoards(league, day)).find(row => row.participantId === participant);
    return { votes, board };
  }

  withActing<T>(write: boolean, work: (session: ActingSession) => Promise<T>) {
    if (this.persistence) return this.persistence.withActing(write, work);
    if (CONFIG.DATABASE_URL) return Promise.reject(Object.assign(new Error('Database unavailable'), { code: 'ACTING_PENDING' }));
    const result = this.actingQueue.then(() => work(this.actingDemo));
    this.actingQueue = result.catch(() => undefined);
    return result;
  }

  constructor() {
    this.seedInitialState();
  }

  private seedInitialState() {
    // Participants: Alex (admin), Sam (participant)
    // Password for both in dev/demo is 'LeaguePass2026!' (guardada con hash, no en texto plano)
    const demoPasswordHash = hashPassword('LeaguePass2026!');
    for (const p of INITIAL_PARTICIPANTS) {
      this.participants.set(p.username, {
        ...p,
        passwordHash: demoPasswordHash,
      });
    }

    // Curated catalog
    for (const a of INITIAL_ARTISTS) {
      this.artists.set(a.id, a);
    }

    for (const group of intakeGroups) {
      this.artists.set(group.id, {
        id: group.id, spotifyArtistId: group.spotifyId, displayName: group.name, searchNormalizedName: group.name.toLowerCase(),
        imageUrl: `/images/groups/${group.id}.webp`, category: group.category, artistType: 'group',
        groupType: group.category === 'female' ? 'girl_group' : 'boy_group', musicScene: 'kpop', originCountry: 'KR',
        status: 'approved', isEligible: true, eligibilityEffectiveDate: today(),
      });
    }
    for (const solo of soloIntake) {
      this.artists.set(solo.id, { id: solo.id, spotifyArtistId: solo.spotifyId, displayName: solo.name,
        searchNormalizedName: solo.name.toLowerCase(), imageUrl: `/images/solos/${solo.id}.webp`,
        category: solo.category, artistType: 'soloist', musicScene: solo.scene, originCountry: solo.country,
        status: 'approved', isEligible: true, eligibilityEffectiveDate: today() });
    }

    // Seasons
    this.seasons.set(ACTIVE_SEASON.id, { ...ACTIVE_SEASON });
    this.archivedSeasons.set(SAMPLE_HISTORICAL_SEASON.season.id, { ...SAMPLE_HISTORICAL_SEASON });

    // Initial ballots
    for (const b of INITIAL_BALLOTS) {
      const key = ballotKey(b.participantId, b.category, b.competitionDate, b.scope);
      this.ballots.set(key, { ...b });
    }
  }

  // --- PERSISTENCIA (POSTGRES / SUPABASE) ---

  isPersistent(): boolean {
    return this.persistence !== null;
  }

  /**
   * Si hay DATABASE_URL, reemplaza los datos de ejemplo por los de la base de datos
   * (participantes, artistas, temporadas, votos y streams) y, a partir de ahí,
   * guarda los cambios en ella. Sin DATABASE_URL no hace nada (modo demo).
   * Debe llamarse una vez, antes de que el servidor empiece a escuchar.
   */
  async initFromDatabase(): Promise<void> {
    if (!CONFIG.DATABASE_URL) {
      console.log('[LeagueStore] Sin DATABASE_URL: usando datos de ejemplo en memoria (modo demo).');
      return;
    }
    if (CONFIG.JWT_SECRET_IS_DEFAULT) {
      throw new Error(
        'Con base de datos real hace falta un JWT_SECRET propio en el .env (el valor por defecto está en el código y permitiría falsificar tokens).'
      );
    }

    const persistence = this.persistence || new PostgresPersistence(CONFIG.DATABASE_URL);
    try {
      const seasons = await persistence.loadSeasons();
      const activeSeason = seasons.find((s) => s.status === 'active');
      const [participants, artists, listening, lastSync, archives,
        idolSubmissions, periodicSubmissions, dailyLuck, specialEvents, gameAwards, openingSubmissions, musicEngagement] = await Promise.all([
        persistence.loadParticipants(),
        persistence.loadArtists(),
        activeSeason ? this.loadSeasonListening(persistence, activeSeason.startDate) : Promise.resolve(new Map<string, DailyArtistListeningRecord[]>()),
        persistence.loadLastSync(),
        persistence.loadArchives(),
        persistence.loadIdolSubmissions(),
        persistence.loadPeriodicSubmissions(),
        persistence.loadDailyLuckRolls(),
        persistence.loadSpecialEvents(),
        persistence.loadWeeklyGameAwards(),
        persistence.loadMusicOpeningSubmissions(),
        activeSeason ? persistence.withActing(false, session=>session.musicEntries(activeSeason.id)) : Promise.resolve([]),
      ]);
      const ballots = activeSeason ? await persistence.loadBallots(activeSeason.id) : [];
      const day = today();
      let currentMusicEngagement = musicEngagement;
      if (activeSeason && musicEngagement.some(entry => repriceDailyPresence(entry, day))) {
        currentMusicEngagement = await persistence.withActing(true, async session => {
          const entries = await session.musicEntries(activeSeason.id);
          for (let i = 0; i < entries.length; i++) {
            const updated = repriceDailyPresence(entries[i], day);
            if (updated) {
              await session.saveMusicEntry(updated);
              entries[i] = updated;
            }
          }
          return entries;
        });
      }

      // Publish the refreshed snapshot without yielding to another request.
      this.idolSubmissions = [...idolSubmissions, ...openingSubmissions];
      this.periodicSubmissions = periodicSubmissions;
      this.weeklyGameAwards = gameAwards;
      this.dailyLuckAvailable = dailyLuck !== null;
      this.dailyLuckRolls = dailyLuck ?? [];
      this.specialEventsStartsAt = specialEvents?.startsAt ?? null;
      this.specialEventBirthdays = specialEvents?.birthdays ?? {};
      this.specialEventEntries = specialEvents?.entries ?? [];

      // Reemplazar por completo el estado de ejemplo
      this.participants.clear();
      this.artists.clear();
      this.seasons.clear();
      this.ballots.clear();
      this.dailyListening.clear();
      this.dailyScores.clear();
      this.archivedSeasons.clear();
      for (const archive of archives) this.archivedSeasons.set(archive.season.id, archive);

      for (const p of participants) this.participants.set(p.username, p);
      for (const a of artists) {
        this.artists.set(a.id, { ...a, imageUrl: a.imageUrl || '' });
      }
      for (const s of seasons) this.seasons.set(s.id, s);
      this.activeSeasonId = activeSeason ? activeSeason.id : '';
      for (const b of ballots) {
        this.ballots.set(ballotKey(b.participantId, b.category, b.competitionDate, b.scope), b);
      }
      const scoringDates = new Set([...listening.keys(), ...ballots.map((b) => b.competitionDate)]);
      for (const date of scoringDates) {
        this.applyListeningRecords(date, listening.get(date) || []);
      }

      this.lastSyncInfo = {
        timestamp: lastSync ? lastSync.timestamp : new Date().toISOString(),
        isMock: CONFIG.USE_MOCK_LISTENING_DATA,
        status: lastSync ? lastSync.status : 'partial',
        totalRecords: lastSync ? lastSync.totalRecords : 0,
      };

      this.musicEngagement = currentMusicEngagement;
      this.persistence = persistence;
      if (!this.initialized) console.log(
        `[LeagueStore] Cargado desde Postgres: ${participants.length} participantes, ${artists.length} artistas, ` +
          `${seasons.length} temporadas, ${ballots.length} papeletas, ${listening.size} días con streams.`
      );
      if (!activeSeason && !this.initialized) {
        console.warn('[LeagueStore] AVISO: no hay ninguna temporada activa en la base de datos.');
      }
      this.initialized = true;
      this.publicSnapshotRefreshAt = Date.now() + PUBLIC_SNAPSHOT_TTL_MS;
    } catch (err) {
      if (!this.persistence) await persistence.close().catch(() => undefined);
      throw err;
    }
  }

  // Older listening days are normally stable. Recheck them periodically to
  // pick up corrections made by another instance or directly in the database.
  private listeningHistoryCache: {
    key: string; cutoff: string; loadedAt: number; rows: Map<string, DailyArtistListeningRecord[]>;
  } | null = null;

  private async loadSeasonListening(persistence: PostgresPersistence, start: string) {
    const recent = new Date(today() + 'T12:00:00Z');
    recent.setUTCDate(recent.getUTCDate() - 2);
    const cutoff = recent.toISOString().slice(0, 10);
    if (cutoff <= start) return persistence.loadListeningByDate(start);
    const key = start + ':' + cutoff;
    const cached = this.listeningHistoryCache;
    const [history, latest] = await Promise.all([
      cached?.key === key && Date.now() - cached.loadedAt < 300_000
        ? Promise.resolve(cached.rows)
        : persistence.loadListeningByDate(start, cutoff),
      persistence.loadListeningByDate(cutoff),
    ]);
    if (!cached || cached.key !== key || history !== cached.rows) {
      this.listeningHistoryCache = { key, cutoff, loadedAt: Date.now(), rows: history };
    }
    return new Map([...history, ...latest]);
  }

  private invalidateListeningHistory(from: string) {
    if (this.listeningHistoryCache && from < this.listeningHistoryCache.cutoff) this.listeningHistoryCache = null;
  }

  private initialized = false;
  private publicSnapshotRefreshAt = 0;
  private publicSnapshotRefresh: Promise<void> | null = null;

  refreshPublicSnapshotIfDue() {
    if (!this.persistence || this.publicSnapshotRefresh || Date.now() < this.publicSnapshotRefreshAt) return;
    this.publicSnapshotRefreshAt = Date.now() + PUBLIC_SNAPSHOT_TTL_MS;
    // Public reads can serve the last committed state during a provider sync.
    this.publicSnapshotRefresh = this.withFreshState(async () => undefined)
      .catch(() => { console.error('[LeagueStore] No se pudo actualizar la vista pública.'); })
      .finally(() => { this.publicSnapshotRefresh = null; });
  }

  private workQueue: Promise<unknown> = Promise.resolve();

  async withFreshState<T>(work: () => Promise<T>): Promise<T> {
    const run = this.workQueue.then(async () => {
      if (!this.persistence) return work();
      return this.persistence.withLock(async () => {
        await this.initFromDatabase();
        return work();
      });
    });
    this.workQueue = run.catch(() => undefined);
    return run;
  }

  async saveIdolSubmission(submission: IdolSubmission) {
    if (this.persistence) await this.persistence.saveIdolSubmission(submission);
    this.idolSubmissions.push(submission);
  }

  async savePeriodicSubmission(submission: PeriodicSubmission) {
    if (this.persistence) await this.persistence.savePeriodicSubmission(submission);
    this.periodicSubmissions.push(submission);
  }

  async saveDailyLuckRoll(roll: DailyLuckRoll): Promise<void> {
    if (this.persistence) await this.persistence.saveDailyLuckRoll(roll);
    this.dailyLuckRolls.push(roll);
  }

  getMusicEngagement(seasonId: string, through?: string) {
    return this.musicEngagement.filter(row=>row.seasonId===seasonId && (!through || row.day<=through));
  }

  async saveMusicEngagement(entry: MusicEngagement) {
    const rows = await this.withActing(true, async session=>{
      await session.saveMusicEntry(entry);
      return session.musicEntries(entry.seasonId);
    });
    this.musicEngagement = [...this.musicEngagement.filter(row=>row.seasonId!==entry.seasonId), ...rows];
  }

  musicEngagementPoints(seasonId: string, target: 'artist' | 'idol', through?: string) {
    const totals = new Map<string,number>();
    for (const row of this.getMusicEngagement(seasonId,through)) for (const award of row.awards) {
      if (award.target===target) totals.set(award.id,(totals.get(award.id)??0)+award.points);
    }
    return totals;
  }

  addWeeklyGameAward({ league, seasonId, day, cardId, points }: GameScore) {
    if (!isActingGame(league) && points) this.weeklyGameAwards.push({ league, seasonId, day, cardId, points });
  }

  getWeeklyGamePoints(seasonId: string, league: 'groups' | 'idols', through?: string) {
    const totals = new Map<string, number>();
    for (const award of this.weeklyGameAwards) {
      const sourceLeague = award.league === 'idol-duels' ? 'idols' : award.league;
      if (sourceLeague !== league || award.seasonId !== seasonId || (through && award.day > through)) continue;
      totals.set(award.cardId, (totals.get(award.cardId) ?? 0) + award.points);
    }
    return totals;
  }

  idolBingoSeasonOn(day: string) {
    return bingoSeasonOn(day, this.getAllSeasons().filter(season => season.status !== 'draft')
      .map(season => ({ ...season, startedAt: season.startDate + 'T00:00:00-05:00' })));
  }

  async getIdolBingoAwards(season: Season, through = today()): Promise<BingoAward[]> {
    const awards = await this.withActing(false, session => session.bingoAwards('idols', bingoFrom(season.startDate), through));
    return awards.filter(award => this.idolBingoSeasonOn(award.day) === season.id);
  }

  getIdolGamePoints(seasonId: string, bingo: BingoAward[], through?: string) {
    const points = this.getWeeklyGamePoints(seasonId, 'idols', through);
    for (const award of bingo) {
      if (!through || award.day <= through) points.set(award.id, (points.get(award.id) ?? 0) + award.points);
    }
    return points;
  }

  async saveSpecialEvent(entry: SpecialEventEntry): Promise<boolean> {
    const existing = this.specialEventEntries.findIndex(row =>
      row.eventId === entry.eventId && row.participantId === entry.participantId);
    if (existing >= 0) {
      const row = this.specialEventEntries[existing];
      if (row.face === null || row.face < 4 || row.selections || !entry.selections ||
          row.face !== entry.face || row.seasonId !== entry.seasonId || row.points !== entry.points) return false;
    }
    if (this.persistence && !await this.persistence.saveSpecialEvent(entry)) return false;
    if (existing < 0) this.specialEventEntries.push(entry);
    else this.specialEventEntries[existing] = entry;
    return true;
  }

  getEventPoints(season: Season | undefined, kind: 'artist' | 'idol', now = new Date(), through?: string) {
    if (!season) return new Map<string, number>();
    const points = eventEntryPoints(this.specialEventEntries, season.id, kind, through ?? eventDay(now));
    for (const event of catalogCelebrations(this.getAllArtists(), season, this.specialEventsStartsAt, now, through)) {
      if (event.kind === kind) points.set(event.targetId, (points.get(event.targetId) ?? 0) + event.points);
    }
    return points;
  }

  async claimDailyLuckRoll(roll: DailyLuckRoll): Promise<boolean> {
    const index = this.dailyLuckRolls.findIndex(item => item.participantId === roll.participantId &&
      item.seasonId === roll.seasonId && item.date === roll.date && item.face >= 4 && !item.selections);
    if (index < 0 || (this.persistence && !await this.persistence.claimDailyLuckRoll(roll))) return false;
    this.dailyLuckRolls[index] = roll;
    return true;
  }

  async createSeasonPersisted(season: Season) {
    if (this.persistence) await this.persistence.createSeason(season);
    this.seasons.set(season.id, season);
    this.activeSeasonId = season.id;
    this.ballots.clear();
    for (const [date, records] of this.dailyListening) this.applyListeningRecords(date, records);
  }

  async addArtistPersisted(artist: Artist) {
    if (this.persistence) await this.persistence.addArtist(artist);
    this.addArtist(artist);
    for (const [date, records] of this.dailyListening) this.applyListeningRecords(date, records);
  }

  async archiveSeasonPersisted(record: ArchivedSeasonRecord, results: SeasonFrozenResult[]) {
    if (this.persistence) await this.persistence.archiveSeason(record, results);
    this.seasons.set(record.season.id, record.season);
    this.archivedSeasons.set(record.season.id, record);
    this.activeSeasonId = '';
  }

  async saveListeningRange(from: string, to: string, byDate: Map<string,DailyArtistListeningRecord[]>) {
    const rows: any[]=[];
    for(const [date,records] of byDate) {
      const scores=computeDailyScores(this.getAllArtists(),this.getAllBallotsForDate(date),records,date);
      for(const record of records) {
        const artist=this.getArtistBySpotifyId(record.spotifyArtistId);
        if (!artist || !artist.isEligible || artist.status!=='approved') continue;
        rows.push({artist_id:artist.id,competition_date:date,account_1_streams:record.account1Streams,account_2_streams:record.account2Streams,combined_streams:record.combinedStreams,bonus:scores.get(artist.id)?.listeningBonus || 0,image_url:record.imageUrl || null});
      }
    }
    if(this.persistence) await this.persistence.saveListeningRange(from,to,rows,[...byDate.keys()]);
    this.invalidateListeningHistory(from);
    for(const [date,records] of byDate) this.applyListeningRecords(date,records);
    return rows.length;
  }

  private lifetimeSnapshot: Awaited<ReturnType<PostgresPersistence['loadLifetime']>> = null;
  private lifetimeReadAt = 0;
  private lifetimeRead: ReturnType<PostgresPersistence['loadLifetime']> | null = null;
  async loadLifetime() {
    if (!this.persistence || Date.now() - this.lifetimeReadAt < PUBLIC_SNAPSHOT_TTL_MS) return this.lifetimeSnapshot;
    if (!this.lifetimeRead) {
      this.lifetimeRead = this.persistence.loadLifetime().then(snapshot => {
        this.lifetimeSnapshot = snapshot;
        this.lifetimeReadAt = Date.now();
        return snapshot;
      }).finally(() => { this.lifetimeRead = null; });
    }
    return this.lifetimeRead;
  }
  async saveLifetime(snapshot: unknown) {
    if (this.persistence) await this.persistence.saveLifetime(snapshot);
    this.lifetimeSnapshot = {snapshot, fetchedAt: new Date().toISOString()};
    this.lifetimeReadAt = Date.now();
  }

  async successfulSyncDates(): Promise<Set<string>> {
    return this.persistence ? this.persistence.loadSuccessfulSyncDates() : new Set(this.dailyListening.keys());
  }

  async close(): Promise<void> {
    if (this.persistence) {
      await this.persistence.close();
      this.persistence = null;
    }
  }

  /** Registra una ejecución de sincronización (no interrumpe nada si falla). */
  async logSyncRun(run: {
    targetDate: string;
    providerName: string;
    status: SyncStatus;
    recordsProcessed: number;
    errorMessage?: string;
    durationMs: number;
  }): Promise<void> {
    if (!this.persistence) return;
    try {
      await this.persistence.logSyncRun(run);
    } catch (err: any) {
      console.error('[LeagueStore] No se pudo registrar la ejecución en sync_runs:', err.message);
    }
  }

  // --- PARTICIPANTS ---
  getParticipantByUsername(username: string) {
    return this.participants.get(username.toLowerCase());
  }

  getParticipantById(id: string) {
    for (const p of this.participants.values()) {
      if (p.id === id) return p;
    }
    return undefined;
  }

  // --- SEASONS ---
  getActiveSeason(): Season | undefined {
    for (const s of this.seasons.values()) {
      if (s.status === 'active') return s;
    }
    return undefined;
  }

  getAllSeasons(): Season[] {
    return Array.from(this.seasons.values());
  }

  // --- ARTISTS ---
  getAllArtists(): Artist[] {
    return Array.from(this.artists.values());
  }

  getArtistById(id: string): Artist | undefined {
    return this.artists.get(id);
  }

  getArtistBySpotifyId(spotifyArtistId: string): Artist | undefined {
    for (const a of this.artists.values()) {
      if (a.spotifyArtistId === spotifyArtistId) return a;
    }
    return undefined;
  }

  addArtist(artist: Artist) {
    this.artists.set(artist.id, artist);
  }

  // --- BALLOTS ---
  getBallot(participantId: string, category: Category, competitionDate: string, scope: BallotScope = 'all'): DailyBallot | undefined {
    return this.ballots.get(ballotKey(participantId, category, competitionDate, scope));
  }

  async saveBallot(ballot: DailyBallot) {
    if (this.persistence) await this.persistence.saveBallot(ballot);
    const key = ballotKey(ballot.participantId, ballot.category, ballot.competitionDate, ballot.scope);
    this.ballots.set(key, ballot);
    this.applyListeningRecords(ballot.competitionDate, this.getListeningRecords(ballot.competitionDate));
  }

  getAllBallotsForDate(competitionDate: string): DailyBallot[] {
    const list: DailyBallot[] = [];
    for (const b of this.ballots.values()) {
      if (b.competitionDate === competitionDate) {
        list.push(b);
      }
    }
    return list;
  }

  // --- LISTENING RECORDS & SCORING ---

  /** Guarda en memoria y recalcula los puntajes del día (idempotente). */
  private applyListeningRecords(
    competitionDate: string,
    records: DailyArtistListeningRecord[]
  ): Map<string, ArtistDailyScore> {
    this.dailyListening.set(competitionDate, records);

    const allArtists = this.getAllArtists();
    const ballots = this.getAllBallotsForDate(competitionDate);
    const scores = computeDailyScores(allArtists, ballots, records, competitionDate);
    this.dailyScores.set(competitionDate, scores);
    return scores;
  }

  /** Versión síncrona: guarda en memoria y deja la escritura a Postgres en segundo plano. */
  saveListeningRecords(competitionDate: string, records: DailyArtistListeningRecord[]) {
    this.invalidateListeningHistory(competitionDate);
    const scores = this.applyListeningRecords(competitionDate, records);

    if (this.persistence) {
      this.persistence
        .saveListeningStats(competitionDate, records, scores, (id) => this.getArtistBySpotifyId(id))
        .catch((err: any) => {
          console.error(`[LeagueStore] No se pudieron guardar los streams de ${competitionDate} en Postgres:`, err.message);
        });
    }
  }

  /**
   * Versión para la sincronización: espera a que Postgres confirme el guardado y
   * lanza error si falla, para que la sincronización se reporte como fallida.
   */
  async saveListeningRecordsPersisted(
    competitionDate: string,
    records: DailyArtistListeningRecord[]
  ): Promise<{ saved: number; ignored: number }> {
    const scores = computeDailyScores(this.getAllArtists(), this.getAllBallotsForDate(competitionDate), records, competitionDate);
    const result = this.persistence
      ? await this.persistence.saveListeningStats(competitionDate, records, scores, (id) => this.getArtistBySpotifyId(id))
      : { saved: records.length, ignored: 0 };
    this.invalidateListeningHistory(competitionDate);
    for (const record of records) {
      const artist = this.getArtistBySpotifyId(record.spotifyArtistId);
      if (artist && record.imageUrl) artist.imageUrl = record.imageUrl;
    }
    this.applyListeningRecords(competitionDate, records);
    return result;
  }

  getListeningRecords(competitionDate: string): DailyArtistListeningRecord[] {
    return this.dailyListening.get(competitionDate) || [];
  }

  // --- LEAGUE STANDINGS CALCULATION ---
  computeCumulativeStandings(targetDate?: string, now = new Date()): {
    maleStats: ArtistCumulativeStats[];
    femaleStats: ArtistCumulativeStats[];
    absoluteChampion: ArtistCumulativeStats | null;
  } {
    const allArtists = this.getAllArtists();
    const activeSeason = this.getActiveSeason();
    const endDate = targetDate || new Intl.DateTimeFormat('en-CA', {
      timeZone: CONFIG.LEAGUE_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(now);

    const statsMap = new Map<string, ArtistCumulativeStats>();

    // Initialize stats
    for (const artist of allArtists) {
      if (!artist.isEligible || artist.status !== 'approved') continue;
      statsMap.set(artist.id, {
        artist,
        cumulativePoints: 0,
        cumulativeVotePoints: 0,
        cumulativeBonusPoints: 0,
        cumulativeStreams: 0,
        daysWithPoints: 0,
        firstPlaceVotesCount: 0,
        todayPoints: 0,
        todayVotePoints: 0,
        todayListeningBonus: 0,
        todayStreams: 0,
        currentRank: 0,
        previousRank: 0,
        rankDelta: 0,
        isNewEntry: false,
      });
    }

    // Accumulate across all days up to targetDate
    for (const [date, scoresForDate] of this.dailyScores.entries()) {
      if (!activeSeason || date < activeSeason.startDate || date > endDate) continue;

      const isToday = date === endDate;

      for (const [artistId, score] of scoresForDate.entries()) {
        const stats = statsMap.get(artistId);
        if (!stats) continue;

        stats.cumulativePoints += score.totalDailyPoints;
        stats.cumulativeVotePoints += score.votePoints;
        stats.cumulativeBonusPoints += score.listeningBonus;
        stats.cumulativeStreams += score.dailyStreams;

        if (score.totalDailyPoints > 0) {
          stats.daysWithPoints += 1;
        }

        if (isToday) {
          stats.todayPoints = score.totalDailyPoints;
          stats.todayVotePoints = score.votePoints;
          stats.todayListeningBonus = score.listeningBonus;
          stats.todayStreams = score.dailyStreams;
        }
      }
    }

    // Periodic votes add season points while keeping listening and daily ballot history intact.
    if (activeSeason) for (const kind of ['weekly_artists','monthly_artists'] as const) {
      for (const category of ['male','female'] as const) {
        const ids=Array.from(statsMap.values()).filter(s=>matchesArtistCategory(s.artist, category)).map(s=>s.artist.id);
        for (const {id,points} of periodicPoints(this.periodicSubmissions,activeSeason.id,kind,ids,category,undefined,endDate)) {
          const stats = statsMap.get(id);
          if (stats && points) {
            const field = kind === 'weekly_artists' ? 'weeklyVotePoints' : 'monthlyVotePoints';
            stats[field] = (stats[field] ?? 0) + points;
            stats.cumulativePoints += points;
            stats.cumulativeVotePoints += points;
          }
        }
      }
    }

    if (activeSeason) {
      for (const entry of this.idolSubmissions) {
        if (!entry.openingBatch || entry.seasonId !== activeSeason.id || entry.competitionDate > endDate) continue;
        for (const id of entry.groupIds ?? []) {
          const stats = statsMap.get(id);
          if (!stats) continue;
          const points = musicOpeningAward(entry.openingBatch);
          stats.openingPoints = (stats.openingPoints ?? 0) + points;
          stats.cumulativePoints += points;
        }
      }
      for (const [id, points] of this.musicEngagementPoints(activeSeason.id,'artist',endDate)) {
        const stats=statsMap.get(id);
        if (stats) { stats.engagementPoints=points; stats.cumulativePoints+=points; }
      }
      for (const [id, points] of this.getWeeklyGamePoints(activeSeason.id, 'groups', endDate)) {
        const stats = statsMap.get(id);
        if (!stats) continue;
        stats.gamePoints = points;
        stats.cumulativePoints += points;
      }
      for (const [id, points] of sumLuckPoints(this.dailyLuckRolls, activeSeason.id, 'artist', endDate)) {
        const stats = statsMap.get(id);
        if (!stats) continue;
        stats.luckPoints = points;
        stats.cumulativePoints += points;
      }
      for (const [id, points] of this.getEventPoints(activeSeason, 'artist', now, endDate)) {
        const stats = statsMap.get(id);
        if (!stats) continue;
        stats.eventPoints = points;
        stats.cumulativePoints += points;
      }
    }

    // Count first place finishes across ballots
    for (const b of this.ballots.values()) {
      if (!activeSeason || b.seasonId !== activeSeason.id || b.competitionDate < activeSeason.startDate || b.competitionDate > endDate) continue;
      for (const item of b.items) {
        if (item.rankPosition === 1) {
          const stats = statsMap.get(item.artistId);
          if (stats) stats.firstPlaceVotesCount += 1;
        }
      }
    }

    const maleStatsList = Array.from(statsMap.values()).filter((s) => matchesArtistCategory(s.artist, 'male'));
    const femaleStatsList = Array.from(statsMap.values()).filter((s) => matchesArtistCategory(s.artist, 'female'));

    const rankedMale = rankLadder(maleStatsList);
    const rankedFemale = rankLadder(femaleStatsList);
    const absoluteChampion = determineAbsoluteChampion([...statsMap.values()]);

    return {
      maleStats: rankedMale,
      femaleStats: rankedFemale,
      absoluteChampion,
    };
  }
}

export const leagueStore = new LeagueStore();
