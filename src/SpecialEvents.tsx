import { ballotDraftKey } from './useBallotDraft';
import { useLuckDraft } from './useLuckDraft';
import { DraftNote } from './DraftNote';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Cake, Dices, Gift, X } from 'lucide-react';
import { ErrorNotice, toUserError, type UserError } from './ErrorNotice';
import { IdolPortrait } from './IdolPortrait';
import { ApiRequestError, apiClient } from './services/apiClient';
import { dailyLuckGroups, type LuckCatalog, type LuckGroup, type LuckSelections } from './types/dailyLuck';
import type { CatalogCelebration, SpecialEvent, SpecialEventsStatus } from './types/specialEvents';

const emptyCelebrations: CatalogCelebration[] = [];
const storageKey = 'fan-choice-seen-celebrations';

function CelebrationList({ events }: { events: CatalogCelebration[] }) {
  return <ul className="celebration-list">{events.map(event => <li key={event.id}>
    {event.kind === 'idol' ? <IdolPortrait idol={{ id: event.targetId, name: event.name }}/> :
      event.imageUrl ? <img src={event.imageUrl} alt="" width={42} height={42} loading="lazy"/> : <Gift aria-hidden="true"/>}
    <div><strong>{event.name}</strong><small>{event.kind === 'idol' ? 'Cumpleaños' : 'Aniversario de debut'}</small></div>
    <strong>+{event.points} pts</strong>
  </li>)}</ul>;
}

export function CelebrationNotice({ events = emptyCelebrations, canPrompt }: { events?: CatalogCelebration[]; canPrompt: boolean }) {
  const [announced, setAnnounced] = useState<CatalogCelebration[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const element = dialog.current;
    if (!events.length || !canPrompt || !element || element.open || document.visibilityState === 'hidden') return;
    const pending = events.filter(event => {
      if (seen.current.has(event.id)) return false;
      try { return !localStorage.getItem(`${storageKey}:${event.id}`); } catch { return true; }
    });
    if (!pending.length) return;
    setAnnounced(pending);
    element.showModal();
    for (const event of pending) {
      seen.current.add(event.id);
      try { localStorage.setItem(`${storageKey}:${event.id}`, '1'); } catch { /* in-memory fallback */ }
    }
  }, [events, canPrompt]);

  return <>
    {events.length > 0 && <details className="league-panel event-celebrations">
      <summary><Cake size={19} aria-hidden="true"/> Celebraciones de hoy <span>{events.length}</span></summary>
      <CelebrationList events={events}/>
    </details>}
    <dialog ref={dialog} className="league-panel event-dialog" aria-labelledby="celebration-title"
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="event-heading"><h2 id="celebration-title">Hoy celebramos a</h2>
        <button type="button" className="hero-secondary-action" aria-label="Cerrar aviso" onClick={() => dialog.current?.close()}><X size={18}/></button>
      </div>
      <CelebrationList events={announced}/>
      <button type="button" className="league-button" onClick={() => dialog.current?.close()}>Entendido</button>
    </dialog>
  </>;
}

async function requestEvents(body?: object) {
  const response = await apiClient.request<SpecialEventsStatus>('/special-events', body ? {
    method: 'POST', body: JSON.stringify(body),
  } : undefined);
  if (!response.data) throw new ApiRequestError(response.error || 'No se pudo cargar el evento.', response.errorCode || 'EVENT');
  return response.data;
}

function EventCard({ event, catalog, busy, play, draftKey }: {
  event: SpecialEvent; catalog: LuckCatalog; busy: boolean; draftKey: string | null;
  play: (action: 'roll' | 'select', selections?: LuckSelections) => void;
}) {
  const [group, setGroup] = useState<LuckGroup>('maleArtists');
  const [search, setSearch] = useState('');
  const draft = useLuckDraft(draftKey);
  const selection = draft.selections;
  const options = catalog[group].filter(item => `${item.name} ${item.detail ?? ''}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const selected = new Set(Object.values(selection).flat());
  const groupCount = dailyLuckGroups.find(item => item.key === group)!.count;
  const limit = event.kind === 'roll' ? groupCount : event.maxPerCategory;
  const saved = event.entry?.selections;
  const face = event.entry?.face;
  const canSave = event.kind === 'gift' ? selected.size > 0 : dailyLuckGroups.every(({ key, count }) => selection[key].length === count);

  useEffect(() => { if (saved) draft.clear(); }, [Boolean(saved), draftKey]);

  function toggle(id: string) {
    draft.set(group, items => {
      if (items.includes(id)) return items.filter(value => value !== id);
      if ((limit !== null && items.length >= limit) || selected.has(id)) return items;
      return [...items, id];
    });
  }

  return <article className="league-panel special-event-card">
    <header className="event-heading">
      <div className="event-title">{event.kind === 'roll' ? <Dices aria-hidden="true"/> : <Gift aria-hidden="true"/>}<h2>{event.title}</h2></div>
      <strong>+{event.points} pts por selección</strong>
    </header>
    {event.kind === 'roll' && <p>Si sale 4, 5 o 6, elige un artista y dos idols por categoría. Si sale 1, 2 o 3, el dado reparte los puntos al azar.</p>}
    {event.kind === 'gift' && <p>{event.maxPerCategory ? `Elige hasta ${event.maxPerCategory} por categoría.` : 'Elige a quienes quieras de las cuatro categorías.'} Cada artista o idol recibe los puntos una vez en este voto.</p>}
    {face && <p className="event-roll-result" role="status"><span aria-hidden="true">{['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'][face - 1]}</span> Salió {face} · {face >= 4 ? 'Tirada ganadora' : 'Puntos repartidos al azar'}</p>}
    {saved ? <>
      <p role="status"><strong>Puntos guardados</strong></p>
      <ul className="event-recipients">{dailyLuckGroups.map(({ key, label }) => saved[key].length > 0 && <li key={key}>
        <strong>{label}</strong><span>{saved[key].map(id => catalog[key].find(item => item.id === id)?.name ?? id).join(', ')}</span>
      </li>)}</ul>
    </> : event.kind === 'roll' && !face ?
      <button type="button" className="league-button" disabled={busy} onClick={() => play('roll')}>Tirar el dado especial</button> :
      <form onSubmit={e => { e.preventDefault(); if (canSave) play('select', selection); }}>
        <fieldset disabled={busy}>
          <legend className="sr-only">Elige los destinatarios</legend>
          <DraftNote stored={draft.stored} present={draft.present}/>
          <div className="event-category-controls">{dailyLuckGroups.map(({ key, label }) =>
            <button key={key} type="button" className={group === key ? 'event-category is-active' : 'event-category'}
              aria-pressed={group === key} onClick={() => { setGroup(key); setSearch(''); }}>
              {label} <span>{selection[key].length}</span>
            </button>)}</div>
          <label className="event-search"><span>Buscar en la categoría</span><input type="search" className="league-field"
            value={search} onChange={e => setSearch(e.target.value)}/></label>
          {limit === null && <button type="button" className="event-select-all" disabled={!options.length}
            onClick={() => draft.set(group, previous => {
              const elsewhere = new Set(dailyLuckGroups.filter(item => item.key !== group).flatMap(item => selection[item.key]));
              return [...new Set([...previous, ...options.filter(item => !elsewhere.has(item.id)).map(item => item.id)])];
            })}>Seleccionar {search.trim() ? 'resultados visibles' : 'toda la categoría'}</button>}
          <div className="event-candidates">{options.length ? options.map(item => {
            const checked = selection[group].includes(item.id);
            const unavailable = !checked && (selected.has(item.id) || (limit !== null && selection[group].length >= limit));
            return <label key={item.id} className="event-candidate"><input type="checkbox" checked={checked} disabled={unavailable}
              onChange={() => toggle(item.id)}/><span>{item.name}{item.detail && <small>{item.detail}</small>}</span></label>;
          }) : <p>No hay coincidencias.</p>}</div>
        </fieldset>
        <button type="submit" className="league-button" disabled={!canSave || busy}>Confirmar {selected.size} {selected.size === 1 ? 'selección' : 'selecciones'}</button>
      </form>}
  </article>;
}

export function SpecialEventVoting({ account, onSaved }: { account: string; onSaved: () => void }) {
  const signedIn = Boolean(account);
  const [status, setStatus] = useState<SpecialEventsStatus | null>(null);
  const [error, setError] = useState<UserError | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const version = useRef(0);
  const refresh = useCallback(async () => {
    if (!signedIn || lock.current || document.visibilityState === 'hidden') return;
    const current = ++version.current;
    try {
      const data = await requestEvents();
      if (version.current === current) { setStatus(data); setError(null); }
    } catch (cause) { if (version.current === current) setError(toUserError(cause)); }
  }, [signedIn]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      version.current++;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [refresh]);

  async function play(eventId: string, action: 'roll' | 'select', selections?: LuckSelections) {
    if (lock.current || !status?.seasonId) return;
    lock.current = true;
    version.current++;
    setBusy(true);
    setError(null);
    try {
      const data = await requestEvents({ eventId, action, selections, seasonId: status.seasonId });
      setStatus(data);
      onSaved();
    } catch (cause) { setError(toUserError(cause)); }
    finally { lock.current = false; setBusy(false); }
  }

  if (!error && (!status?.events.length || !status.catalog)) return null;
  const catalog = status?.catalog;
  return <section className="special-events" aria-label="Eventos especiales">
    {error && <ErrorNotice compact error={error} onRetry={() => void refresh()}/>}
    {catalog && status!.events.map(event => <EventCard key={`${status!.seasonId}:${event.id}`} event={event} catalog={catalog} busy={busy}
      draftKey={ballotDraftKey(account, status!.seasonId, 'music-event', event.id)}
      play={(action, selections) => void play(event.id, action, selections)}/>)}
  </section>;
}
