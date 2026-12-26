import { gender, filter } from './navigation';
import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { Check, Heart, Star, Swords, X } from 'lucide-react';
import { apiClient } from './services/apiClient';
import { ErrorNotice, userErrorFromResponse, type UserError } from './ErrorNotice';
import { duelPoints, isDuelGame, matchPoints, superMatchLimit, type GameCard, type GameCategory, type GameLeague,
  type GameState, type MatchDecision } from './types/weeklyGames';
import gamePortraits from './data/gamePortraits.json';
import './weeklyGame.css';

const genders = { male: 'Hombres', female: 'Mujeres' } as const;
const dateFormat = new Intl.DateTimeFormat('es-PA', { dateStyle: 'long', timeZone: 'America/Panama' });

const largerPortraits = new Set(gamePortraits);

function largePortrait(source: string) {
  if (largerPortraits.has(source)) {
    return source.replace(/^\/(acting\/portraits|images\/idols)\//, (_, folder: string) =>
      `/${folder.split('/')[0]}/game-portraits/`);
  }
  if (source.startsWith('https://i.scdn.co/image/')) {
    return source.replace(/ab6761610000(?:f178|5174)/, 'ab6761610000e5eb');
  }
  return source;
}

function Card({ card }: { card: GameCard }) {
  const [failedSource, setFailedSource] = useState<string>();
  const original = card.portrait;
  const large = original ? largePortrait(original) : null;
  const source = failedSource === large ? original : large;
  const [hidePhoto, setHidePhoto] = useState(false);
  return <>
    <div className="weekly-card-photo">
      <span aria-hidden="true">{card.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('')}</span>
      {source && !hidePhoto && <img key={source} src={source} alt="" decoding="async" draggable={false}
        onError={() => {
          if (source !== original) setFailedSource(source);
          else setHidePhoto(true);
        }} />}
    </div>
    <div className="weekly-card-name"><strong>{card.name}</strong><span>{card.detail}</span></div>
  </>;
}

export default function WeeklyGame({ league, signedIn, onLogin, onAward }: {
  league: GameLeague; signedIn: boolean; onLogin: () => void; onAward?: () => void;
}) {
  const duels = isDuelGame(league);
  const title = league === 'groups' ? 'Duelos de grupos' : league === 'idol-duels' ? 'Duelos de Idols'
    : league === 'acting-duels' ? 'Duelos de Actuación' : 'Match o Pass';
  const [state, setState] = useState<GameState>();
  const [category, setCategory] = useState<GameCategory>(duels ? 'duels' : gender());
  const [error, setError] = useState<UserError>();
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const lock = useRef(false);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const titleId = useId();
  const progress = state?.progress[category];
  const visibleCards = state?.category === category ? state.cards : [];
  const currentCard = visibleCards[0];

  useEffect(() => {
    if (!state) return;
    const remaining = Date.parse(state.closesAt) - Date.now();
    const timer = window.setTimeout(() => {
      setState(current => current?.closesAt === state.closesAt ? undefined : current);
      setAnnouncement('');
    }, Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [state?.closesAt]);

  async function send(next: GameCategory, play?: { card: GameCard; decision: MatchDecision | 'duel' }) {
    if (!signedIn || lock.current || (play && !state)) return;
    lock.current = true;
    if (!duels) filter('categoria',next);
    setCategory(next);
    setError(undefined);
    setBusy(true);
    const payload = play && state ? { category: next, decision: play.decision, cardId: play.card.id,
      position: state.position, week: state.week, seasonId: state.seasonId } : { category: next };
    try {
      const response = await apiClient.request<GameState>(`/weekly-games/${league}`, {
        method: 'POST', body: JSON.stringify(payload), signal: AbortSignal.timeout(20_000),
      });
      if (!response.data) {
        setError(userErrorFromResponse(response.error, response.errorCode));
        return;
      }
      setState(response.data);
      setAnnouncement(play ? play.decision === 'pass' ? `Pass guardado para ${play.card.name}.` :
        `${play.card.name} recibe ${play.decision === 'duel' ? duelPoints : matchPoints[play.decision]} puntos.` : '');
      if (play && play.decision !== 'pass') onAward?.();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function beginSwipe(event: PointerEvent<HTMLElement>) {
    if (busy || error || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function endSwipe(event: PointerEvent<HTMLElement>) {
    const origin = start.current;
    start.current = null;
    if (origin?.id !== event.pointerId || !currentCard) return;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      void send(category, { card: currentCard, decision: dx > 0 ? 'match' : 'pass' });
    }
  }

  const complete = !!progress && progress.played === progress.total;
  const roundComplete = complete && (duels || Object.keys(genders).every(gender =>
    state?.progress[gender as keyof typeof genders]?.played === state?.progress[gender as keyof typeof genders]?.total));
  const ready = !!currentCard && !error;
  return <section className="league-panel weekly-game" data-playing={ready} aria-labelledby={titleId}>
    <header className="weekly-game-header">
      {duels ? <Swords size={25} aria-hidden="true"/> : <Heart size={25} aria-hidden="true"/>}
      <div><h2 id={titleId}>{title}</h2>
        <p>{duels ? `Cinco batallas sorpresa. Elige quién gana cada duelo y dale ${duelPoints} puntos.` :
          `25 hombres y 25 mujeres. Tienes hasta ${superMatchLimit} Super Match por categoría.`}</p></div>
    </header>

    {signedIn && !duels && <div className="category-tabs weekly-game-categories" role="group" aria-label="Categoría del juego">
      {Object.entries(genders).map(([id, label]) => <button key={id} type="button"
        aria-pressed={category === id} aria-disabled={busy} className={`category-tab ${category === id ? 'is-active' : ''}`}
        onClick={() => { if (id !== category || !state) void send(id as GameCategory); }}>
        {label}{state && <small>{state.progress[id as GameCategory]?.played} / {state.progress[id as GameCategory]?.total}</small>}
      </button>)}
    </div>}

    {error && <ErrorNotice compact error={error} onRetry={() => void send(category)}/>}
    {!signedIn && <button type="button" className="league-button" onClick={onLogin}>Entrar para jugar</button>}
    {signedIn && !state && !error && <div className="weekly-game-intro">
      <p>Lunes a miércoles y jueves a domingo. Cada ronda cierra a las 23:59 del último día, hora de Panamá.</p>
      <button type="button" className="league-button" disabled={busy} onClick={() => void send(category)}>
        {busy ? 'Cargando…' : 'Abrir ronda'}
      </button>
    </div>}

    {progress && state && <div className="weekly-game-progress">
      <div><strong>{progress.played} de {progress.total} {duels ? 'duelos' : 'tarjetas'}</strong>
        {!duels && <span><Star size={15} aria-hidden="true"/> {progress.supersLeft} Super Match disponibles</span>}</div>
      <progress value={progress.played} max={progress.total} aria-label={duels ? 'Duelos completados' : 'Tarjetas respondidas'}/>
      <small>Ronda hasta el {dateFormat.format(new Date(Date.parse(state.closesAt) - 1))} a las 23:59 · Panamá</small>
    </div>}
    <p className="weekly-game-status" role="status">{busy ? (state ? 'Actualizando ronda…' : '') : announcement}</p>

    {state && complete && !error && <div className="weekly-game-finished">
      <Check size={24} aria-hidden="true"/>
      <h3>{roundComplete ? 'Completaste la ronda' : 'Completaste esta categoría'}</h3>
      <p>{roundComplete ? 'El siguiente sorteo se abre al cerrar esta ronda.' : 'Puedes continuar con la otra categoría cuando quieras.'}</p>
    </div>}
    {ready && !duels && <div className="weekly-match">
      <article key={currentCard.id} className="weekly-card weekly-swipe" aria-label={currentCard.name}
        onPointerDown={beginSwipe} onPointerUp={endSwipe} onPointerCancel={() => { start.current = null; }}>
        <Card card={currentCard}/>
      </article>
      <p className="weekly-swipe-help">Desliza a la izquierda para Pass o a la derecha para Match.</p>
      <div className="weekly-match-actions">
        <button type="button" aria-disabled={busy} onClick={() => void send(category, { card: currentCard, decision: 'pass' })}>
          <X size={20} aria-hidden="true"/><strong>Pass</strong><small>{matchPoints.pass} pts</small>
        </button>
        <button type="button" className="weekly-match-primary" aria-disabled={busy}
          onClick={() => void send(category, { card: currentCard, decision: 'match' })}>
          <Heart size={20} aria-hidden="true"/><strong>Match</strong><small>+{matchPoints.match} pts</small>
        </button>
        <button type="button" disabled={!progress?.supersLeft} aria-disabled={busy || !progress?.supersLeft}
          onClick={() => void send(category, { card: currentCard, decision: 'super' })}>
          <Star size={20} aria-hidden="true"/><strong>Super Match</strong><small>+{matchPoints.super} pts</small>
        </button>
      </div>
    </div>}
    {ready && duels && <div className="weekly-duel">
      <div className="weekly-duel-cards">
        {visibleCards.map(card => <button key={card.id} type="button" className="weekly-card"
          aria-label={`Elegir a ${card.name}`} aria-disabled={busy} onClick={() => void send(category, { card, decision: 'duel' })}>
          <Card card={card}/><span className="weekly-duel-pick">Elegir · +{duelPoints} pts</span>
        </button>)}
        <span className="weekly-versus" aria-hidden="true">VS</span>
      </div>
    </div>}
  </section>;
}
