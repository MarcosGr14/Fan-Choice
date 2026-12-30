import { visit, tabs, query, readTab, listenBack, useNavEdges, musicRoute, gamePaths, filter, gender } from './navigation';
import { ballotDraftKey, useBallotDraft } from './useBallotDraft';
import { DraftNote } from './DraftNote';
import { CompetitorProfiles, ProfileButton } from './CompetitorProfiles';
import { isMixedArtist, matchesArtistCategory } from './types/artistCategory';
import { dailyArtistLimits, dailyArtistPoints, validVoteCount } from './data/voteRules';
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Trophy, LogOut, Lock, Plus, CheckCircle2, Sun, Moon, Crown, ArrowRight, ArrowLeft, Sparkles, Users, ChevronDown, UserRound, Clapperboard, Archive, BarChart3, Heart, Swords, Grid3X3 } from 'lucide-react';
import { GameNavigation } from './GameNavigation';
import type { GameLeague } from './types/weeklyGames';
import { Review } from './Review';
import { JourneyPanel } from './Journey';
import { apiClient, ApiRequestError, type ApiResponse } from './services/apiClient';
import { ErrorNotice, toUserError, type UserError } from './ErrorNotice';
import type { Artist, ArtistCumulativeStats, ArchivedSeasonRecord, Category, Participant, Season, BallotScope } from './types';
import { isBallotScope } from './types';
import type { IdolOverview, IdolRankings, IdolStanding } from './types/idols';
import { IdolPortrait } from './IdolPortrait';
import { CelebrationNotice, SpecialEventVoting } from './SpecialEvents';
import type { CatalogCelebration } from './types/specialEvents';
import type { LifetimeHistoryCache } from './LifetimeHistory';
import { LoadingSkeleton } from './LoadingSkeleton';
import { NextVoteClock, VoteConfirmation } from './VoteFeedback';
import homeBannerOne from './assets/images/fan-choice-banner-01.webp';
import homeBannerOneSmall from './assets/images/fan-choice-banner-01-640.webp';
import homeBannerOneMedium from './assets/images/fan-choice-banner-01-960.webp';
import homeBannerTwo from './assets/images/fan-choice-banner-02.webp';
import homeBannerTwoSmall from './assets/images/fan-choice-banner-02-640.webp';
import homeBannerTwoMedium from './assets/images/fan-choice-banner-02-960.webp';
import homeBannerThree from './assets/images/fan-choice-banner-03.webp';
import homeBannerThreeSmall from './assets/images/fan-choice-banner-03-640.webp';
import homeBannerThreeMedium from './assets/images/fan-choice-banner-03-960.webp';
import homeBannerFour from './assets/images/fan-choice-banner-04.webp';
import homeBannerFourSmall from './assets/images/fan-choice-banner-04-640.webp';
import homeBannerFourMedium from './assets/images/fan-choice-banner-04-960.webp';
import homeBannerFive from './assets/images/fan-choice-banner-05.webp';
import homeBannerFiveSmall from './assets/images/fan-choice-banner-05-640.webp';
import homeBannerFiveMedium from './assets/images/fan-choice-banner-05-960.webp';
import homeBannerSix from './assets/images/fan-choice-banner-06.webp';
import homeBannerSixSmall from './assets/images/fan-choice-banner-06-640.webp';
import homeBannerSixMedium from './assets/images/fan-choice-banner-06-960.webp';
import homeBannerSeven from './assets/images/fan-choice-banner-07.webp';
import homeBannerSevenSmall from './assets/images/fan-choice-banner-07-640.webp';
import homeBannerSevenMedium from './assets/images/fan-choice-banner-07-960.webp';

const musicNavigation = [
  ['rankings', 'Inicio'], ['ranking', 'Ranking'], ['idols', 'Idols'], ['voting', 'Votar'],
  ['periodic', 'Mega Voto'], ['engagement', 'Escuchando'], ['games', 'Juegos'], ['luck', 'Suerte diaria'], ['acting', 'Actuación'],
] as const;

const musicGames = [
  { id: 'idols', label: 'Match o Pass', detail: 'Lun–mié / jue–dom · Match 25 · Super 50', icon: Heart },
  { id: 'idol-duels', label: 'Duelos de Idols', detail: 'Lun–mié / jue–dom · 5 × 25 pts', icon: Swords },
  { id: 'groups', label: 'Duelos de grupos', detail: 'Lun–mié / jue–dom · 5 × 25 pts', icon: Trophy },
  { id: 'bingo', label: 'Bingo de Idols', detail: 'Mié–mar · 50 pts por persona', icon: Grid3X3 },
] as const;

const RankingsPage = lazy(() => import('./RankingsPage').then(module => ({ default: module.RankingsPage })));
const MusicSeasonGala = lazy(() => import('./SeasonGala').then(module => ({ default: module.MusicSeasonGala })));
const MusicEngagementPage = lazy(() => import('./MusicEngagement'));
const WeeklyHighlights = lazy(() => import('./WeeklyHighlights'));
const ActingLeague = lazy(() => import('./ActingLeague'));
const ActingCatalogForm = lazy(() => import('./ActingCatalogForm'));
const IdolLeague = lazy(() => import('./IdolLeague'));
const WeeklyGame = lazy(() => import('./WeeklyGame'));
const Bingo = lazy(() => import('./Bingo'));
const DailyLuck = lazy(() => import('./DailyLuck'));
const PeriodicVoting = lazy(() => import('./PeriodicVoting'));
const LifetimeHistory = lazy(() => import('./LifetimeHistory').then(module => ({ default: module.LifetimeHistory })));

type Overview = {
  celebrations?: CatalogCelebration[];
  season: Season | null;
  standings: { maleStats: ArtistCumulativeStats[]; femaleStats: ArtistCumulativeStats[]; absoluteChampion: ArtistCumulativeStats | null };
  syncStatus: { lastSyncTimestamp: string; isMockProvider: boolean; status: string; totalRecords: number };
};
type SavedBallot = { status: 'saved' | 'unsubmitted'; items: {artistId: string; rankPosition: number; pointsAwarded: number}[] };
type Votes = { competitionDate: string; scope: BallotScope; isLocked: boolean; maleBallot: SavedBallot; femaleBallot: SavedBallot };
type ArchiveSummary = { absoluteChampion?: { displayName: string; totalPoints: number } | null; seasonId: string; name: string; closedAt: string; totalVotesCast: number; totalStreamsLogged: number };
const field = 'league-field';
const button = 'league-button';
const card = 'league-panel';
function localDate() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Panama', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function time(value: string) { return new Date(value).toLocaleString('es', {timeZone: 'America/Panama'}); }
async function unwrap<T>(request: Promise<ApiResponse<T>>): Promise<T> {
  const {data, error, errorCode} = await request;
  if (error || !data) throw new ApiRequestError(error || 'El servidor no devolvió datos.', errorCode || 'EMPTY_RESPONSE');
  return data;
}
function Ladder({title, rows}: {title: string; rows: ArtistCumulativeStats[]}) {
  return <section className="ladder-section"><div className="section-heading"><h2>{title}</h2><span>Top 10</span></div>
    {!rows.length && <p className="league-panel text-neutral-400">Sin artistas en esta categoría.</p>}
    <ol className="ranking-list">
      {rows.slice(0,10).map((s,i) => <li key={s.artist.id} className={'artist-row profile-linked-row '+(i<3?'podium-row ':'')+(i===0?'first-place':'')} style={{'--row-index':i} as React.CSSProperties}>
        <ProfileButton league="artist" id={s.artist.id} name={s.artist.displayName}/>
        <div className="rank-position"><span className="sr-only">Posición </span><strong>{String(i+1).padStart(2,'0')}</strong><span className={'rank-change '+(s.isNewEntry || s.rankDelta>0?'rank-up':s.rankDelta<0?'rank-down':'')}>{s.isNewEntry?'NUEVO':s.rankDelta>0?`↑ ${s.rankDelta}`:s.rankDelta<0?`↓ ${Math.abs(s.rankDelta)}`:'—'}</span></div>
        <div className="artist-photo"><span aria-hidden="true" className="photo-initials">{s.artist.displayName.split(' ').map(word=>word[0]).slice(0,2).join('')}</span>{s.artist.imageUrl && <img src={i<3?s.artist.imageUrl.replace('ab6761610000e5eb','ab6761610000f178'):s.artist.imageUrl} alt={s.artist.displayName} loading={i<3?"eager":"lazy"} fetchPriority={i<3?"high":"low"} decoding="async" width={110} height={110} onError={e=>{if(e.currentTarget.getAttribute('src')!==s.artist.imageUrl){e.currentTarget.src=s.artist.imageUrl;}else{e.currentTarget.style.display='none';}}}/>}</div>
        <div className="artist-identity"><h3>{s.artist.displayName}</h3><p>{s.artist.artistType==='group'?'Grupo':'Solista'} · {s.artist.originCountry}</p><span className="today-score">Último día +{s.todayPoints}</span></div>
        <div className="artist-metrics"><div className="metric metric-votes"><span>Votos</span><strong>{s.cumulativeVotePoints.toLocaleString('es')}</strong></div><div className="metric metric-streams"><span>Streams</span><strong>{s.cumulativeStreams.toLocaleString('es')}</strong></div><div className="metric metric-bonus"><span>Bonus</span><strong>{s.cumulativeBonusPoints.toLocaleString('es')}</strong></div></div>
        <div className="artist-total"><span>Total</span><strong>{s.cumulativePoints.toLocaleString('es')}</strong></div>
      </li>)}
    </ol></section>;
}
function IdolWinnerCard({category, winner}: {category: Category; winner?: IdolStanding}) {
  const hasWinner = !!winner && winner.points > 0;
  return <article className={'idol-winner-card '+(category==='female'?'idol-winner-female':'idol-winner-male')}>
    <p className="winner-card-label"><Crown size={14}/>{category==='male'?'Idol #1 · Hombres':'Idol #1 · Mujeres'}</p>
    <div className="idol-winner-body">{hasWinner && <IdolPortrait idol={winner!} priority large/>}<div><strong>{hasWinner?winner!.name:'Esperando votos'}</strong><span>{hasWinner?winner!.group:'La votación definirá el primer lugar'}</span>{hasWinner && <b>{winner!.points.toLocaleString('es')} <small>puntos</small></b>}</div></div>
  </article>;
}
function CategoryRankings({maleRows, femaleRows}: {maleRows: ArtistCumulativeStats[]; femaleRows: ArtistCumulativeStats[]}) {
  const [visibleCategory, setVisibleCategory] = useState<Category>(gender);
  return <div className="category-rankings">
    <div className="category-tabs ranking-category-tabs" role="group" aria-label="Categoría del ranking">
      <button type="button" aria-pressed={visibleCategory==='male'} className={'category-tab '+(visibleCategory==='male'?'is-active':'')} onClick={()=>{filter('categoria','male');setVisibleCategory('male');}}>Hombres</button>
      <button type="button" aria-pressed={visibleCategory==='female'} className={'category-tab '+(visibleCategory==='female'?'is-active':'')} onClick={()=>{filter('categoria','female');setVisibleCategory('female');}}>Mujeres</button>
    </div>
    <Ladder key={visibleCategory} title={visibleCategory==='male'?'Hombres':'Mujeres'} rows={visibleCategory==='male'?maleRows:femaleRows}/>
  </div>;
}

function ArchivedIdolRankings({rankings}: {rankings?: IdolRankings}) {
  if (!rankings) return <section className={card}><h2 className="text-2xl font-bold">Resultados de idols · Top 10</h2><p className="mt-3 text-neutral-400">No hay un registro de resultados de idols para esta temporada.</p></section>;
  const hasVotes = [...rankings.male, ...rankings.female].some(row => row.points > 0);
  return <section className="space-y-5">
    <div><h2 className="text-2xl font-bold">Resultados de idols · Top 10</h2><p className="mt-2 text-sm text-neutral-400">Puntos acumulados al cierre de la temporada.</p></div>
    {!hasVotes && <p className={card+' text-neutral-400'}>Esta temporada no tiene votos de idols registrados.</p>}
    {hasVotes && <div className="grid lg:grid-cols-2 gap-6">{(['male','female'] as const).map(category => {
      const rows = rankings[category].slice(0,10);
      return <section className="ladder-section" key={category}>
        <div className="section-heading"><h3>{category==='male'?'Hombres':'Mujeres'}</h3><span>Top 10 · Idols</span></div>
        <ol className="idol-ranking">{rows.map(row => <li key={row.id} className="profile-linked-row"><ProfileButton league="idol" id={row.id} name={row.name}/>
          <span className="rank-position">{String(row.rank).padStart(2,'0')}</span>
          <IdolPortrait idol={row} priority={row.rank<=3}/>
          <div className="min-w-0"><h3>{row.name}</h3><p>{row.group}</p><small>Favoritos {row.favoritePoints} · Votos {row.votePoints} · Mega voto {row.periodicPoints||0}{!!row.luckPoints && ` · Suerte diaria ${row.luckPoints}`}{!!row.eventPoints && ` · Eventos ${row.eventPoints}`}{!!row.gamePoints && ` · Juegos ${row.gamePoints}`}</small></div>
          <div className="idol-total"><small>Total</small><strong>{row.points}</strong></div>
        </li>)}</ol>
      </section>;
    })}</div>}
  </section>;
}

function ArchiveResults({seasonId}: {seasonId:string}) {
  const [archive,setArchive] = useState<ArchivedSeasonRecord>();
  const [error,setError] = useState<UserError>();
  const [attempt,retry] = useState(0);
  useEffect(()=>{
    let active = true;
    setError(undefined);
    void unwrap(apiClient.getArchivedSeason(seasonId)).then(data=>{
      if (active) setArchive(data.archive);
    }).catch(reason=>{ if (active) setError(toUserError(reason)); });
    return ()=>{ active=false; };
  },[seasonId,attempt]);
  if (error) return <ErrorNotice error={error} onRetry={()=>retry(n=>n+1)}/>;
  if (!archive) return <LoadingSkeleton/>;
  return <>
    <Suspense fallback={<LoadingSkeleton/>}><MusicSeasonGala archive={archive}/></Suspense>
    <CategoryRankings key={gender()} maleRows={archive.maleTop10} femaleRows={archive.femaleTop10}/>
    <ArchivedIdolRankings rankings={archive.idolRankings}/>
  </>;
}

export function App() {
  const [theme,setTheme] = useState<'dark'|'light'>(() => {
    if (typeof localStorage !== 'undefined') return (localStorage.getItem('fan-choice-theme') as 'dark'|'light') || (matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');
    return 'dark';
  });
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('fan-choice-theme',theme);document.querySelector('meta[name=theme-color]')?.setAttribute('content',theme==='dark'?'#0e0e12':'#f4f2ec');},[theme]);
  const [tab,setTab] = useState(() => readTab());
  const [musicGame, setMusicGame] = useState<GameLeague | 'bingo'>(musicRoute);
  const [heroSlide,setHeroSlide] = useState(0);
  const [user,setUser] = useState<Participant | null>(null);
  // Memory-only history cache; discard it whenever the signed-in participant changes.
  const historyCache = useMemo<LifetimeHistoryCache>(() => ({ data: null, loaded: false }), [user?.id]);
  const [overview,setOverview] = useState<Overview | null>(null);
  const [idolLeaders, setIdolLeaders] = useState<IdolRankings | null>(null);
  const [idolOverview,setIdolOverview] = useState<IdolOverview | null>(null);
  const [idolOverviewError,setIdolOverviewError] = useState<UserError | null>(null);
  const [artists,setArtists] = useState<Artist[]>([]);
  const [archives,setArchives] = useState<ArchiveSummary[]>([]);
  const [archivesLoaded,setArchivesLoaded] = useState(false);
  const selectedSeason = tab === 'archive' ? query('temporada') : null;
  const [votes,setVotes] = useState<Votes | null>(null);
  const [voteScope,setVoteScope] = useState<BallotScope>(() => {
    const scope = query('scope'); return isBallotScope(scope) ? scope : 'all';
  });
  const scopeRef = useRef(voteScope);
  scopeRef.current = voteScope;
  const [category,setCategory] = useState<Category>(gender);
  const [error,setError] = useState<UserError | null>(null);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const actionLock = useRef(false);
  const refreshCycle = useRef(0);
  const voteLocks = useRef<Record<Category, boolean>>({male:false,female:false});
  const [savingVotes,setSavingVotes] = useState<Record<Category, boolean>>({male:false,female:false});
  const [username,setUsername] = useState('');
  const [password,setPassword] = useState('');
  const [search,setSearch] = useState('');
  const [date,setDate] = useState(localDate());
  const [syncDate,setSyncDate] = useState(localDate());
  const [seasonName,setSeasonName] = useState('');
  const [seasonDescription,setSeasonDescription] = useState('');
  const [seasonStart,setSeasonStart] = useState(localDate());
  const [confirmation,setConfirmation] = useState('');
  const [artistForm,setArtistForm] = useState({displayName:'',spotifyArtistId:'',category:'male',artistType:'group',musicScene:'kpop',originCountry:'KR',imageUrl:''});
  const [showLogin,setShowLogin] = useState(false);
  const [headerElement, setHeaderElement] = useState<HTMLDivElement | null>(null);
  const [voteConfirmation,setVoteConfirmation] = useState<{ category: Category; count: number } | null>(null);
  const retryAction = useRef<(() => Promise<void>) | null>(null);
  const tabRef = useRef(tab);
  const [routeKey, setRouteKey] = useState(0);
  const [reviewDate,setReviewDate] = useState('');
  const [dayKey, setDayKey] = useState(0);
  useNavEdges(tab);
  function syncRoute() {
    setReviewDate('');
    const next = readTab();
    tabRef.current = next;
    setTab(next);
    setMusicGame(musicRoute());
    setCategory(gender());
    const scope = query('scope');
    setVoteScope(isBallotScope(scope) ? scope : 'all');
    setRouteKey(k=>k+1);
    setError(null);
    retryAction.current=null;
    setNotice('');
  }
  useEffect(()=>listenBack(syncRoute),[]);
  function openPath(path:string) {
    visit(path);
    syncRoute();
  }
  function navigate(next:string) {
    if (next === tab) return visit(location.pathname+location.search);
    openPath(tabs[next]);
  }
  const navigateAndFocus = navigate;
  function reportError(cause:unknown,retry?:()=>Promise<void>) { setError(toUserError(cause));retryAction.current=retry||null; }
  async function refresh(includeArtists = false) {
    await Promise.all([
      unwrap(apiClient.getOverview()).then(setOverview),
      includeArtists ? unwrap(apiClient.getArtists()).then(data => setArtists(data.artists)) : Promise.resolve(),
    ]);
  }
  async function refreshIdolOverview() {
    try {
      const data = await unwrap(apiClient.request<IdolOverview>('/idols'));
      setIdolOverview(data);setIdolOverviewError(null);
    } catch(e) { setIdolOverviewError(toUserError(e)); }
  }
  async function refreshIdolLeaders() {
    const { data } = await apiClient.request<{ rankings: IdolRankings }>('/idols?view=leaders');
    if (data) setIdolLeaders(data.rankings);
  }
  async function refreshArchives() {
    const a = await unwrap(apiClient.getArchivedSeasons());
    setArchives([...a.seasons].sort((a,b)=>Date.parse(b.closedAt)-Date.parse(a.closedAt)));setArchivesLoaded(true);
  }
  async function refreshVotes() {
    if (!apiClient.getToken()) {setVotes(null);return;}
    const token = apiClient.getToken();
    const today = await unwrap(apiClient.getTodayVotes(voteScope));
    if (apiClient.getToken() === token && scopeRef.current === voteScope) setVotes(today);
  }
  useEffect(() => {
    let active = true;
    function expireSession() {
      setUser(null);
      setVotes(null);
      setVoteConfirmation(null);
      if (tabRef.current === 'admin') navigate('rankings');
      setNotice('');
      setShowLogin(true);
      reportError(new Error('Tu sesión venció. Vuelve a entrar para continuar.'));
    }
    window.addEventListener('league-session-expired', expireSession);
    if (apiClient.getToken()) void unwrap(apiClient.getMe()).then(d => {if(active)setUser(d.user);}).catch(e=>{if(active && apiClient.getToken())reportError(e,()=>unwrap(apiClient.getMe()).then(d=>setUser(d.user)));});
    const interval = setInterval(() => {
      if(!active || document.visibilityState!=='visible') return;
      setDate(localDate());
      if (tabRef.current === 'acting') return;
      refreshCycle.current+=1;
      void refresh(refreshCycle.current%5===0).catch(e=>{if(tabRef.current==='rankings'||tabRef.current==='ranking')reportError(e,()=>refresh(true));});
      if (refreshCycle.current % 5 === 0) {
        if (tabRef.current === 'rankings') void refreshIdolLeaders();
        if (tabRef.current === 'ranking') void refreshIdolOverview();
      }
    },60000);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('league-session-expired', expireSession);
    };
  },[]);
  useEffect(() => { setVoteConfirmation(null); }, [date,user?.id]);
  useEffect(() => { if(user && tab==='voting') void refreshVotes().catch(e=>{if(tabRef.current==='voting' && apiClient.getToken())reportError(e,refreshVotes);}); },[date,user?.id,tab,voteScope]);
  useEffect(() => {
    // Existing standings stay visible while a returning view refreshes.
    const showStandings = tab==='rankings' || tab==='ranking';
    if (tab!=='acting' && (showStandings || !overview || !artists.length)) {
      void refresh(!artists.length).catch(e=>{if(tabRef.current===tab)reportError(e,()=>refresh(true));});
    }
    if (tab === 'rankings') void refreshIdolLeaders();
    if (tab === 'ranking') void refreshIdolOverview();
    if (tab==='archive') void refreshArchives().catch(e=>reportError(e,refreshArchives));
  }, [tab]);
  async function action(work: () => Promise<void>) {
    if (actionLock.current) return;
    actionLock.current=true;setBusy(true);setError(null);retryAction.current=null;setNotice('');
    try { await work(); } catch(e) {reportError(e,work);if(!apiClient.getToken()){setUser(null);setVotes(null);}} finally {actionLock.current=false;setBusy(false);}
  }
  async function submitVote() {
    const target=category;
    if (!canVote || !validArtistDraft || voteLocks.current[target]) return;
    voteLocks.current[target]=true;
    setSavingVotes(previous=>({...previous,[target]:true}));setError(null);setNotice('');
    const items=selection.slice(0,selectedArtistCount).map((artistId,i)=>({artistId,rankPosition:i+1}));
    try {
      const { ballot } = await unwrap(apiClient.submitBallot(target,items,date,voteScope));
      draft.set([]);
      setVotes(previous=>previous && previous.competitionDate===date ? {...previous,[target==='male'?'maleBallot':'femaleBallot']:{status:'saved',items:ballot.items}} : previous);
      setVoteConfirmation({ category: target, count: items.length });
    } catch(e) {
      reportError(e,()=>submitVote());
      if(!apiClient.getToken()){setUser(null);setVotes(null);}
    }
    finally {
      voteLocks.current[target]=false;
      setSavingVotes(previous=>({...previous,[target]:false}));
    }
  }
  const season = overview?.season;
  const champion = overview?.standings.absoluteChampion;
  const homeSlides: { artistName: string; src: string; srcSet: string }[] = [
    { artistName: 'TWICE', src: homeBannerOne, srcSet: `${homeBannerOneSmall} 640w, ${homeBannerOneMedium} 960w, ${homeBannerOne} 1920w` },
    { artistName: 'SEVENTEEN', src: homeBannerTwo, srcSet: `${homeBannerTwoSmall} 640w, ${homeBannerTwoMedium} 960w, ${homeBannerTwo} 1920w` },
    { artistName: 'LE SSERAFIM', src: homeBannerThree, srcSet: `${homeBannerThreeSmall} 640w, ${homeBannerThreeMedium} 960w, ${homeBannerThree} 1920w` },
    { artistName: 'Xdinary Heroes', src: homeBannerFour, srcSet: `${homeBannerFourSmall} 640w, ${homeBannerFourMedium} 960w, ${homeBannerFour} 1920w` },
    { artistName: 'NMIXX', src: homeBannerFive, srcSet: `${homeBannerFiveSmall} 640w, ${homeBannerFiveMedium} 960w, ${homeBannerFive} 1920w` },
    { artistName: 'B.I', src: homeBannerSix, srcSet: `${homeBannerSixSmall} 640w, ${homeBannerSixMedium} 960w, ${homeBannerSix} 1920w` },
    { artistName: 'RESCENE', src: homeBannerSeven, srcSet: `${homeBannerSevenSmall} 640w, ${homeBannerSevenMedium} 960w, ${homeBannerSeven} 1920w` },
  ];
  useEffect(() => {
    if (tab !== 'rankings' || homeSlides.length < 2) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;
    function updateCarousel() {
      window.clearInterval(timer);
      if (!motion.matches && document.visibilityState === 'visible') {
        timer = window.setInterval(() => setHeroSlide(current => (current + 1) % homeSlides.length), 6500);
      }
    }
    updateCarousel();
    document.addEventListener('visibilitychange', updateCarousel);
    motion.addEventListener('change', updateCarousel);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', updateCarousel);
      motion.removeEventListener('change', updateCarousel);
    };
  }, [homeSlides.length, tab]);
  useEffect(() => { if (heroSlide >= homeSlides.length) setHeroSlide(0); }, [heroSlide, homeSlides.length]);
  const eligible = artists.filter(a=>matchesArtistCategory(a,category) && (voteScope==='all'||a.artistType===voteScope) && a.isEligible && a.status==='approved' && a.eligibilityEffectiveDate<=date);
  const draft = useBallotDraft(ballotDraftKey(user?.id, season?.id, 'music-daily', date, category, voteScope), dailyArtistLimits.max);
  const eligibleIds = new Set(eligible.map(artist => artist.id));
  const selection = draft.picks.map(id => eligibleIds.has(id) ? id : '');
  const selectedArtistCount = selection.filter(Boolean).length;
  const validArtistDraft = validVoteCount(selectedArtistCount, dailyArtistLimits)
    && selection.slice(0, selectedArtistCount).every(Boolean)
    && new Set(selection.filter(Boolean)).size === selectedArtistCount;
  const currentBallot = votes?.[category==='male'?'maleBallot':'femaleBallot'];
  const votedToday = votes?.competitionDate===date && currentBallot?.status==='saved';
  const otherCategory: Category = category==='male'?'female':'male';
  const otherVoted = votes?.competitionDate===date && votes?.[otherCategory==='male'?'maleBallot':'femaleBallot'].status==='saved';
  const canVote = !!user && !!season && season.startDate<=date && votes?.competitionDate===date && !votes?.isLocked && !votedToday;
  return <CompetitorProfiles><div className="league-app">
    <header className="site-header"><div className="header-inner" ref={setHeaderElement}>
      <a href="/" className="brand" aria-label="Fan Choice Awards, inicio"><span className="brand-mark"><img src="/icons/favicon-48.png?v=2" alt="" width="48" height="48"/></span><span>Fan Choice <b>Awards</b></span></a>
      <div className="header-actions">
        <button className="theme-toggle" type="button" aria-label={theme==='dark'?'Cambiar al tema Día':'Cambiar al tema Noche'} title={theme==='dark'?'Tema Día':'Tema Noche'} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
        {user ? <details className="account-menu"><summary aria-label={`Menú de usuario: ${user.displayName}`}><UserRound size={17}/><span>{user.displayName}</span><ChevronDown className="account-chevron" size={15}/></summary><div className="account-menu-panel"><p className="account-menu-name">{user.displayName}</p><span className="account-menu-role">{user.role==='admin'?'Administración':'Participante'}</span><button type="button" className="account-logout" onClick={e=>{apiClient.setToken(null);setUser(null);setVotes(null);navigate('rankings');setNotice('Sesión cerrada.');e.currentTarget.closest('details')?.removeAttribute('open');}}><LogOut size={15}/> Cerrar sesión</button></div></details> : <button className="login-header-button" onClick={()=>setShowLogin(true)}><UserRound size={16}/> Entrar</button>}
      </div>
      {tab !== 'acting' && <nav className="site-nav" aria-label="Navegación principal">
        {musicNavigation.map(([id, label]) => <button key={id} type="button" onClick={() => navigate(id)}
          aria-current={tab === id ? 'page' : undefined}
          className={`nav-tab${tab === id ? ' is-active' : ''}${id === 'acting' ? ' section-switch' : ''}`}>
          {id === 'acting' && <Clapperboard size={15} aria-hidden="true"/>}{label}
        </button>)}
      </nav>}
    </div></header>
    <main id="league-content" tabIndex={-1} data-section={tab} className={'page-content space-y-7 '+(tab==='rankings'?'rankings-home':'')}>
      {error && !showLogin && <ErrorNotice error={error} onRetry={()=>{const retry=retryAction.current;if(retry)void action(retry);else setError(null);}} onDismiss={()=>{setError(null);retryAction.current=null;}}/>}
      {notice && <p role="status" className="rounded-xl border border-emerald-800 bg-emerald-950/40 p-4 flex items-center gap-2"><CheckCircle2 size={18}/>{notice}</p>}
      {tab!=='acting' && <CelebrationNotice events={overview?.celebrations} canPrompt={!showLogin && !voteConfirmation}/>}
      {tab==='acting' && <Suspense fallback={<LoadingSkeleton/>}><ActingLeague key={routeKey+':'+user?.id} navigationHost={headerElement} user={user} onLogin={()=>setShowLogin(true)} onExit={()=>navigate('rankings')}/></Suspense>}
      {!overview && tab==='rankings' && !error && <LoadingSkeleton hero/>}
      {tab==='rankings' && overview && <>
      <section className="season-hero season-hero-premium" aria-roledescription="carrusel" aria-label="Destacados de la temporada"><img src={homeSlides[heroSlide].src} srcSet={homeSlides[heroSlide].srcSet} sizes="(max-width: 1390px) calc(100vw - 32px), 1360px" alt="" loading="eager" fetchPriority="high" decoding="async" width={1920} height={1080} className="hero-image"/><div className="hero-content"><p className="eyebrow"><Sparkles size={14}/> Fan Choice · Music Awards</p><h1>Fan Choice <span>Awards</span></h1><p className="hero-season-name">{season?.name || 'Entre temporadas'}</p><p className="hero-caption">{homeSlides[heroSlide].artistName} · Foto destacada · K-pop & J-pop</p><div className="hero-actions"><button className={button} onClick={()=>navigate('voting')}>Votar ahora <ArrowRight size={16}/></button><button className="hero-secondary-action" onClick={()=>navigate('idols')}>Explorar idols</button></div></div><div className="hero-side-note"><div className="season-seal"><span>SEASON</span><strong>02</strong><span>{season?.status==='active'?'EN VIVO':'AWARDS'}</span></div><div className="hero-stat"><Users size={17}/><span><strong>{artists.length}</strong> artistas</span></div></div>{homeSlides.length > 1 && <div className="hero-carousel-controls" aria-label="Controles de destacados"><span>{String(heroSlide + 1).padStart(2,'0')} <i/> {String(homeSlides.length).padStart(2,'0')}</span><button type="button" aria-label="Imagen anterior" onClick={()=>setHeroSlide(current=>(current-1+homeSlides.length)%homeSlides.length)}><ArrowLeft size={16}/></button><button type="button" aria-label="Siguiente imagen" onClick={()=>setHeroSlide(current=>(current+1)%homeSlides.length)}><ArrowRight size={16}/></button></div>}<span className="hero-watermark" aria-hidden="true">FC</span><div className="hero-bottomline"><span><i/> {season?.status==='active'?'Temporada activa · en vivo':'Ranking de temporada'}</span><span>Panamá · K-pop · J-pop</span></div></section>
        {user && <JourneyPanel key={user.id+':'+dayKey} area="music" open={openPath}/>}
        <section className="winner-stage"><div className="home-section-heading winner-section-heading"><div><p className="home-section-kicker">La cima de la temporada</p><h2>Los líderes</h2></div><button className="home-link-button" onClick={()=>navigate('ranking')}>Ver ranking completo <ArrowRight size={15}/></button></div><div className="winner-grid">
          <article className="winner-card winner-overall"><div className="winner-card-art"><span>01</span><div className="winner-orbit"/></div><div className="winner-overall-copy"><p className="winner-card-label"><Trophy size={14}/> Campeón absoluto · Artistas</p><div className="winner-main-identity"><div className="champion-photo"><span className="photo-initials" aria-hidden="true">{season && champion && champion.cumulativePoints>0 ? champion.artist.displayName.split(' ').map(word=>word[0]).slice(0,2).join('') : 'FC'}</span>{season && champion && champion.cumulativePoints>0 && champion.artist.imageUrl && <img src={champion.artist.imageUrl.replace('ab6761610000e5eb','ab6761610000f178')} alt={champion.artist.displayName} loading="eager" decoding="async" width={108} height={108} onError={e=>{if(e.currentTarget.getAttribute('src')!==champion.artist.imageUrl){e.currentTarget.src=champion.artist.imageUrl!;}else{e.currentTarget.style.display='none';}}}/>}</div><div className="champion-info"><h3>{season && champion && champion.cumulativePoints>0 ? champion.artist.displayName : 'Aún sin ganador'}</h3><p className="winner-category">{season && champion?.cumulativePoints ? (champion.artist.artistType==='group'?'Grupo':'Solista')+' · '+(isMixedArtist(champion.artist)?'Mixto':champion.artist.category==='male'?'Categoría hombres':'Categoría mujeres') : 'Los votos definirán al campeón absoluto'}</p></div></div><div className="winner-scoreline"><strong>{season ? champion?.cumulativePoints || 0 : 0}</strong><span>puntos acumulados</span></div></div></article>
          <IdolWinnerCard category="male" winner={(idolLeaders ?? idolOverview?.rankings)?.male[0]}/><IdolWinnerCard category="female" winner={(idolLeaders ?? idolOverview?.rankings)?.female[0]}/>
        </div></section>
        <Suspense fallback={null}><WeeklyHighlights/></Suspense>
      </>}
      {(tab==='rankings' || tab==='luck') && user && <SpecialEventVoting key={user.id} account={user.id}
        onSaved={()=>{ setDayKey(k=>k+1);void refresh().catch(e=>reportError(e,()=>refresh()));void refreshIdolOverview(); }}/>}
      {tab==='ranking' && overview && <Suspense fallback={<LoadingSkeleton/>}><RankingsPage season={season || null} standings={overview.standings} idols={idolOverview} idolError={idolOverviewError ? `${idolOverviewError.code}: ${idolOverviewError.message}` : null} onRetryIdols={()=>void refreshIdolOverview()}/></Suspense>}
      {tab==='ranking' && !overview && !error && <LoadingSkeleton/>}
      {tab==='idols' && <Suspense fallback={<LoadingSkeleton/>}><IdolLeague key={routeKey+':'+user?.id} user={user} onLogin={()=>setShowLogin(true)}
        onOpenGames={()=>{setMusicGame('idols');navigateAndFocus('games');}}/></Suspense>}
      {tab==='engagement' && <Suspense fallback={<LoadingSkeleton/>}><MusicEngagementPage user={user} onLogin={()=>setShowLogin(true)}
        onSaved={()=>{void refresh().catch(e=>reportError(e));void refreshIdolOverview();setDayKey(k=>k+1);}}/></Suspense>}
      {tab==='games' && <>
        <GameNavigation options={musicGames} active={musicGame} onChange={id=>{const path=gamePaths[id as keyof typeof gamePaths];if(path)openPath(tabs.games+'/'+path);}}/>
        <Suspense fallback={<LoadingSkeleton/>}>
          {musicGame === 'bingo' ? <Bingo key={user?.id || 'public'} league="idols" signedIn={!!user} onLogin={()=>setShowLogin(true)}/>
            : <WeeklyGame key={`${routeKey}:${musicGame}:${user?.id || 'public'}`} league={musicGame} signedIn={!!user} onLogin={()=>setShowLogin(true)}/>}
        </Suspense>
      </>}
      {tab==='luck' && <Suspense fallback={<LoadingSkeleton/>}><DailyLuck key={user?.id||'public'} account={user?.id} onLogin={()=>setShowLogin(true)}/></Suspense>}
      {tab==='periodic' && <Suspense fallback={<LoadingSkeleton/>}><PeriodicVoting key={routeKey+':'+user?.id} user={user} onLogin={()=>setShowLogin(true)}/></Suspense>}
      {tab==='history' && <Suspense fallback={<LoadingSkeleton/>}><LifetimeHistory key={user?.id || 'public'} artists={artists} isAdmin={user?.role==='admin'} cache={historyCache}/></Suspense>}
      {tab==='voting' && <section className={card+' music-vote-panel'}><div className="flex justify-between gap-4"><div><p className="text-emerald-300 text-xs uppercase tracking-widest">Votación diaria</p><h1 className="text-3xl font-bold mt-2">Tu voto de artistas</h1><p className="text-neutral-400 mt-2">{date} · Panamá · hasta las 23:59</p></div><Lock className="text-neutral-600"/></div>
        <div className="artist-scope-switch" role="group" aria-label="Tipo de votación">{([['all','Todos'],['group','Grupos'],['soloist','Solistas']] as const).map(([scope,label])=><button key={scope} type="button" aria-pressed={voteScope===scope} disabled={savingVotes.male||savingVotes.female} onClick={()=>{if(scope!==voteScope){filter('scope',scope);setVotes(null);setVoteScope(scope);setReviewDate('');}}}>{label}</button>)}</div>
        {!user ? <div className="mt-8"><p className="mb-4">Inicia sesión para guardar tu selección.</p><button className={button} onClick={()=>setShowLogin(true)}>Entrar</button></div> : <>
          {!season && <p className="mt-6 text-amber-300">No hay una temporada activa.</p>}
          <div className="category-tabs">{(['male','female'] as Category[]).map(c=><button key={c} aria-pressed={category===c} onClick={()=>{filter('categoria',c);setCategory(c);setNotice('');}} className={'category-tab '+(category===c?'is-active':'')}>{c==='male'?'Hombres':'Mujeres'}</button>)}</div>
          {!votes || votes.competitionDate!==date ? <p className="text-neutral-400 py-6" role="status">Cargando tu votación de hoy…</p> : votedToday ? <div className="saved-vote">
            <div className="saved-vote-heading"><div className="vote-success-icon"><CheckCircle2 aria-hidden="true"/></div><div><p className="eyebrow">{category==='male'?'Hombres':'Mujeres'} · confirmado</p><h2>Ya votaste hoy</h2><p>Tu selección está guardada. Gracias por participar.</p></div></div>
            {season && <NextVoteClock competitionDate={date}/>}
            <div className="saved-ballot"><h3>Tu selección de hoy</h3><ol>{[...(currentBallot?.items || [])].sort((a,b)=>a.rankPosition-b.rankPosition).map(item=><li key={item.rankPosition}><span className="saved-ballot-rank">{String(item.rankPosition).padStart(2,'0')}</span><strong>{artists.find(artist=>artist.id===item.artistId)?.displayName || 'Artista del catálogo'}</strong><span className="saved-ballot-points">{item.pointsAwarded} pts</span></li>)}</ol></div>
            {season && !otherVoted && <button type="button" className={button+' other-vote-button'} onClick={()=>{filter('categoria',otherCategory);setCategory(otherCategory);}}>Votar en {otherCategory==='male'?'Hombres':'Mujeres'} <span aria-hidden="true">→</span></button>}
            {otherVoted && <p className="both-votes-done"><CheckCircle2 size={16} aria-hidden="true"/> Ya completaste ambas categorías.</p>}
          </div> : <>
          <DraftNote stored={draft.stored} present={selectedArtistCount > 0}/><div className="artist-ballot-fields">{selection.map((id,i)=><label key={i} className="artist-ballot-field"><span className="text-emerald-300 font-bold text-xl">{i+1}</span><select aria-label={`Artista en posición ${i+1}`} className={field} value={id} disabled={!canVote || savingVotes[category]} onChange={event=>{const id=event.target.value;draft.set(previous=>previous.map((v,j)=>j===i?id:v));}}><option value="">Elige artista</option>{eligible.map(a=><option key={a.id} value={a.id} disabled={selection.includes(a.id)&&id!==a.id}>{a.displayName}{isMixedArtist(a) ? ' · Mixto' : ''}</option>)}</select><span className="text-sm text-neutral-500">{dailyArtistPoints(i + 1)} pts</span></label>)}</div>
          <button className={button+' mt-7'} disabled={savingVotes[category] || !canVote || !validArtistDraft} onClick={()=>setReviewDate(date)}>{savingVotes[category]?'Guardando…':'Guardar selección'}</button><p className="text-xs text-neutral-500 mt-4">Elige de {dailyArtistLimits.min} a {dailyArtistLimits.max} artistas por categoría, en orden y sin dejar espacios.</p>
          </>}

        </>}
      </section>}
      {tab==='archive' && <>
        <header className="home-section-heading archive-heading">
          <div><p className="home-section-kicker">Fan Choice · Música</p><h1>Archivo de temporadas</h1></div>
          <button className="home-link-button" onClick={()=>openPath('/actuacion/ranking?archivo=1')}>Archivo de Actuación <ArrowRight size={16}/></button>
        </header>
        {!archivesLoaded && !error && <LoadingSkeleton/>}
        {archivesLoaded && !archives.length && <p className={card}>Aún no hay temporadas cerradas.</p>}
        <div className="archive-editions">{archives.map(a=>
          <button key={a.seasonId} aria-pressed={selectedSeason===a.seasonId}
            onClick={()=>openPath(tabs.archive+'?temporada='+encodeURIComponent(a.seasonId)+'&categoria='+gender())}>
            <strong>{a.name}</strong><small>Cierre · {time(a.closedAt)} · Panamá</small>
            {a.absoluteChampion && a.absoluteChampion.totalPoints>0 &&
              <span><Crown size={16}/> {a.absoluteChampion.displayName} · {a.absoluteChampion.totalPoints.toLocaleString('es-PA')} pts</span>}
          </button>)}</div>
        {archivesLoaded && selectedSeason && (archives.some(a=>a.seasonId===selectedSeason)
          ? <ArchiveResults key={selectedSeason} seasonId={selectedSeason}/>
          : <p role="status">Esta edición no está disponible. Elige otra temporada.</p>)}
      </>}
      {tab==='admin' && user?.role==='admin' && <><h1 className="text-3xl font-bold">Administración</h1><Suspense fallback={<LoadingSkeleton/>}><ActingCatalogForm/></Suspense><div className="grid lg:grid-cols-2 gap-6">
        <section className={card}><h2 className="text-xl font-bold mb-3">Sincronizar reproducciones</h2><p className="text-neutral-400 text-sm mb-5">Actualización automática cada 15 minutos. Elige un día para sincronizarlo.</p><input aria-label="Fecha de sincronización" type="date" max={date} className={field} value={syncDate} onChange={e=>setSyncDate(e.target.value)}/><button disabled={busy} className={button+' mt-4'} onClick={()=>void action(async()=>{const d=await unwrap(apiClient.triggerSync(syncDate));await refresh(true);setNotice(`Sincronización completada: ${d.syncResult.recordsProcessed} registros guardados.${d.syncResult.ignoredArtists?.length ? ' Fuera del catálogo: ' + d.syncResult.ignoredArtists.join(', ') + '.' : ''}`);})}>{busy?'Procesando…':'Sincronizar día'}</button></section>
        <section className={card}><h2 className="text-xl font-bold mb-3">{season?'Cerrar temporada':'Crear temporada'}</h2>{season ? <><p className="text-neutral-400 text-sm mb-4">Se congelarán los resultados de {season.name}. Esta operación no se puede deshacer desde la aplicación. Escribe FREEZE_SEASON para confirmar.</p><input aria-label="Confirmar cierre" className={field} value={confirmation} onChange={e=>setConfirmation(e.target.value)} placeholder="FREEZE_SEASON"/><button className={button+' mt-4'} disabled={busy||confirmation!=='FREEZE_SEASON'} onClick={()=>void action(async()=>{await unwrap(apiClient.request(`/admin/seasons/${season.id}/close`,{method:'POST',body:JSON.stringify({confirmCode:confirmation})}));setConfirmation('');await Promise.all([refresh(),refreshArchives()]);setNotice('Temporada cerrada. Sus resultados están guardados en el archivo.');})}>Cerrar y archivar</button></> : <form className="space-y-3" onSubmit={e=>{e.preventDefault();void action(async()=>{await unwrap(apiClient.request('/admin/seasons',{method:'POST',body:JSON.stringify({name:seasonName,description:seasonDescription,startDate:seasonStart})}));await refresh();setSeasonName('');setNotice('Temporada creada. La importación automática recuperará sus reproducciones.');});}}><input required maxLength={100} aria-label="Nombre de temporada" placeholder="Nombre de la temporada" className={field} value={seasonName} onChange={e=>setSeasonName(e.target.value)}/><textarea aria-label="Descripción" placeholder="Descripción (opcional)" className={field} value={seasonDescription} onChange={e=>setSeasonDescription(e.target.value)}/><input required aria-label="Inicio de temporada" type="date" className={field} value={seasonStart} onChange={e=>setSeasonStart(e.target.value)}/><button disabled={busy} className={button}>Crear temporada</button></form>}</section>
      </div><section className={card}><h2 className="text-xl font-bold mb-4">Añadir artista al catálogo</h2><form className="grid md:grid-cols-3 gap-4" onSubmit={e=>{e.preventDefault();void action(async()=>{await unwrap(apiClient.request('/admin/artists',{method:'POST',body:JSON.stringify(artistForm)}));await refresh(true);setArtistForm({...artistForm,displayName:'',spotifyArtistId:'',imageUrl:''});setNotice('Artista guardado en el catálogo.');});}}>
        <input aria-label="Nombre del artista" required placeholder="Nombre del artista" maxLength={150} className={field} value={artistForm.displayName} onChange={e=>setArtistForm({...artistForm,displayName:e.target.value})}/><input aria-label="ID de Spotify" required pattern="[A-Za-z0-9]{22}" placeholder="ID de Spotify (22 caracteres)" className={field} value={artistForm.spotifyArtistId} onChange={e=>setArtistForm({...artistForm,spotifyArtistId:e.target.value.trim()})}/><select aria-label="Categoría" className={field} value={artistForm.category} onChange={e=>setArtistForm({...artistForm,category:e.target.value})}><option value="male">Hombres</option><option value="female">Mujeres</option></select><select aria-label="Tipo de artista" className={field} value={artistForm.artistType} onChange={e=>setArtistForm({...artistForm,artistType:e.target.value})}><option value="group">Grupo</option><option value="soloist">Solista</option></select><select aria-label="Escena musical" className={field} value={artistForm.musicScene} onChange={e=>setArtistForm({...artistForm,musicScene:e.target.value})}><option value="kpop">K-pop</option><option value="jpop">J-pop</option><option value="both">Ambas</option></select><input aria-label="País de origen" required pattern="[A-Z]{2}" placeholder="País: KR / JP" className={field} value={artistForm.originCountry} onChange={e=>setArtistForm({...artistForm,originCountry:e.target.value.toUpperCase()})}/><input aria-label="URL de imagen" type="url" placeholder="Imagen HTTPS (opcional)" className={field+' md:col-span-2'} value={artistForm.imageUrl} onChange={e=>setArtistForm({...artistForm,imageUrl:e.target.value})}/><button disabled={busy} className={button}><Plus className="inline w-4 mr-2"/>Añadir artista</button>
      </form></section><section className={card}><div className="flex flex-wrap justify-between gap-4 mb-5"><h2 className="text-xl font-bold">Catálogo · {artists.length} artistas</h2><input aria-label="Buscar artista" className={field+' max-w-xs'} placeholder="Buscar artista…" value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">{artists.filter(a=>a.displayName.toLowerCase().includes(search.toLowerCase())).map(a=><div key={a.id} className="flex gap-3 items-center border border-neutral-800 rounded-xl p-3">{a.imageUrl && <img src={a.imageUrl} alt="" loading="lazy" decoding="async" width={40} height={40} className="w-10 h-10 object-cover rounded-full"/>}<div><p className="font-semibold text-sm">{a.displayName}</p><p className="text-xs text-neutral-500">{isMixedArtist(a)?'Mixto':a.category==='male'?'Hombres':'Mujeres'} · {a.musicScene}</p></div></div>)}</div></section></>}
    </main>
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-top">
          <div className="footer-identity">
            <a href="/" className="brand" aria-label="Fan Choice Awards, inicio">
              <span className="brand-mark"><img src="/icons/favicon-48.png?v=2" alt="" width="48" height="48" loading="lazy"/></span>
              <span>Fan Choice <b>Awards</b></span>
            </a>
            <p>Liga de fans de música y actuación.</p>
          </div>
          <nav className="footer-section" aria-label="Archivo y estadísticas">
            <h2>Temporadas y datos</h2>
            <button type="button" aria-current={tab === 'archive' ? 'page' : undefined} onClick={() => navigateAndFocus('archive')}>
              <Archive size={16} aria-hidden="true"/> Archivo
            </button>
            <button type="button" aria-current={tab === 'history' ? 'page' : undefined} onClick={() => navigateAndFocus('history')}>
              <BarChart3 size={16} aria-hidden="true"/> Stats · Spotify
            </button>
          </nav>
          <div className="footer-section footer-credits">
            <h2>Créditos y licencias</h2>
            <p>Las marcas, imágenes y datos de terceros pertenecen a sus titulares.</p>
            <p>Tipografías con licencia SIL OFL 1.1 · <a href="https://github.com/google/fonts/blob/main/ofl/onest/OFL.txt">Onest</a> y <a href="https://github.com/google/fonts/blob/main/ofl/unbounded/OFL.txt">Unbounded</a></p>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {date.slice(0, 4)} Fan Choice Awards. Derechos del sitio reservados.</span>
          {user?.role === 'admin' && <button type="button" className="footer-admin-link" onClick={() => navigateAndFocus('admin')}>Administración</button>}
          <span>Panamá</span>
        </div>
      </div>
    </footer>
    {reviewDate && reviewDate===date && tab==='voting' && canVote && validArtistDraft && <Review
      title={'Artistas · '+(category==='male'?'Hombres':'Mujeres')}
      items={selection.slice(0,selectedArtistCount).map((id,i)=>({name:eligible.find(a=>a.id===id)?.displayName ?? id,points:dailyArtistPoints(i+1)}))}
      close={()=>setReviewDate('')} confirm={()=>void submitVote()}/>}
    {voteConfirmation && <VoteConfirmation category={voteConfirmation.category} topSize={voteConfirmation.count} onClose={()=>setVoteConfirmation(null)}/>}
    {showLogin && <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-5"><section role="dialog" aria-modal="true" aria-labelledby="login-title" className={card+' w-full max-w-md bg-neutral-950'}><h2 id="login-title" className="text-2xl font-bold mb-2">Entrar</h2><p className="text-neutral-400 text-sm mb-6">Usa tu usuario y contraseña para votar.</p><form className="space-y-4" onSubmit={e=>{e.preventDefault();void action(async()=>{const d=await unwrap(apiClient.login(username.trim(),password));apiClient.setToken(d.token);setUser(d.user);setPassword('');setShowLogin(false);setNotice(`Bienvenido, ${d.user.displayName}.`);});}}><input autoFocus required autoComplete="username" aria-label="Usuario" className={field} placeholder="Usuario" value={username} onChange={e=>setUsername(e.target.value)}/><input required type="password" autoComplete="current-password" aria-label="Contraseña" className={field} placeholder="Contraseña" value={password} onChange={e=>setPassword(e.target.value)}/>{error && <ErrorNotice compact error={error} onDismiss={()=>setError(null)}/>}<div className="flex justify-between items-center"><button type="button" className="text-neutral-400" disabled={busy} onClick={()=>{setShowLogin(false);setPassword('');setError(null);}}>Cancelar</button><button disabled={busy} className={button}>{busy?'Entrando…':'Entrar'}</button></div></form></section></div>}
  </div></CompetitorProfiles>;
}

export default App;
