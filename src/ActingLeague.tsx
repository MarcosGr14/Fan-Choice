import { WatchPanel } from './WatchPanel';
import { modes, releaseDay } from './types/watch';
import { ballotDraftKey, useBallotDraft } from './useBallotDraft';
import { DraftNote } from './DraftNote';
import { ProfileButton } from './CompetitorProfiles';
import { createPortal } from 'react-dom';
import { LuckDie } from './LuckDie';
import { filter as setParam, gender, query as param, visit, useNavEdges } from './navigation';
import { JourneyPanel, panamaDay } from './Journey';
import { Review } from './Review';
import { cloneElement, lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Cake, ChevronDown, Clapperboard, Dices, Film, Globe2, Grid3X3, Heart, Pause, Play, Swords, Trophy, Users } from 'lucide-react';
import { GameNavigation } from './GameNavigation';
import { ErrorNotice, toUserError } from './ErrorNotice';
import { LoadingSkeleton } from './LoadingSkeleton';
import { apiClient, ApiRequestError } from './services/apiClient';
import { actingActivityPoints, actingVotePoints, actingCap, actingCountries, actingOriginLabel, actingDicePool, actingDiceScopes, discoveryCap, type ActingAction, type ActingActivity, type ActingBallot, type ActingCategory,
  type ActingCountry, type ActingOverview, type ActingPerson, type ActingStatus } from './types/acting';
import './acting.css';

const ActingSeasonGala = lazy(() => import('./SeasonGala').then(module => ({ default: module.ActingSeasonGala })));
const WeeklyGame = lazy(() => import('./WeeklyGame'));
const Bingo = lazy(() => import('./Bingo'));
const WeeklyHighlights = lazy(() => import('./WeeklyHighlights'));

const sections = { home: 'Inicio', ranking: 'Ranking', daily: 'Votar', periodic: 'Mega Voto', watch: 'Vistos', activities: 'Actividades', match: 'Match o Pass', duels: 'Duelos', dice: 'Suerte diaria' } as const;
type Section = keyof typeof sections | 'new-opening' | 'bingo';
const paths: Record<Section,string> = {
  home:'', ranking:'/ranking', daily:'/votar', periodic:'/mega-voto', dice:'/suerte', watch:'/vistos',
  activities:'/juegos/actividades', match:'/juegos/match', duels:'/juegos/duelos', bingo:'/juegos/bingo', 'new-opening':'/incorporaciones'
};
function routeSection() {
  const path = location.pathname.slice('/actuacion'.length);
  return (Object.keys(paths) as Section[]).find(key => paths[key] && (path===paths[key] || path.startsWith(paths[key]+'/'))) ?? 'home';
}
function routeBallot():ActingBallot {
  const suffix = location.pathname.split('/')[3];
  if (routeSection()==='periodic') return suffix==='monthly'||suffix==='ultimate' ? suffix : 'weekly';
  return suffix==='opening'||suffix==='birthday'||suffix==='holiday' ? suffix : 'daily';
}
const actingGames = [
  { id: 'match', label: sections.match, detail: 'Lun–mié / jue–dom · Match 25 · Super 50', icon: Heart },
  { id: 'duels', label: sections.duels, detail: 'Lun–mié / jue–dom · 5 × 25 pts', icon: Swords },
  { id: 'activities', label: sections.activities, detail: 'Descubrimiento y predicción', icon: Globe2 },
  { id: 'bingo', label: 'Bingo de Actuación', detail: 'Mié–mar · 50 pts por persona', icon: Grid3X3 },
] as const;
const actingNavigation = ['home', 'ranking', 'daily', 'periodic', 'watch', 'match', 'dice'] as const;
const labels: Record<ActingBallot, string> = { daily: 'Voto diario', weekly: 'Mega Voto Semanal', ultimate: 'Ultimate Voto', monthly: 'Fav Mensual',
  opening: 'Favoritos de apertura', holiday: 'Regalo festivo', birthday: 'Voto de cumpleaños' };
const activityNames = { 'country-discovery': 'Descubrimiento por país', prediction: 'Predicción semanal' } as const;
const genders = { male: 'Actores', female: 'Actrices', all: 'Todos' };
const rankViews = { split: 'Por categoría', male: 'Actores', female: 'Actrices', all: 'Mixto' } as const;
const countries = Object.entries(actingCountries) as [ActingCountry, string][];

async function request<T>(path: string, body?: object) {
  const reply = await apiClient.request<T>(path, body ? { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) } : {});
  if (!reply.data) throw new ApiRequestError(reply.error ?? 'La solicitud no se pudo completar.', reply.errorCode ?? 'ACTING_REQUEST');
  return reply.data;
}
function portrait(person: ActingPerson, featured = false) {
  return person.portrait
    ? <img src={person.portrait} alt={featured ? person.name : ''} loading={featured ? 'eager' : 'lazy'} decoding="async" width={featured ? 240 : 60} height={featured ? 300 : 60} />
    : <span className="acting-initial" aria-label={featured ? person.name : undefined}>{person.name[0]}</span>;
}
function ActingReel({ slides }: { slides: { label: string; people: ActingPerson[] }[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduce, setReduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduce(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const slide = slides[index] ?? slides[0];
  const rotates = slides.length > 1 && !paused && !reduce;
  useEffect(() => {
    if (!rotates || hovered || focused) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') setIndex(current => (current + 1) % slides.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [rotates, hovered, focused, slides.length]);
  if (!slide) return null;

  function move(delta: number) {
    setIndex(current => (current + delta + slides.length) % slides.length);
  }

  return <div className="acting-reel" role="region" aria-label="Retratos de Actuación"
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    }}>
    <div className="acting-hero-portraits" key={slide.label}>
      {slide.people.map(person => <div key={person.id}>{portrait(person, true)}</div>)}
    </div>
    {slides.length > 1 && <div className="acting-reel-controls">
      <span aria-live={rotates ? 'off' : 'polite'}>{slide.label}</span>
      {!reduce && <button type="button" aria-label={paused ? 'Reproducir retratos' : 'Pausar retratos'}
        onClick={() => setPaused(value => !value)}>{paused ? <Play size={15}/> : <Pause size={15}/>}</button>}
      <button type="button" aria-label="Retratos anteriores" onClick={() => move(-1)}><ArrowLeft size={16}/></button>
      <button type="button" aria-label="Siguientes retratos" onClick={() => move(1)}><ArrowRight size={16}/></button>
    </div>}
  </div>;
}

function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return <div className="acting-field"><label htmlFor={id}>{label}</label>{cloneElement(children, { id })}</div>;
}

function ActingPeriod({ kind, week, month, cap, reserve }: { kind: 'weekly' | 'ultimate' | 'monthly'; week: string; month: string; cap: number; reserve: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const monthly = kind === 'monthly';
  const [year, number] = month.split('-').map(Number);
  const closesAt = monthly ? Date.UTC(year, number, 1, 5) : Date.parse(`${week}T00:00:00-05:00`) + 7 * 86_400_000;
  const seconds = Math.max(0, Math.floor((closesAt - now) / 1000));
  const date = new Date(`${monthly ? month + '-01' : week}T12:00:00Z`).toLocaleDateString('es-PA',
    { day: monthly ? undefined : 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const main = cap - reserve;
  return <div className="periodic-banner league-panel acting-period">
    <div><p className="eyebrow">{monthly ? 'Cada día 1' : 'Cada lunes'} · hora de Panamá</p><h2>{date}</h2>
      <p>{cap} {cap === 1 ? 'plaza' : 'plazas'} · #1 {actingVotePoints(kind, 0, main)} pts
        {main > 1 && ` · #${main} ${actingVotePoints(kind, main - 1, main)} pts · Menos puntos por cada puesto`}
        {reserve > 0 && ` · Descubrimiento ${reserve === 1 ? '1 plaza' : `${reserve} plazas`} · 20 pts c/u`}</p></div>
    <div className="periodic-clock" aria-label="Tiempo restante del periodo">
      {[[Math.floor(seconds / 86400), 'días'],[Math.floor(seconds / 3600) % 24, 'h'],
        [Math.floor(seconds / 60) % 60, 'm'],[seconds % 60, 's']].map(([value, unit]) =>
        <span key={unit}><strong>{String(value).padStart(2,'0')}</strong> <small>{unit}</small></span>)}
    </div>
  </div>;
}

export default function ActingLeague({ user, onLogin, onExit, navigationHost }: {
  navigationHost: HTMLDivElement | null;
  user: { id: string; role: string } | null; onLogin: () => void; onExit: () => void;
}) {
  const [section, setSection] = useState<Section>(routeSection);
  useNavEdges(section);
  const [review, setReview] = useState('');
  const [overview, setOverview] = useState<ActingOverview>();
  const [mine, setMine] = useState<ActingStatus>();
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const mutating = useRef(false);
  const [country, setCountry] = useState<ActingCountry>(()=>countries.find(([id])=>id===param('pais'))?.[0] ?? 'KR');
  const [category, setCategory] = useState<ActingCategory>(gender);
  const [holidayRollDate, setHolidayRollDate] = useState(()=>location.pathname.endsWith('/extra') ? panamaDay() : '');
  const [diceScopeIndex, setDiceScopeIndex] = useState(0);
  const [animateDice, setAnimateDice] = useState(false);
  const [expandedRank, setExpandedRank] = useState<Partial<Record<ActingCategory | 'all', boolean>>>({});
  const [rankCountry, setRankCountry] = useState<ActingCountry | 'all'>(()=>routeSection()==='ranking' ? countries.find(([id])=>id===param('pais'))?.[0] ?? 'all' : 'all');
  const [rankCategory, setRankCategory] = useState<keyof typeof rankViews>(()=> (Object.keys(rankViews) as (keyof typeof rankViews)[]).find(id=>id===param('vista')) ?? 'split');
  const [archive, setArchive] = useState(()=>routeSection()==='ranking' ? param('temporada') ?? '' : '');
  const [ballot, setBallot] = useState<ActingBallot>(routeBallot);
  const [query, setQuery] = useState('');
  const [activity, setActivity] = useState<ActingActivity>(()=>param('prediccion')==='1'?'prediction':'country-discovery');
  const [activityCountry, setActivityCountry] = useState<ActingCountry>('KR');
  const [localSelection, setLocalSelection] = useState<string[]>([]);
  const [discover, setDiscover] = useState(false);
  const [workId, setWorkId] = useState('');
  const [manualRelease, setManualRelease] = useState(false);
  const [workForm, setWorkForm] = useState({ title: '', countedOn: '', country: 'KR', season: '', source: '', weeklyRelease: false });
  const [castQuery, setCastQuery] = useState('');
  const [castIds, setCastIds] = useState<string[]>([]);
  const [newSeason, setNewSeason] = useState('');
  const [confirmSeason, setConfirmSeason] = useState(false);
  const seenCelebrations = useRef(new Set<string>());
  const [prompts, setPrompts] = useState<ActingOverview['celebrations']>([]);
  const celebrationDialog = useRef<HTMLDialogElement>(null);
  const matchRankingDirty = useRef(false);
  const [reload, setReload] = useState(0);
  const people = useMemo(() => new Map(overview?.people.map(person => [person.id, person])), [overview?.people]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(undefined);
    const combined = user && !archive;
    const load = async () => {
      if (combined) {
        try {
          const data = await request<{overview:ActingOverview;mine:ActingStatus}>('/acting/dashboard');
          if (active) { setOverview(data.overview); setMine(data.mine); }
          return;
        } catch (reason) {
          if (!active) return;
          setError(reason);
        }
      }
      const data = await request<ActingOverview>(archive ? '/acting?season=' + encodeURIComponent(archive) : '/acting');
      if (active) setOverview(data);
    };
    void load().catch(reason=>{if (active) setError(reason);}).finally(()=>{if (active) setLoading(false);});
    return () => { active = false; };
  }, [user?.id, reload, archive]);
  useEffect(() => { setLocalSelection([]); }, [mine?.date, mine?.seasonId]);

  useEffect(() => {
    const refresh = () => {
      if (!mutating.current && document.visibilityState === 'visible') setReload(value => value + 1);
    };
    const interval = window.setInterval(refresh, 120_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', refresh); };
  }, []);

  const celebrations = overview?.celebrations ?? [];
  function celebrationKey(event: ActingOverview['celebrations'][number]) {
    return `acting-birthday:${event.id}:${event.date}`;
  }
  useEffect(() => {
    if (!overview?.celebrations.length || celebrationDialog.current?.open) return;
    setPrompts(overview.celebrations.filter(event => {
      const key = celebrationKey(event);
      if (seenCelebrations.current.has(key)) return false;
      try { return !localStorage.getItem(key); } catch { return true; }
    }));
  }, [overview?.celebrations]);
  useEffect(() => {
    if (prompts.length && !celebrationDialog.current?.open) celebrationDialog.current?.showModal();
  }, [prompts]);
  function dismissCelebration() {
    for (const event of prompts) {
      const key = celebrationKey(event);
      seenCelebrations.current.add(key);
      try { localStorage.setItem(key, '1'); } catch { /* storage is optional */ }
    }
    setPrompts([]);
  }
  function resetSelection() {
    setLocalSelection([]); setQuery(''); setDiscover(false); setNotice(''); setError(undefined);
  }
  function openTask(path:string) {
    visit(path);
    setCountry(countries.find(([id])=>id===param('pais'))?.[0] ?? 'KR');
    setCategory(gender());
    setActivity(param('prediccion')==='1'?'prediction':'country-discovery');
    navigate(routeSection(),routeBallot(),location.pathname.endsWith('/extra'),true);
  }
  function navigate(next: Section, kind?: ActingBallot, festiveRoll = false, fromTask = false) {
    if (busy) return;
    resetSelection();
    if (matchRankingDirty.current) {
      matchRankingDirty.current = false;
      setReload(value => value + 1);
    }
    if (!fromTask) {
      const suffix = festiveRoll ? '/extra' : kind && kind !== 'weekly' && kind !== 'daily' ? '/'+kind : '';
      const search = next==='daily'||next==='periodic' ? '?pais='+country+'&categoria='+category :
        next==='ranking' ? '?pais='+rankCountry+'&vista='+rankCategory :
        next==='activities' && activity==='prediction' ? '?prediccion=1' : '';
      visit('/actuacion'+paths[next]+suffix+search);
    }
    setSection(next);
    setHolidayRollDate(festiveRoll && mine ? mine.date : '');
    if (archive) setOverview(undefined);
    setArchive('');
    setDiceScopeIndex(0);
    setAnimateDice(false);
    setWorkId('');
    setBallot(kind ?? (next === 'periodic' ? 'weekly' : 'daily'));
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  async function save(body: ActingAction, success: string) {
    if (mutating.current) return;
    mutating.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const status = await request<ActingStatus>('/acting', { ...body, expected: `${mine?.seasonId}:${mine?.date}` });
      if (('country' in body || body.kind === 'ultimate' || body.kind === 'holiday') && status.submitted.includes(ballotKey)) {
        mainDraft.set([]);
        discoveryDraft.set([]);
      }
      if (body.kind === 'new-opening') {
        intakeDraft.set([]);
        if (!status.openingRounds.length) setSection('daily');
      }
      if (body.kind === 'claim') diceDraft.set([]);
      setMine(status);
      if (body.kind === 'roll' && (body.festive ? status.holidayDice : status.dice)) setAnimateDice(true);
      resetSelection();
      setNotice(success);
      setReload(value => value + 1);
    } catch (failure) {
      setError(failure);
      window.requestAnimationFrame(() => document.getElementById('acting-error')?.scrollIntoView({ block: 'nearest' }));
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  }
  async function advance() {
    if (!overview?.season || mutating.current) return;
    mutating.current = true;
    setBusy(true); setError(undefined);
    try {
      await request('/acting/season', { name: newSeason, expected: overview.season.id });
      setNewSeason(''); setConfirmSeason(false); setReload(value => value + 1);
      setNotice('La temporada anterior quedó archivada y la nueva ya está abierta.');
    } catch (failure) { setError(failure); }
    finally { mutating.current = false; setBusy(false); }
  }

  async function addWork() {
    if (mutating.current) return;
    mutating.current = true;
    setBusy(true); setError(undefined);
    try {
      const result = await request<{ id: string }>('/acting/works', {
        ...workForm, countedOn: releaseDay(workForm.countedOn), weeklyRelease: !!workForm.season && workForm.weeklyRelease, season: workForm.season ? Number(workForm.season) : null, cast: castIds,
      });
      setWorkForm({ title: '', countedOn: '', country: 'KR', season: '', source: '', weeklyRelease: false });
      setCastIds([]); setCastQuery(''); setQuery(''); setWorkId(result.id); setLocalSelection([]);
      setNotice('Obra guardada en el catálogo compartido.');
      setReload(value => value + 1);
    } catch (failure) { setError(failure); }
    finally { mutating.current = false; setBusy(false); }
  }

  function ranked(filter: ActingCategory | 'all', wantedCountry: ActingCountry | 'all') {
    return (overview?.ranking ?? []).flatMap(entry => {
      const person = people.get(entry.id);
      return person && (filter === 'all' || person.category === filter) && (wantedCountry === 'all' || person.country === wantedCountry)
        ? [{ ...entry, person }] : [];
    });
  }
  function top(filter: ActingCategory | 'all') {
    const rows = ranked(filter, rankCountry);
    const expanded = Boolean(expandedRank[filter]);
    const entries = expanded ? rows : rows.slice(0, 10);
    return <section className="league-panel acting-board" data-category={filter} data-mirror={entries.length === 10 && !expanded ? true : undefined}>
      <header><h2>{filter === 'all' ? 'Clasificación mixta' : genders[filter]}</h2>{rows.length > 10 && <button type="button" className="ranking-expand-button" aria-pressed={expanded}
        onClick={() => setExpandedRank(value => ({ ...value, [filter]: !value[filter] }))}>{expanded ? 'Ver Top 10' : 'Ver todos'}</button>}</header>
      {!entries.length ? <p>Todavía no hay participantes en esta categoría.</p> : <ol>
        {entries.map(({ person, points }, index) => <li key={person.id} className="profile-linked-row"><ProfileButton league="acting" id={person.id} name={person.name}/><span className="acting-position">{String(index + 1).padStart(2, '0')}</span>
          {portrait(person)}<div><strong>{person.name}</strong><small>{actingOriginLabel(person)}</small></div>
          <b className="acting-points">{points.toLocaleString('es-PA')} <small>pts</small></b></li>)}</ol>}
    </section>;
  }

  const activeSeason = overview?.seasons.find(season => !season.closedAt);
  const holiday = mine?.holiday;
  const rollHoliday = holiday?.kind === 'roll' ? holiday : mine?.extraHoliday;
  const gift = holiday?.kind === 'gift';
  const festive = rollHoliday?.kind === 'roll' && holidayRollDate === mine?.date;
  const dice = festive ? mine?.holidayDice : mine?.dice;
  const globalVote = ballot === 'ultimate' || ballot === 'holiday';
  const ballotScope = globalVote ? 'global' : country;
  const pool = overview?.people.filter(person => (globalVote || person.country === country) && person.category === category &&
    (ballot !== 'opening' || !person.joinedAt || (activeSeason && Date.parse(person.joinedAt) <= Date.parse(activeSeason.startedAt)))) ?? [];
  const entered = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const matches = (value: string) => entered(value).includes(entered(query.trim()));
  const cap = Math.min(pool.length, actingCap(country, category, ballot, holiday));
  const reserve = ballot === 'weekly' ? discoveryCap(cap) : 0;
  const period = ballot === 'daily' || ballot === 'birthday' || ballot === 'holiday' ? mine?.date : ballot === 'weekly' || globalVote ? mine?.week : ballot === 'monthly' ? mine?.month : 'season';
  const ballotKey = `${mine?.seasonId}:${ballot}:${period}:${ballotScope}:${category}`;
  const inBallot = section === 'daily' || section === 'periodic';
  const draftKey = (slot: string) => inBallot
    ? ballotDraftKey(user?.id, mine?.seasonId, 'acting', ballot, period, ballotScope, category, slot) : null;
  const mainDraft = useBallotDraft(draftKey('main'));
  const discoveryDraft = useBallotDraft(draftKey('discovery'));
  const diceDraft = useBallotDraft(section === 'dice' && mine && dice?.pending
    ? ballotDraftKey(user?.id, mine.seasonId, festive ? 'acting-holiday-luck' : 'acting-luck', mine.date) : null);
  const openingRound = user && !archive ? mine?.openingRounds?.[0] : undefined;
  const intakeDraft = useBallotDraft(openingRound
    ? ballotDraftKey(user?.id, mine?.seasonId, 'acting', 'new-opening', openingRound.id) : null);
  const newPeople = openingRound?.ids.flatMap(id => {
    const person = people.get(id);
    return person ? [person] : [];
  }) ?? [];
  const intakePicks = intakeDraft.picks.filter(id => openingRound?.ids.includes(id));
  const selected = inBallot ? mainDraft.picks : section === 'dice' ? diceDraft.picks : localSelection;
  const extra = discoveryDraft.picks;
  const setSelected = inBallot ? mainDraft.set : section === 'dice' ? diceDraft.set : setLocalSelection;
  const setExtra = discoveryDraft.set;
  const saved = mine?.submitted.includes(ballotKey);
  const voteOpen = mine && (ballot !== 'opening' || mine.opening) && (ballot !== 'birthday' || mine.birthday) && (ballot !== 'holiday' || gift);
  const diceScopes = dice ? actingDiceScopes(dice) : [];
  const diceScope = diceScopes[diceScopeIndex] ?? diceScopes[0];
  const belongsTo = (id: string, scope: { country: ActingCountry; category: ActingCategory }) =>
    people.get(id)?.country === scope.country && people.get(id)?.category === scope.category;
  const diceSelected = diceScope ? selected.filter(id => belongsTo(id, diceScope)) : [];
  const dicePool = diceScope && dice && mine ? actingDicePool(overview?.people ?? [], diceScope, festive ? [] : mine.diceExcluded, 'scopes' in dice) : [];
  const archivedSeasons = overview?.seasons.filter(season => season.closedAt) ?? [];
  const seasonNumber = activeSeason ? String(archivedSeasons.length + 1).padStart(2, '0') : '';
  const diceQuota = diceScopes.reduce((sum, scope) => sum + scope.quota, 0);
  const leaders = {
    overall: ranked('all', 'all').find(entry => entry.points > 0),
    male: ranked('male', 'all').find(entry => entry.points > 0),
    female: ranked('female', 'all').find(entry => entry.points > 0),
  };
  const featured = (['male', 'female'] as const).flatMap(gender => {
    const person = leaders[gender]?.person ?? overview?.people.find(person => person.category === gender);
    return person ? [person] : [];
  });
  const reelSlides = [{ label: 'Los líderes', people: featured }, ...countries.flatMap(([code, label]) => {
    const portraits = (['male', 'female'] as const).flatMap(gender => {
      const candidate = overview?.people.find(person => person.country === code && person.category === gender &&
        person.portrait && !featured.some(lead => lead.id === person.id));
      return candidate ? [candidate] : [];
    });
    return portraits.length === 2 ? [{ label, people: portraits }] : [];
  })].filter(slide => slide.people.length);
  const work = overview?.works.find(entry => entry.id === workId);
  const watchedWorks = overview?.works ?? [];
  const history = mine?.views ?? [];
  const view = history.find(item => item.workId === workId);
  const actionButton = 'league-button acting-primary';
  const otherButton = 'acting-secondary';
  const seasonLinks = [
    ...(mine?.opening ? [{ title: labels.opening, text: 'Elige a tus favoritos de la temporada.', icon: Heart, open: () => navigate('daily', 'opening') }] : []),
    { title: sections.periodic, text: 'Mega Voto, Ultimate Voto y favorito del mes.', icon: Trophy, open: () => navigate('periodic') },
    { title: sections.dice, text: 'Una tirada para repartir puntos.', icon: Dices, open: () => navigate('dice') },
    { title: sections.activities, text: 'Apoya a un intérprete y pronostica quién subirá más puestos.', icon: Globe2, open: () => navigate('activities') },
    { title: sections.match, text: 'Descubre el sorteo y apoya a tus intérpretes.', icon: Heart, open: () => navigate('match') },
    { title: sections.duels, text: 'Elige un ganador en cinco duelos de actuación.', icon: Trophy, open: () => navigate('duels') },
    { title: sections.watch, text: 'Registra películas y temporadas terminadas.', icon: Film, open: () => navigate('watch') },
  ];
  function picks(list: ActingPerson[], selection: string[], limit: number, setSelection: (ids: string[]) => void,
    points?: (rank: number) => number, ballotControls?: ReactNode) {
    const selectedPeople = selection.length > 0 && <ol className="acting-selection" aria-label="Orden de la selección">{selection.map((id, index) =>
      <li key={id}><span>{people.get(id)?.name} {points ? <small>· {points(index)} pts</small> : null}</span>
        <button type="button" disabled={busy || !index} onClick={() => { const next = [...selection]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; setSelection(next); }}
          aria-label={`Subir a ${people.get(id)?.name}`}>↑</button>
        <button type="button" disabled={busy} onClick={() => setSelection(selection.filter(value => value !== id))} aria-label={`Quitar a ${people.get(id)?.name}`}>×</button></li>)}</ol>;
    const candidates = list.length ? <div className="acting-choices">{list.map(person => {
      const rank = selection.indexOf(person.id);
      return <button key={person.id} type="button" className="acting-choice" aria-pressed={rank >= 0} disabled={busy || (rank < 0 && selection.length >= limit)}
        onClick={() => setSelection(rank >= 0 ? selection.filter(id => id !== person.id) : [...selection, person.id])}>
        {portrait(person)}<span>{person.name}{globalVote ? <small> · {actingOriginLabel(person)}</small> : person.originCountry && <small> · Taiwán</small>}</span>{rank >= 0 && <strong>#{rank + 1}</strong>}</button>;
    })}</div> : <p>No hay coincidencias.</p>;
    if (!ballotControls) return <>{selectedPeople}{candidates}</>;
    return <div className="acting-ballot-layout">
      <div className="acting-catalog">{searchPeople}{candidates}</div>
      <section className="acting-ballot-selection" aria-label="Tu selección">
        <h3>Tu selección <span>{selection.length}{ballot === 'opening' ? '' : `/${limit}`}</span></h3>
        {selectedPeople || <p>Elige participantes del catálogo.</p>}
        {ballotControls}
      </section>
    </div>;
  }
  const scopes = <div className="acting-scope">
    <div className="category-tabs acting-gender-tabs" role="group" aria-label="Categoría">
      {(['male', 'female'] as const).map(gender => <button type="button" key={gender}
        className={`category-tab${category === gender ? ' is-active' : ''}`} aria-pressed={category === gender} disabled={busy}
        onClick={() => { if (category !== gender) { resetSelection(); setParam('categoria',gender); setCategory(gender); } }}>{gender === 'male' ? 'Hombres' : 'Mujeres'}</button>)}
    </div>
    {ballot === 'holiday' ? null : globalVote ? <p>Top 10 global · Elige hasta 10 personas por categoría, sin cupos por país.</p> :
    <div className="acting-country-tabs" role="group" aria-label="País">
      {countries.map(([id, name]) => <button type="button" key={id} className={otherButton} aria-pressed={country === id}
        disabled={busy} onClick={() => { if (country !== id) { resetSelection(); setParam('pais',id); setCountry(id); } }}>{name}</button>)}
    </div>}
  </div>;
  function awardsList(awards: { id: string; points: number }[]) {
    return <ol className="periodic-selected acting-awards">{awards.map(({ id, points }, index) =>
      <li key={id}><strong>{index + 1}</strong><span>{people.get(id)?.name ?? id}</span><small>{points} pts</small></li>)}</ol>;
  }
  function celebrationList(events: ActingOverview['celebrations']) {
    return <ul className="celebration-list">{events.map(({ id, date }) => {
      const person = people.get(id);
      return person && <li key={`${id}:${date}`}>{portrait(person)}
        <div><strong>{person.name}</strong><small>{actingOriginLabel(person)} · Cumpleaños</small></div><strong>+50 pts</strong>
      </li>;
    })}</ul>;
  }
  const searchPeople = <Field label="Buscar por nombre"><input className="league-field" type="search" value={query} onChange={event => setQuery(event.target.value)} /></Field>;
  function votePoints(rank: number) {
    return actingVotePoints(ballot, rank, cap - reserve, holiday);
  }

  const gamesActive = section === 'match' || section === 'duels' || section === 'activities' || section === 'bingo';
  return <div className="acting">
    {navigationHost && createPortal(
      <nav className="site-nav" aria-label="Navegación de Actuación">
        {actingNavigation.map(id => {
          const active = id === 'match' ? gamesActive : section === id || (section === 'new-opening' && id === 'daily');
          return <button type="button" key={id} className={active ? 'nav-tab is-active' : 'nav-tab'}
            aria-current={active ? 'page' : undefined} disabled={busy} onClick={() => navigate(id)}>{id === 'match' ? 'Juegos' : sections[id]}</button>;
        })}
        <button type="button" className="nav-tab section-switch" onClick={onExit}><ArrowLeft size={15} aria-hidden="true"/> Música</button>
      </nav>, navigationHost)}
    {error !== undefined && <div id="acting-error"><ErrorNotice error={toUserError(error)} onDismiss={() => setError(undefined)} onRetry={() => setReload(value => value + 1)}/></div>}
    {notice && <p className="league-panel" role="status">{notice}</p>}
    {review === ballotKey && inBallot && !saved && voteOpen && <Review
      title={[labels[ballot], !globalVote && actingCountries[country], genders[category]].filter(Boolean).join(' · ')}
      items={[...selected,...extra].map((id,i)=>({name:people.get(id)?.name ?? id,points:i<selected.length?votePoints(i):20}))}
      close={()=>setReview('')} confirm={()=>void save(ballot === 'ultimate' || ballot === 'holiday' ? { kind: ballot, category, ids: selected } :
        { kind: ballot, country, category, ids: selected, discovery: extra }, 'Tu voto de Actuación quedó guardado.')}/>}
    {archive && error !== undefined && !overview && <button className={otherButton} onClick={()=>navigate('ranking')}>Volver al ranking</button>}
    {loading && !overview && <LoadingSkeleton />}
    {overview?.available === false && <section className="league-panel acting-section"><h1>Actuación</h1><p>La liga está pendiente de activación.</p></section>}
    {overview?.available && <>
      {section === 'home' && user && mine && !archive && <>
        {holiday && <section className="league-panel special-event-card">
          <div className="event-heading"><h2>{holiday.title}</h2><strong>+{holiday.points} pts por persona</strong></div>
          <p>{gift ? holiday.maxPerCategory ? 'Elige hasta 10 actores y 10 actrices de cualquier país.' : 'Elige tantos actores y actrices como quieras.' :
            'Una tirada extra para dos actores y dos actrices por país.'} Hasta las 23:59 de Panamá.</p>
          <button type="button" className={actionButton} disabled={busy}
            onClick={() => gift ? navigate('daily', 'holiday') : navigate('dice', undefined, true)}>
            {gift ? 'Ver regalo' : 'Ver tirada especial'}
          </button>
        </section>}
        {mine.extraHoliday?.kind === 'roll' && <section className="league-panel special-event-card">
          <div className="event-heading"><h2>{mine.extraHoliday.title}</h2><strong>+{mine.extraHoliday.points} pts por persona</strong></div>
          <p>Tirada extra disponible hasta las 23:59 de Panamá.</p>
          <button type="button" className={actionButton} disabled={busy} onClick={() => navigate('dice', undefined, true)}>Ver tirada especial</button>
        </section>}
        {mine.birthday && <section className="league-panel special-event-card">
          <div className="event-heading"><h2>¡Feliz cumpleaños!</h2><strong>+50 pts por persona</strong></div>
          <p>Hoy puedes apoyar a tantas personas como quieras en cada país hasta las 23:59 de Panamá.</p>
          <button type="button" className={actionButton} disabled={busy} onClick={() => navigate('daily', 'birthday')}>{labels.birthday}</button>
        </section>}
      </>}
      {celebrations.length > 0 && <details className="league-panel event-celebrations">
        <summary><Cake size={19} aria-hidden="true"/> Celebraciones de hoy <span>{celebrations.length}</span></summary>
        {celebrationList(celebrations)}
      </details>}
      <dialog className="league-panel event-dialog acting-dialog" aria-labelledby="acting-birthday-title" ref={celebrationDialog} onClose={dismissCelebration}>
        <div className="event-heading"><h2 id="acting-birthday-title">Hoy celebramos a</h2></div>
        {celebrationList(prompts)}
        <form method="dialog"><button className={actionButton}>Entendido</button></form>
      </dialog>
      {openingRound && section !== 'new-opening' && <section className="league-panel acting-section acting-intake-notice" aria-labelledby="acting-intake-notice">
        <div><h2 id="acting-intake-notice">Nuevos participantes</h2>
          <p>Elige tus favoritos entre las {openingRound.ids.length} incorporaciones de esta ronda.</p></div>
        <button type="button" className={actionButton} disabled={busy} onClick={() => navigate('new-opening')}>
          <Heart size={16} aria-hidden="true"/> Elegir favoritos
        </button>
      </section>}
      {section === 'new-opening' && <section className="league-panel acting-section acting-vote-panel" aria-labelledby="acting-intake-title">
        <h1 id="acting-intake-title">Favoritos de las incorporaciones</h1>
        {openingRound ? <>
          <p>Marca a todas las personas nuevas que quieras. Cada selección suma 5 puntos.</p>
          <DraftNote present={Boolean(intakePicks.length)} stored={intakeDraft.stored}/>
          {scopes}
          {searchPeople}
          <div className="acting-choices">{newPeople.filter(person =>
            person.country === country && person.category === category && matches(person.name)).map(person => {
              const chosen = intakePicks.includes(person.id);
              return <button type="button" key={person.id} className="acting-choice" aria-pressed={chosen} disabled={busy}
                onClick={() => intakeDraft.set(chosen ? intakePicks.filter(id => id !== person.id) : [...intakePicks, person.id])}>
                {portrait(person)}<span>{person.name}{person.originCountry && <small> · Taiwán</small>}</span>
                {chosen && <Heart size={16} fill="currentColor" aria-hidden="true"/>}
              </button>;
          })}</div>
          {!newPeople.some(person => person.country === country && person.category === category && matches(person.name)) &&
            <p>No hay incorporaciones que coincidan.</p>}
          <div className="acting-actions">
            <button type="button" className={actionButton} disabled={busy || loading || !intakePicks.length}
              onClick={() => void save({ kind: 'new-opening', batch: openingRound.id, ids: intakePicks }, 'Tus favoritos nuevos quedaron guardados.')}>
              Guardar favoritos ({intakePicks.length})
            </button>
            <button type="button" className={otherButton} disabled={busy || loading || Boolean(intakePicks.length)}
              onClick={() => void save({ kind: 'new-opening', batch: openingRound.id, ids: [] }, 'Omitiste esta ronda de favoritos.')}>Omitir esta ronda</button>
          </div>
        </> : <p>Ya respondiste las rondas disponibles.</p>}
      </section>}
      {section === 'home' && <>
        <section className="acting-hero" aria-labelledby="acting-title">
          {featured[1]?.portrait && <img className="acting-hero-backdrop" src={featured[1].portrait} alt="" aria-hidden="true"/>}
          <div className="acting-hero-copy">
            <p className="acting-kicker"><Clapperboard size={16} aria-hidden="true"/> Fan Choice Awards</p>
            <h1 id="acting-title">Actuación</h1>
            <p className="acting-season-name">{activeSeason?.name ?? 'Entre temporadas'}</p>

            <div className="acting-actions">
              <button type="button" className={actionButton} onClick={() => navigate('daily')}>Votar ahora <ArrowRight size={16} aria-hidden="true"/></button>
              <button type="button" className={otherButton} onClick={() => navigate('ranking')}>Ver ranking</button>
            </div>
          </div>
          <ActingReel slides={reelSlides}/>
          <div className="acting-hero-details">
            <p className="acting-hero-status"><span aria-hidden="true"/> {activeSeason ? 'Temporada activa' : 'Entre temporadas'}</p>
            <div className="acting-hero-stats">
              <span><Users size={17} aria-hidden="true"/> <strong>{overview.people.length}</strong> participantes</span>
              <span title={countries.map(([, name]) => name).join(', ')}><Globe2 size={16} aria-hidden="true"/> <strong>{countries.length}</strong> países</span>
            </div>
            {seasonNumber && <div className="season-seal acting-season-seal"><span>Temporada</span><strong>{seasonNumber}</strong></div>}
          </div>
        </section>
        {user && mine && activeSeason && <JourneyPanel area="acting" mine={mine} start={panamaDay(activeSeason.startedAt)} open={openTask}/>}
        <section className="acting-season" aria-labelledby="acting-leaders">
          <div className="acting-leader-heading"><h2 id="acting-leaders">Los líderes</h2>
            <button type="button" className={otherButton} onClick={() => navigate('ranking')}>Ver ranking completo <ArrowRight size={16} aria-hidden="true"/></button></div>
          <div className="acting-leaders">{([
            ['overall', 'Líder general'], ['male', 'Actor #1'], ['female', 'Actriz #1'],
          ] as const).map(([key, title]) => {
            const row = leaders[key];
            return <article className="league-panel acting-leader" data-category={key} key={key}>
              <p><Trophy size={15} aria-hidden="true"/> {title}</p>
              {row ? <div className="acting-leader-person">{portrait(row.person)}
                <div><h3>{row.person.name}</h3><small>{actingOriginLabel(row.person)}</small>
                  <strong>{row.points.toLocaleString('es-PA')} <small>pts</small></strong></div>
              </div> : <p className="acting-leader-empty">Por definir</p>}
            </article>;
          })}</div>
        </section>
        <Suspense fallback={null}><WeeklyHighlights acting summary={overview.weekly}/></Suspense>
        <section className="acting-season" aria-labelledby="acting-season-heading">
          <h2 id="acting-season-heading">Esta temporada</h2>
          <div className="acting-season-links">{seasonLinks.map(({ title, text, icon: Icon, open }) =>
            <button type="button" className="acting-season-link" key={title} onClick={open}>
              <Icon size={21} aria-hidden="true"/>
              <span><strong>{title}</strong><small>{text}</small></span>
              <ArrowRight size={17} aria-hidden="true"/>
            </button>)}</div>
        </section>
        <div className="acting-utilities">
          <details className="acting-sources">
            <summary>Fuentes de los retratos <ChevronDown size={16} aria-hidden="true"/></summary>
            <ul>{overview.people.map(person => <li key={person.id}>{person.portraitSource ?
              <a href={person.portraitSource} target="_blank" rel="noopener noreferrer">{person.name}</a> : person.name}</li>)}</ul>
          </details>
          {user?.role === 'admin' && overview.season && <details>
            <summary>Administrar temporada de Actuación <ChevronDown size={16} aria-hidden="true"/></summary>
            <form onSubmit={event => { event.preventDefault(); if (confirmSeason) void advance(); }}>
              <Field label="Nombre de la próxima temporada"><input className="league-field" maxLength={80} required value={newSeason} onChange={event => setNewSeason(event.target.value)} /></Field>
              <label><input type="checkbox" checked={confirmSeason} onChange={event => setConfirmSeason(event.target.checked)} /> Cerrar y archivar la temporada actual</label>
              <button className={actionButton} disabled={!confirmSeason || !newSeason.trim() || busy}>Abrir nueva temporada</button>
            </form>
          </details>}
        </div>
      </>}
      {section === 'ranking' && <>
        <header className="rankings-page-heading acting-ranking-heading">
          <div><p className="ranking-eyebrow"><Trophy size={15} aria-hidden="true"/> Fan Choice · Actuación</p><h1>Ranking de Actuación</h1></div>
          <span className="ranking-season-label">{overview.season?.name ?? 'Entre temporadas'}</span>
        </header>
        <section className="league-panel acting-ranking-filters" aria-label="Filtros del ranking">
          <div><h2 id="acting-rank-country">País</h2>
            <div className="acting-country-tabs" role="group" aria-labelledby="acting-rank-country">
              {([['all', 'Todos los países'], ...countries] as const).map(([id, name]) => <button type="button"
                key={id} className={otherButton} aria-pressed={rankCountry === id} onClick={() => { setParam('pais',id); setRankCountry(id); }}>
                {id === 'all' && <Globe2 size={16} aria-hidden="true"/>}{name}
              </button>)}
            </div>
          </div>
          <div><h2 id="acting-rank-view">Clasificación</h2>
            <div className="acting-ranking-switch" role="group" aria-labelledby="acting-rank-view">
              {Object.entries(rankViews).map(([id, label]) => <button type="button" key={id} aria-pressed={rankCategory === id}
                onClick={() => { setParam('vista',id); setRankCategory(id as keyof typeof rankViews); }}>{label}</button>)}
            </div>
          </div>
        </section>
        {!archivedSeasons.length && param('archivo') && <p role="status">Aún no hay temporadas cerradas de Actuación.</p>}
        {archivedSeasons.length > 0 && <details className="acting-ranking-archive" open={!!archive || param('archivo')==='1'}>
          <summary>Archivo de temporadas <ChevronDown size={16} aria-hidden="true"/></summary>
          <div className="acting-actions">{[{ id: '', name: activeSeason?.name ?? 'Entre temporadas' }, ...archivedSeasons].map(season =>
            <button type="button" key={season.id} className={otherButton} aria-pressed={archive === season.id}
              onClick={() => {
                if (archive===season.id) return;
                const params = new URLSearchParams({pais:rankCountry,vista:rankCategory,archivo:'1'});
                if (season.id) params.set('temporada',season.id);
                visit('/actuacion/ranking?'+params,false);
                setOverview(undefined);
                setArchive(season.id);
              }}>{season.name}</button>)}</div>
        </details>}
        {archive && overview.season?.id === archive && overview.season.closedAt &&
          <Suspense fallback={<LoadingSkeleton/>}><ActingSeasonGala overview={overview}/></Suspense>}
        <div className={`acting-boards${rankCategory === 'split' ? ' acting-boards--split' : ''}`} aria-busy={loading}>
          {rankCategory === 'split' ? <>{top('male')}{top('female')}</> : top(rankCategory)}
        </div>
      </>}
      {section === 'periodic' && <section className="acting-periodic" aria-labelledby="acting-periodic-title">
        <header className="section-heading"><div><p className="eyebrow">Actuación · Votaciones especiales</p>
          <h1 id="acting-periodic-title">Votaciones especiales</h1></div>{overview.season && <span>{overview.season.name}</span>}</header>
        <div className="periodic-mode-tabs acting-period-modes" role="group" aria-label="Votaciones especiales">
          {(['weekly', 'ultimate', 'monthly'] as const).map(kind => <button type="button" key={kind} className={ballot === kind ? 'selected' : ''}
            aria-pressed={ballot === kind} disabled={busy} onClick={() => { navigate(section,kind); }}>
            <strong>{kind === 'monthly' ? 'Favorito Mensual' : labels[kind]}</strong>
            <span>{kind === 'monthly' ? 'Cada día 1' : kind === 'ultimate' ? 'Global · Cada lunes' : 'Por país · Cada lunes'}</span>
          </button>)}
        </div>
        {mine && <ActingPeriod kind={ballot === 'monthly' || ballot === 'ultimate' ? ballot : 'weekly'} week={mine.week} month={mine.month} cap={cap} reserve={reserve}/>}
      </section>}
      {(section === 'daily' || section === 'periodic') && <section className="league-panel acting-section acting-vote-panel">
        {section === 'daily' && <h1>{ballot === 'holiday' && gift ? holiday.title : labels[ballot]}</h1>}
        {section === 'daily' && mine && (mine.opening || mine.birthday || gift) && <div className="acting-actions">
          {(['daily', ...(gift ? ['holiday'] : []), ...(mine.opening ? ['opening'] : []), ...(mine.birthday ? ['birthday'] : [])] as ActingBallot[])
            .map(kind => <button key={kind} type="button" className={ballot === kind ? actionButton : otherButton}
              disabled={busy} aria-pressed={ballot === kind} onClick={() => { navigate(section,kind); }}>{kind === 'holiday' ? holiday?.title : labels[kind]}</button>)}
        </div>}
        {!user ? <button type="button" className={actionButton} onClick={onLogin}>Entrar para votar</button> : mine && <>
          {scopes}
          {!voteOpen ? <p>Esta votación especial está cerrada.</p> : saved ? <div className="acting-saved"><h2>Voto registrado</h2><p role="status">Ya guardaste tu selección en esta categoría.</p>{awardsList(mine.ballots?.[ballotKey] ?? [])}</div> : <>
            {section === 'daily' && <p>{ballot === 'opening' ? 'Elige a todas las personas que quieras. Cada una recibe 5 puntos.' :
              `Hasta ${cap} ${cap === 1 ? 'persona' : 'personas'}.`}
              {(ballot === 'birthday' || ballot === 'holiday') && ` Cada persona recibe ${votePoints(0)} puntos. Guarda una vez por categoría${ballot === 'birthday' ? ' y país' : ', sin distinción de país'}. Hasta las 23:59 de Panamá.`}
              {ballot === 'daily' && ` ${votePoints(0)} pts para el primer puesto${cap > 1 ? ` y ${votePoints(cap - 1)} para el puesto ${cap}. Cada puesto vale menos que el anterior` : ''}.`}</p>}
            <DraftNote present={Boolean(selected.length || extra.length)}
              stored={(!selected.length || mainDraft.stored) && (!extra.length || discoveryDraft.stored)}/>
            {reserve > 0 && <div className="acting-actions"><button type="button" className={otherButton} aria-pressed={!discover} onClick={() => setDiscover(false)}>Voto principal ({selected.length}/{cap - reserve})</button>
              <button type="button" className={otherButton} aria-pressed={discover} onClick={() => setDiscover(true)}>Descubrimiento ({extra.length}/{reserve})</button></div>}
            {discover && <p>Apoya a quienes recibieron menos votos en las últimas cuatro semanas. Cada selección suma 20 puntos.</p>}
            {picks(
              discover ? pool.filter(person => mine.discovery.includes(person.id) && !selected.includes(person.id) && matches(person.name)) :
                pool.filter(person => !extra.includes(person.id) && matches(person.name)),
              discover ? extra : selected, discover ? reserve : cap - reserve, discover ? setExtra : setSelected,
              discover ? () => 20 : votePoints,
              <button type="button" className={actionButton} disabled={busy || loading || !selected.length && !extra.length}
                onClick={() => setReview(ballotKey)}>
                {busy ? 'Guardando…' : 'Guardar selección'}
              </button>)}
          </>}
        </>}
      </section>}
      {section === 'dice' && <>
        {rollHoliday?.kind === 'roll' && <div className="acting-actions">
          <button type="button" className={festive ? otherButton : actionButton} aria-pressed={!festive} disabled={busy} onClick={() => navigate('dice')}>Suerte diaria</button>
          <button type="button" className={festive ? actionButton : otherButton} aria-pressed={festive} disabled={busy} onClick={() => navigate('dice', undefined, true)}>{rollHoliday.title}</button>
        </div>}
        <section className="league-panel daily-luck-intro">
          <div><h1>{festive ? rollHoliday?.title : 'Suerte diaria'}</h1>
            <p>Con 4, 5 o 6 eliges a quién apoyar. Con 1, 2 o 3 los puntos se reparten por sorteo.</p>
            <p>Dos actores y dos actrices por país reciben <strong>{festive ? rollHoliday?.points : 15} puntos cada uno</strong>.</p>
            {festive ? <p>Esta tirada extra es independiente de la diaria. Úsala antes de medianoche en Panamá.</p> : <p>Los puntos del dado priorizan participantes que tu cuenta aún no premió desde el lunes.</p>}
            {!user ? <button type="button" className={actionButton} onClick={onLogin}>Entrar para tirar</button> :
              mine?.seasonId && !dice && <button type="button" className={actionButton} disabled={busy || loading}
                onClick={() => void save({ kind: 'roll', festive }, 'Tu tirada quedó registrada.')}>Tirar el dado</button>}
          </div>
          <LuckDie face={dice?.face} animate={animateDice}/>
        </section>
        {dice?.pending && diceScope && <section className="league-panel acting-section">
          <h2>Elige a quién apoyar</h2><p>{selected.length} de {diceQuota} selecciones. Confirma antes de medianoche en Panamá.</p>
          <div className="acting-country-tabs" role="group" aria-label="País y categoría del dado">
            {diceScopes.map((scope, index) => <button type="button" key={`${scope.country}-${scope.category}`}
              className={otherButton} aria-pressed={diceScope === scope} disabled={busy}
              onClick={() => { setDiceScopeIndex(index); setQuery(''); }}>
              {actingCountries[scope.country]} · {genders[scope.category]} ({selected.filter(id => belongsTo(id, scope)).length}/{scope.quota})
            </button>)}
          </div>
          {searchPeople}
          {picks(dicePool.filter(person => matches(person.name)), diceSelected, diceScope.quota,
            ids => setSelected(current => [...current.filter(id => !belongsTo(id, diceScope)), ...ids]))}
          <DraftNote present={selected.length > 0} stored={diceDraft.stored}/>
          <button type="button" className={actionButton} disabled={busy || loading || selected.length !== diceQuota}
            onClick={() => void save({ kind: 'claim', festive, ids: selected }, 'Puntos del dado guardados.')}>Confirmar puntos</button>
        </section>}
        {dice && !dice.pending && <section className="league-panel acting-section">
          <h2>{dice.face < 4 ? 'El sorteo repartió tus puntos' : 'Tus puntos están repartidos'}</h2>
          <div className="acting-dice-results">{countries.filter(([id]) => diceScopes.some(scope => scope.country === id)).map(([id, name]) =>
            <section className="acting-dice-country" key={id}><h3>{name}</h3>
              {diceScopes.filter(scope => scope.country === id).map(scope => <div key={scope.category}><h4>{genders[scope.category]}</h4>
                {awardsList(dice.awards.filter(award => belongsTo(award.id, scope)))}</div>)}
            </section>)}</div>
        </section>}
      </>}
      {gamesActive && <GameNavigation options={actingGames} active={section} onChange={id => navigate(id)} disabled={busy}/>}
      {section === 'activities' && <section className="league-panel acting-section" aria-labelledby="acting-activities">
        <h2 id="acting-activities">Actividades</h2>
        <div className="acting-actions" role="group" aria-label="Actividad semanal">
          {(Object.keys(activityNames) as ActingActivity[]).map(kind =>
            <button key={kind} type="button" className={activity === kind ? actionButton : otherButton} aria-pressed={activity === kind}
              disabled={busy} onClick={() => { setParam('prediccion',kind==='prediction'?'1':'0'); setActivity(kind); resetSelection(); }}>{activityNames[kind]}</button>)}
        </div>
        {activity === 'country-discovery' ? <p>
          Cada semana rota el país. Dale {actingActivityPoints['country-discovery']} puntos a un intérprete fuera de su Top 10 mixto.
        </p> : <p>
          Predice quién subirá más puestos en el ranking mixto de su país. Si aciertas, recibe {actingActivityPoints.prediction} puntos al terminar la semana.
        </p>}
        <p>Una elección por cuenta. La semana cierra el lunes a las 00:00, hora de Panamá.</p>
        {!user ? <button type="button" className={actionButton} onClick={onLogin}>Entrar para participar</button> :
          mine?.activities ? (() => {
            const games = mine.activities;
            const options = activity === 'country-discovery' ? games.discovery : games.prediction;
            const selectedCountry = activity === 'country-discovery' ? games.discovery.country : activityCountry;
            const eligible = options.eligible.flatMap(id => {
              const person = people.get(id);
              return person?.country === selectedCountry && matches(person.name) ? [person] : [];
            });
            const choice = people.get(localSelection[0]);
            const previous = activity === 'prediction' ? games.prediction.previous : null;
            return <>
              {activity === 'country-discovery' && <h2>{actingCountries[games.discovery.country]}</h2>}
              {previous && <p>Predicción de la semana del {previous.week} · {people.get(previous.id)?.name ?? 'Intérprete'} ·
                {previous.won ? ` +${actingActivityPoints.prediction} puntos` : ' Sin premio'}</p>}
              {options.selected ? <p role="status">Elección guardada · {people.get(options.selected)?.name}</p> : <>
                {activity === 'prediction' && <div className="acting-country-tabs" role="group" aria-label="País de la predicción">
                  {countries.map(([key, label]) => <button key={key} type="button" className={otherButton}
                    aria-pressed={activityCountry === key} onClick={() => { setActivityCountry(key); setQuery(''); setLocalSelection([]); }}>
                    {label}</button>)}
                </div>}
                {searchPeople}
                {eligible.length ? <div className="acting-choices">{eligible.map(person =>
                  <button key={person.id} type="button" className="acting-choice" disabled={busy} aria-pressed={choice?.id === person.id}
                    onClick={() => setLocalSelection([person.id])}>{portrait(person)}<span>{person.name}<small> · {genders[person.category]}</small></span></button>)}
                </div> : <p>No hay intérpretes disponibles con estos filtros.</p>}
                <button type="button" className={actionButton} disabled={busy || loading || !choice || !options.eligible.includes(choice.id)}
                  onClick={() => { if (choice) void save({ kind: activity, id: choice.id, week: games.week }, 'Elección guardada.'); }}>
                  {choice ? `Confirmar a ${choice.name}` : 'Confirma tu elección'}
                </button>
              </>}
            </>;
          })() : <p>{loading ? 'Cargando actividades…' : 'Las actividades requieren una temporada activa.'}</p>}
      </section>}
      {(section === 'match' || section === 'duels') && <Suspense fallback={<LoadingSkeleton/>}>
        <WeeklyGame key={section} league={section === 'match' ? 'acting' : 'acting-duels'} signedIn={!!user} onLogin={onLogin} onAward={() => { matchRankingDirty.current = true; }}/>
      </Suspense>}
      {section === 'bingo' && <Suspense fallback={<LoadingSkeleton/>}>
        <Bingo league="acting" signedIn={!!user} onLogin={onLogin} onAward={() => { matchRankingDirty.current = true; }}/>
      </Suspense>}
      {section === 'watch' && <section className="league-panel acting-section"><h1><Film size={25}/> Vistos</h1>
        <p>Puedes agregar películas y series de cualquier año. Para sumar puntos debes haberlas terminado entre el 1 de octubre de 2026 y el 31 de octubre de 2027.</p>
        {!user ? <button type="button" className={actionButton} onClick={onLogin}>Entrar para registrar</button> : mine && <>
          <Field label="Buscar título o participante"><input className="league-field" type="search" value={query} onChange={event => setQuery(event.target.value)} /></Field>
          <Field label="Obra"><select className="league-field" value={workId} disabled={busy} onChange={event => { setWorkId(event.target.value); setSelected([]); }}>
            <option value="">Selecciona una obra</option>{watchedWorks.filter(entry => entry.id === workId || matches(entry.title) || entry.cast.some(id => matches(people.get(id)?.name ?? '')))
              .map(entry => <option key={entry.id} value={entry.id}>{entry.title} ({entry.year}){entry.season && ` · T${entry.season}`}{mine.watched.includes(entry.id) ? ' · Registrada' : ''}</option>)}</select></Field>
          {!watchedWorks.length && <p>Todavía no hay obras registradas para este periodo.</p>}
          {work && <WatchPanel key={work.id + (view?.mode ?? '')} work={work} record={view} today={mine.date}
            busy={busy || loading} people={people} save={save} />}
          {!!history.length && <details open={history.some(item => item.editable)}>
            <summary>Mi historial · {history.length} obras · {history.filter(item => item.editable).length} por completar</summary>
            {history.slice().sort((a,b) => Number(b.editable) - Number(a.editable) || b.registered.localeCompare(a.registered)).map(item => {
              const title = watchedWorks.find(candidate => candidate.id === item.workId);
              return <button type="button" key={item.workId} disabled={busy} className="watch-line" onClick={() => {
                setQuery(''); setWorkId(item.workId);
                requestAnimationFrame(() => document.querySelector('.watch-panel')?.scrollIntoView({ block: 'center' }));
              }}>
                <span>{title?.title ?? item.workId}{title?.season && ' · T' + title.season} · {item.watchedOn ?? item.registered}</span>
                <b>{item.mode ? modes[item.mode].badge : item.editable ? 'Completar registro' : 'Archivo'}
                  {item.favoriteId && ' · ★ ' + people.get(item.favoriteId)?.name}</b>
              </button>;
            })}
          </details>}
        </>}
        {user && <details><summary>Agregar una obra al catálogo</summary>
          <form onSubmit={event => { event.preventDefault(); void addWork(); }}>
            <p>Escribe la fecha original de estreno o del episodio final, aunque sea de 2018. Después de guardar la obra podrás indicar cuándo la terminaste.</p>
            <div className="acting-filters">
              <Field label="Título"><input className="league-field" required maxLength={120} value={workForm.title} onChange={e => setWorkForm({ ...workForm, title: e.target.value })} /></Field>
              <div className="release-date">
                <Field label={workForm.season ? 'Fecha del episodio final' : 'Fecha de estreno de la película'}>
                  {manualRelease
                    ? <input className="league-field" required type="text" inputMode="numeric" placeholder="DD/MM/AAAA"
                        maxLength={10} value={workForm.countedOn} onChange={e => setWorkForm({ ...workForm, countedOn: e.target.value })} />
                    : <input className="league-field" required type="date" min="1888-01-01" max="2200-12-31"
                        value={workForm.countedOn} onChange={e => setWorkForm({ ...workForm, countedOn: e.target.value })} />}
                </Field>
                <button type="button" onClick={() => {
                  const iso = releaseDay(workForm.countedOn);
                  setWorkForm({ ...workForm, countedOn: manualRelease ? iso : iso.split('-').reverse().join('/') });
                  setManualRelease(!manualRelease);
                }}>{manualRelease ? 'Usar calendario' : 'Escribir fecha'}</button>
                {manualRelease && <small aria-live="polite">{releaseDay(workForm.countedOn)
                  ? releaseDay(workForm.countedOn).split('-').reverse().join('/')
                  : 'Introduce una fecha válida, por ejemplo 05032018 o 05/03/2018.'}</small>}
              </div>
              <Field label="País de la obra"><select className="league-field" value={workForm.country} onChange={e => setWorkForm({ ...workForm, country: e.target.value })}>
                {countries.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Field>
              <Field label="Temporada de la serie (vacío para películas)"><input className="league-field" type="number" min={1} max={99} value={workForm.season} onChange={e => setWorkForm({ ...workForm, season: e.target.value })} /></Field>
            </div>
            {workForm.season && <label><input type="checkbox" checked={workForm.weeklyRelease}
              onChange={event => setWorkForm({ ...workForm, weeklyRelease: event.target.checked })} /> Serie de emisión semanal (habilita «En emisión» para ambas cuentas)</label>}
            <Field label="Enlace a la ficha o al reparto acreditado"><input className="league-field" type="url" required maxLength={1000} value={workForm.source} onChange={e => setWorkForm({ ...workForm, source: e.target.value })} /></Field>
            <Field label="Busca y agrega a todos los integrantes que compiten"><input className="league-field" type="search" value={castQuery} onChange={e => setCastQuery(e.target.value)} /></Field>
            {picks(castQuery.trim() ? overview.people.filter(person => entered(person.name).includes(entered(castQuery.trim()))) :
              overview.people.filter(person => castIds.includes(person.id)), castIds, overview.people.length, setCastIds)}
            <button className={actionButton} disabled={busy || !castIds.length || !releaseDay(workForm.countedOn)}>Guardar obra</button>
          </form>
        </details>}
      </section>}
    </>}
  </div>;
}
