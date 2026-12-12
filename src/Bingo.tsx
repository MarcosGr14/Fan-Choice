import { useEffect, useId, useRef, useState } from 'react';
import { CalendarDays, Check, Plus, Search, Sparkles, X } from 'lucide-react';
import { ErrorNotice, userErrorFromResponse, type UserError } from './ErrorNotice';
import { apiClient } from './services/apiClient';
import { bingoLines, bingoPoints, bingoSize, type BingoLeague, type BingoPerson, type BingoState } from './types/bingo';
import './bingo.css';

const dateLabel = new Intl.DateTimeFormat('es-PA', { dateStyle: 'long', timeZone: 'America/Panama' });
const normalize = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const pageSize = 24;

function BingoPortrait({ person }: { person: BingoPerson }) {
  const [failed, setFailed] = useState(false);
  return person.portrait && !failed
    ? <img src={person.portrait} alt="" loading="lazy" decoding="async" width="120" height="120" onError={() => setFailed(true)}/>
    : <span aria-hidden="true">{person.name.slice(0, 1)}</span>;
}

export default function Bingo({ league, signedIn, onLogin, onAward }: {
  league: BingoLeague; signedIn: boolean; onLogin: () => void; onAward?: () => void;
}) {
  const [state, setState] = useState<BingoState>();
  const [active, setActive] = useState<number>();
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [error, setError] = useState<UserError>();
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const requestPending = useRef(false);
  const title = useId();
  const question = useId();
  const search = useId();

  useEffect(() => {
    if (!state?.cells.length) return;
    const timer = window.setTimeout(() => {
      dialog.current?.close();
      setState(undefined);
    }, Math.max(0, Date.parse(state.closesAt) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [state?.closesAt, state?.cells.length]);

  async function request(personId?: string) {
    if (requestPending.current || (personId && (!state || active === undefined))) return;
    requestPending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const result = await apiClient.request<BingoState>(`/bingo/${league}`, {
        method: 'POST', signal: AbortSignal.timeout(15_000),
        body: JSON.stringify(personId ? { day: state?.day, cell: active, personId } : {}),
      });
      if (!result.data) {
        if (result.errorCode === 'BINGO_CLOSED' || result.errorCode === 'BINGO_STALE') {
          dialog.current?.close();
          setState(undefined);
        }
        setError(userErrorFromResponse(result.error, result.errorCode));
        return;
      }
      const updated = result.data;
      setState(current => ({ ...updated, people: updated.people ?? current?.people }));
      if (personId) {
        dialog.current?.close();
        onAward?.();
      }
    } finally {
      setBusy(false);
      requestPending.current = false;
    }
  }

  function chooseCell(index: number) {
    setActive(index);
    setError(undefined);
    setQuery('');
    setVisibleCount(pageSize);
    dialog.current?.showModal();
  }

  const cells = state?.cells ?? [];
  const roster = state?.people ?? [];
  const filled = cells.filter(cell => cell.answer).length;
  const lines = bingoLines.filter(line => line.every(index => cells[index]?.answer));
  const marked = new Set<number>(lines.flat());
  const needle = normalize(query.trim());
  const matches = roster.filter(person => normalize(`${person.name} ${person.detail}`).includes(needle));
  const current = active === undefined ? undefined : cells[active];

  return <section className="league-panel bingo" aria-labelledby={title}>
    <header className="bingo-header">
      <div><h2 id={title}>Bingo de {league === 'acting' ? 'Actuación' : 'Idols'}</h2>
        <p><CalendarDays size={16} aria-hidden="true"/> Miércoles 00:00 a martes 23:59 · Panamá</p></div>
      {cells.length > 0 && <div className="bingo-count"><strong>{filled} / {bingoSize}</strong><span>casillas</span></div>}
    </header>
    {!signedIn ? <button type="button" className="league-button" onClick={onLogin}>Entrar para jugar</button>
      : !cells.length && <div className="bingo-intro">
        {state && <p>Próxima ronda el <strong>{dateLabel.format(new Date(state.opensAt))}</strong>.</p>}
        <button type="button" className="league-button" disabled={busy} onClick={() => void request()}>
          {busy ? 'Abriendo…' : state ? 'Comprobar disponibilidad' : 'Abrir mi tablero'}
        </button>
      </div>}
    {error && active === undefined && <ErrorNotice error={error} compact onRetry={() => void request()}/>}
    {cells.length > 0 && <>
      <p className="bingo-guide">Cada casilla da {bingoPoints} puntos a la persona que elijas. Si la pregunta habla de un drama, un grupo o un dúo, elige a alguien relacionado.</p>
      <div className="bingo-grid">
        {cells.map(({ question, answer }, index) => {
          const person = roster.find(item => item.id === answer);
          return <button key={index} type="button" className={`bingo-cell${marked.has(index) ? ' is-lined' : ''}`}
            data-filled={Boolean(answer)} aria-label={`Casilla ${index + 1}. ${question}${person ? ` Selección: ${person.name}.` : ''}`}
            onClick={() => chooseCell(index)}>
            <span className="bingo-number">{String(index + 1).padStart(2, '0')}</span>
            {person ? <><span className="bingo-photo"><BingoPortrait key={person.id} person={person}/></span><strong>{person.name}</strong></>
              : <><span className="bingo-question">{question}</span><Plus className="bingo-add" size={17} aria-hidden="true"/></>}
          </button>;
        })}
      </div>
      <p className="bingo-status" role="status">
        {filled === bingoSize ? <><Sparkles size={20} aria-hidden="true"/> ¡Bingo completo!</>
          : lines.length > 0 ? <><Check size={18} aria-hidden="true"/> {lines.length} {lines.length === 1 ? 'línea' : 'líneas'} · Sigue llenando el tablero</>
          : null}
      </p>
    </>}
    <dialog className="league-panel bingo-picker" ref={dialog} aria-labelledby={question} onClose={() => {
      setActive(undefined);
    }} onCancel={event => { if (requestPending.current) event.preventDefault(); }}>
      {current && <>
        <div className="bingo-picker-heading">
          <h3 id={question}>{current.question}</h3>
          <button type="button" aria-label="Cerrar" disabled={busy} onClick={() => dialog.current?.close()}><X size={22}/></button>
        </div>
        {error && <ErrorNotice compact error={error} onDismiss={() => setError(undefined)}/>}
        <label htmlFor={search}>Buscar en todo el catálogo</label>
        <div className="bingo-search"><Search size={18} aria-hidden="true"/>
          <input id={search} type="search" className="league-field" value={query} onChange={event => {
            setQuery(event.target.value);
            setVisibleCount(pageSize);
          }} autoFocus/>
        </div>
        <div className="bingo-people" role="group" aria-label="Participantes">
          {matches.slice(0, visibleCount).map(person => <button key={person.id} type="button" disabled={busy}
            aria-pressed={current.answer === person.id} onClick={() => void request(person.id)}>
            <span className="bingo-person-photo"><BingoPortrait person={person}/></span>
            <span><strong>{person.name}</strong><small>{person.detail}</small></span>
            {current.answer === person.id && <Check size={16} aria-hidden="true"/>}
          </button>)}
        </div>
        {matches.length === 0 && <p>No hay coincidencias.</p>}
        {matches.length > visibleCount && <button className="bingo-more" type="button"
          onClick={() => setVisibleCount(count => count + pageSize)}>Ver más · {visibleCount} de {matches.length}</button>}
      </>}
    </dialog>
  </section>;
}
