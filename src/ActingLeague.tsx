import { cloneElement, useEffect, useId, useMemo, useRef, useState, type ReactElement } from 'react';
import { ArrowLeft, ArrowRight, Cake, ChevronDown, Clapperboard, Dices, Film, Heart, Trophy } from 'lucide-react';
import { ErrorNotice, toUserError } from './ErrorNotice';
import { LoadingSkeleton } from './LoadingSkeleton';
import { apiClient, ApiRequestError } from './services/apiClient';
import { actingBands, actingCap, actingCountries, discoveryCap, type ActingAction, type ActingBallot, type ActingCategory,
  type ActingCountry, type ActingOverview, type ActingPerson, type ActingStatus } from './types/acting';
import './acting.css';

const sections = { home: 'Inicio', ranking: 'Ranking', daily: 'Votar', periodic: 'Mega Voto', dice: 'Suerte diaria', watch: 'Vistos' } as const;
type Section = keyof typeof sections;
const labels: Record<ActingBallot, string> = { daily: 'Voto diario', weekly: 'Mega Voto Semanal', monthly: 'Fav Mensual',
  opening: 'Favoritos de apertura', birthday: 'Voto de cumpleaños' };
const genders = { male: 'Actores', female: 'Actrices', all: 'Todos' };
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
function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return <div className="acting-field"><label htmlFor={id}>{label}</label>{cloneElement(children, { id })}</div>;
}

export default function ActingLeague({ user, onLogin, onExit }: {
  user: { id: string; role: string } | null; onLogin: () => void; onExit: () => void;
}) {
  const [section, setSection] = useState<Section>('home');
  const [overview, setOverview] = useState<ActingOverview>();
  const [mine, setMine] = useState<ActingStatus>();
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const mutating = useRef(false);
  const [country, setCountry] = useState<ActingCountry>('KR');
  const [category, setCategory] = useState<ActingCategory>('male');
  const [rankCountry, setRankCountry] = useState<ActingCountry | 'all'>('all');
  const [rankCategory, setRankCategory] = useState<ActingCategory | 'all' | 'split'>('split');
  const [archive, setArchive] = useState('');
  const [ballot, setBallot] = useState<ActingBallot>('daily');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const [discover, setDiscover] = useState(false);
  const [workId, setWorkId] = useState('');
  const [workForm, setWorkForm] = useState({ title: '', year: '', country: 'KR', season: '', source: '' });
  const [castQuery, setCastQuery] = useState('');
  const [castIds, setCastIds] = useState<string[]>([]);
  const [newSeason, setNewSeason] = useState('');
  const [confirmSeason, setConfirmSeason] = useState(false);
  const seenCelebrations = useRef(new Set<string>());
  const [prompts, setPrompts] = useState<ActingOverview['celebrations']>([]);
  const celebrationDialog = useRef<HTMLDialogElement>(null);
  const [reload, setReload] = useState(0);
  const people = useMemo(() => new Map(overview?.people.map(person => [person.id, person])), [overview?.people]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(undefined);
    void (async () => {
      try {
        const data = await request<ActingOverview>(archive ? '/acting?season=' + encodeURIComponent(archive) : '/acting');
        if (!active) return;
        setOverview(data);
        if (data.available && user) {
          const status = await request<ActingStatus>('/acting/me');
          if (active) setMine(status);
        }
      } catch (failure) {
        if (active) setError(failure);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [user?.id, reload, archive]);
  useEffect(() => { setSelected([]); setExtra([]); }, [mine?.date, mine?.seasonId]);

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
    setSelected([]); setExtra([]); setQuery(''); setDiscover(false); setNotice(''); setError(undefined);
  }
  function navigate(next: Section, kind?: ActingBallot) {
    if (busy) return;
    resetSelection();
    setSection(next);
    setArchive('');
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
      setMine(status);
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
        ...workForm, year: Number(workForm.year), season: workForm.season ? Number(workForm.season) : null, cast: castIds,
      });
      setWorkForm({ title: '', year: '', country: 'KR', season: '', source: '' });
      setCastIds([]); setCastQuery(''); setQuery(''); setWorkId(result.id); setSelected([]);
      setNotice('La obra ya se puede registrar como vista.');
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
    const entries = ranked(filter, rankCountry).slice(0, 10);
    return <section className="league-panel acting-board" data-category={filter}>
      <header><h2>{filter === 'all' ? 'Clasificación mixta' : genders[filter]}</h2><span>Top 10</span></header>
      {!entries.length ? <p>Todavía no hay participantes en esta categoría.</p> : <ol>
        {entries.map(({ person, points }, index) => <li key={person.id}><span className="acting-position">{String(index + 1).padStart(2, '0')}</span>
          {portrait(person)}<div><strong>{person.name}</strong><small>{actingCountries[person.country]}</small></div>
          <b className="acting-points">{points.toLocaleString('es-PA')} <small>pts</small></b></li>)}</ol>}
    </section>;
  }

  const pool = overview?.people.filter(person => person.country === country && person.category === category) ?? [];
  const entered = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const matches = (value: string) => entered(value).includes(entered(query.trim()));
  const cap = Math.min(pool.length, actingCap(country, category, ballot));
  const reserve = ballot === 'weekly' ? discoveryCap(cap) : 0;
  const period = ballot === 'daily' || ballot === 'birthday' ? mine?.date : ballot === 'weekly' ? mine?.week : ballot === 'monthly' ? mine?.month : 'season';
  const saved = mine?.submitted.includes(`${mine.seasonId}:${ballot}:${period}:${country}:${category}`);
  const voteOpen = mine && (ballot !== 'opening' || mine.opening) && (ballot !== 'birthday' || mine.birthday);
  const dice = mine?.dice;
  const dicePool = overview?.people.filter(person => person.country === dice?.country && person.category === dice?.category && !mine?.diceExcluded.includes(person.id)) ?? [];
  const work = overview?.works.find(entry => entry.id === workId);
  const watchPoints = work?.season === null ? 10 : 15;
  const watchCap = Math.min(3, Math.floor((mine?.watchRemaining ?? 0) / watchPoints));
  const actionButton = 'league-button acting-primary';
  const otherButton = 'acting-secondary';
  const seasonLinks = [
    ...(mine?.opening ? [{ title: labels.opening, text: 'Elige a tus favoritos de la temporada.', icon: Heart, open: () => navigate('daily', 'opening') }] : []),
    ...(mine?.birthday ? [{ title: labels.birthday, text: 'Reparte tus puntos de cumpleaños.', icon: Cake, open: () => navigate('daily', 'birthday') }] : []),
    { title: sections.periodic, text: 'Votación semanal y favorito del mes.', icon: Trophy, open: () => navigate('periodic') },
    { title: sections.dice, text: 'Una tirada para repartir puntos.', icon: Dices, open: () => navigate('dice') },
    { title: sections.watch, text: 'Registra películas y temporadas terminadas.', icon: Film, open: () => navigate('watch') },
  ];
  const picks = (list: ActingPerson[], selection: string[], limit: number, setSelection: (ids: string[]) => void, points?: (rank: number) => number) => <>
    {selection.length > 0 && <ol className="acting-selection" aria-label="Orden de la selección">{selection.map((id, index) =>
      <li key={id}><span>{people.get(id)?.name} {points ? <small>· {points(index)} pts</small> : null}</span>
        <button type="button" disabled={busy || !index} onClick={() => { const next = [...selection]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; setSelection(next); }}
          aria-label={`Subir a ${people.get(id)?.name}`}>↑</button>
        <button type="button" disabled={busy} onClick={() => setSelection(selection.filter(value => value !== id))} aria-label={`Quitar a ${people.get(id)?.name}`}>×</button></li>)}</ol>}
    <div className="acting-choices">{list.map(person => {
      const rank = selection.indexOf(person.id);
      return <button key={person.id} type="button" className="acting-choice" aria-pressed={rank >= 0} disabled={busy || (rank < 0 && selection.length >= limit)}
        onClick={() => setSelection(rank >= 0 ? selection.filter(id => id !== person.id) : [...selection, person.id])}>
        {portrait(person)}<span>{person.name}</span>{rank >= 0 && <strong>#{rank + 1}</strong>}</button>;
    })}</div>
    {list.length === 0 && <p>No hay coincidencias.</p>}
  </>;
  const scopes = <div className="acting-filters">
    <Field label="País"><select className="league-field" value={country} disabled={busy} onChange={event => { resetSelection(); setCountry(event.target.value as ActingCountry); }}>
      {countries.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Field>
    <Field label="Categoría"><select className="league-field" value={category} disabled={busy} onChange={event => { resetSelection(); setCategory(event.target.value as ActingCategory); }}>
      <option value="male">Actores</option><option value="female">Actrices</option></select></Field></div>;
  const searchPeople = <Field label="Buscar por nombre"><input className="league-field" type="search" value={query} onChange={event => setQuery(event.target.value)} /></Field>;
  function votePoints(rank: number) {
    if (ballot === 'opening' || ballot === 'birthday') return ballot === 'opening' ? 5 : 30;
    return actingBands[ballot][rank === 0 ? 0 : rank < 5 ? 1 : 2];
  }

  return <div className="acting">
    <nav className="acting-nav" aria-label="Navegación de Actuación">
      <button type="button" className="acting-back" onClick={onExit}><ArrowLeft size={16} aria-hidden="true"/> Música</button>
      <ul className="acting-nav-links">{Object.entries(sections).map(([id, title]) =>
        <li key={id}><button type="button" aria-current={section === id ? 'page' : undefined}
          disabled={busy} onClick={() => navigate(id as Section)}>{title}</button></li>)}</ul>
    </nav>
    {error !== undefined && <div id="acting-error"><ErrorNotice error={toUserError(error)} onDismiss={() => setError(undefined)} onRetry={() => setReload(value => value + 1)}/></div>}
    {notice && <p className="league-panel" role="status">{notice}</p>}
    {loading && !overview && <LoadingSkeleton />}
    {overview?.available === false && <section className="league-panel acting-section"><h1>Actuación</h1><p>La liga está pendiente de activación.</p></section>}
    {overview?.available && <>
      <dialog className="league-panel acting-dialog" aria-labelledby="acting-birthday-title" ref={celebrationDialog} onClose={dismissCelebration}>
        <Cake size={30}/><h2 id="acting-birthday-title">¡Feliz cumpleaños!</h2><p>{prompts.map(({ id }) => people.get(id)?.name).join(', ')}</p>
        <p>El ranking ya incluye sus 50 puntos de cumpleaños.</p><form method="dialog"><button className={actionButton}>Continuar</button></form>
      </dialog>
      {section === 'home' && <>
        <section className="acting-hero" aria-labelledby="acting-title">
          <div className="acting-hero-copy">
            <p className="acting-kicker"><Clapperboard size={16} aria-hidden="true"/> Fan Choice Awards</p>
            <h1 id="acting-title">Actuación</h1>
            <p className="acting-season-name">{overview.season?.name ?? 'Entre temporadas'}</p>
            <p className="acting-hero-meta">{overview.people.length} participantes <span aria-hidden="true">·</span> {countries.length} países</p>
            <div className="acting-actions">
              <button type="button" className={actionButton} onClick={() => navigate('daily')}>Votar ahora <ArrowRight size={16} aria-hidden="true"/></button>
              <button type="button" className={otherButton} onClick={() => navigate('ranking')}>Ver ranking</button>
            </div>
          </div>
          <div className="acting-hero-portraits">{(['male', 'female'] as const).map(gender => {
            const featured = ranked(gender, 'all').find(entry => entry.points > 0)?.person ??
              overview.people.find(person => person.category === gender);
            return featured && <div key={featured.id}>{portrait(featured, true)}</div>;
          })}</div>
        </section>
        {celebrations.length > 0 && <aside className="league-panel acting-celebration"><Cake size={20} aria-hidden="true"/>
          <p><strong>Celebraciones de hoy</strong><br/>
            {celebrations.map(({ id }) => people.get(id)?.name).join(', ')} · 50 pts por cumpleaños</p>
        </aside>}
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
      {section === 'ranking' && <><section className="league-panel acting-section"><h1>Ranking de Actuación</h1><div className="acting-filters">
        <Field label="País"><select className="league-field" value={rankCountry} onChange={event => setRankCountry(event.target.value as typeof rankCountry)}>
          <option value="all">Todos los países</option>{countries.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Field>
        <Field label="Clasificación"><select className="league-field" value={rankCategory} onChange={event => setRankCategory(event.target.value as typeof rankCategory)}>
          <option value="split">Actores y actrices por separado</option><option value="all">Clasificación mixta</option><option value="male">Actores</option><option value="female">Actrices</option></select></Field>
        <Field label="Temporada"><select className="league-field" value={archive} onChange={event => setArchive(event.target.value)}>
          <option value="">Temporada activa</option>{overview.seasons.filter(season => season.closedAt).map(season => <option key={season.id} value={season.id}>{season.name}</option>)}</select></Field>
      </div></section><div className={`acting-boards${rankCategory === 'split' ? ' acting-boards--split' : ''}`} aria-busy={loading}>{rankCategory === 'split' ? <>{top('male')}{top('female')}</> : top(rankCategory)}</div></>}
      {(section === 'daily' || section === 'periodic') && <section className="league-panel acting-section"><h1>{labels[ballot]}</h1>
        <div className="acting-actions">{(section === 'daily'
          ? (['daily', ...(mine?.opening ? ['opening'] : []), ...(mine?.birthday ? ['birthday'] : [])] as ActingBallot[])
          : ['weekly','monthly'] as const).map(kind => <button key={kind} type="button" className={ballot === kind ? actionButton : otherButton}
            disabled={busy} aria-pressed={ballot === kind} onClick={() => { resetSelection(); setBallot(kind); }}>{labels[kind]}</button>)}</div>
        {!user ? <button type="button" className={actionButton} onClick={onLogin}>Entrar para votar</button> : mine && <>
          {scopes}
          {!voteOpen ? <p>Esta votación especial está cerrada.</p> : saved ? <p role="status">Ya guardaste tu selección en esta categoría.</p> : <>
            <p>{ballot === 'opening' ? 'Elige a todas las personas que quieras. Cada una recibe 5 puntos.' :
              `${cap} plazas${reserve ? ` · ${reserve} reservadas a Descubrimiento` : ''}.`}
              {ballot !== 'opening' && ballot !== 'birthday' && ` ${votePoints(0)} pts para el primer lugar, ${votePoints(1)} del 2.º al 5.º y ${votePoints(5)} desde el 6.º.`}</p>
            {reserve > 0 && <div className="acting-actions"><button type="button" className={otherButton} aria-pressed={!discover} onClick={() => setDiscover(false)}>Voto principal ({selected.length}/{cap - reserve})</button>
              <button type="button" className={otherButton} aria-pressed={discover} onClick={() => setDiscover(true)}>Descubrimiento ({extra.length}/{reserve})</button></div>}
            {discover && <p>Apoya a quienes recibieron menos votos en las últimas cuatro semanas. Cada selección suma 20 puntos.</p>}
            {searchPeople}
            {discover ? picks(pool.filter(person => mine.discovery.includes(person.id) && !selected.includes(person.id) && matches(person.name)), extra, reserve, setExtra, () => 20) :
              picks(pool.filter(person => !extra.includes(person.id) && matches(person.name)), selected, cap - reserve, setSelected, votePoints)}
            <button type="button" className={actionButton} disabled={busy || loading || !selected.length && !extra.length}
              onClick={() => void save({ kind: ballot, country, category, ids: selected, discovery: extra }, 'Tu voto de Actuación quedó guardado.')}>
              {busy ? 'Guardando…' : 'Guardar selección'}</button>
          </>}
        </>}
      </section>}
      {section === 'dice' && <section className="league-panel acting-section"><h1>Suerte diaria</h1>
        <p>Una tirada al día. Con 4, 5 o 6 eliges a quién dar 15 puntos. Con 1, 2 o 3 el dado los asigna.</p>
        {!user ? <button type="button" className={actionButton} onClick={onLogin}>Entrar para tirar</button> : mine && <>
          {!dice ? <>{scopes}<button type="button" className={actionButton} disabled={busy || loading}
            onClick={() => void save({ kind: 'roll', country, category }, 'Tu tirada quedó registrada.')}>Tirar dado</button></> : <>
            <p className="acting-die" aria-label={`Resultado del dado: ${dice.face}`}>{dice.face}</p>
            <p>{actingCountries[dice.country]} · {genders[dice.category]}</p>
            {dice.pending ? <><p>Elige {dice.quota} para darles 15 puntos.</p>{searchPeople}{picks(dicePool.filter(person => matches(person.name)), selected, dice.quota, setSelected)}
              <button type="button" className={actionButton} disabled={busy || loading || selected.length !== dice.quota}
                onClick={() => void save({ kind: 'claim', ids: selected }, 'Puntos del dado guardados.')}>Asignar puntos</button></> :
              <ul>{dice.awards.map(award => <li key={award.id}>{people.get(award.id)?.name} · {award.points} pts</li>)}</ul>}
          </>}
        </>}
      </section>}
      {section === 'watch' && <section className="league-panel acting-section"><h1><Film size={25}/> Vistos</h1>
        <p>Marca una película o temporada que terminaste y apoya a integrantes de su reparto. Puedes repartir hasta 30 puntos por semana.</p>
        {!user ? <button type="button" className={actionButton} onClick={onLogin}>Entrar para registrar</button> : mine && <>
          <p><strong>{mine.watchRemaining} puntos disponibles esta semana</strong></p>
          <Field label="Buscar título o participante"><input className="league-field" type="search" value={query} onChange={event => setQuery(event.target.value)} /></Field>
          <Field label="Obra"><select className="league-field" value={workId} disabled={busy} onChange={event => { setWorkId(event.target.value); setSelected([]); }}>
            <option value="">Selecciona una obra</option>{overview.works.filter(entry => entry.id === workId || matches(entry.title) || entry.cast.some(id => matches(people.get(id)?.name ?? '')))
              .map(entry => <option key={entry.id} value={entry.id}>{entry.title} ({entry.year}){entry.season && ` · T${entry.season}`}{mine.watched.includes(entry.id) ? ' · Registrada' : ''}</option>)}</select></Field>
          {work && <><a href={work.source} target="_blank" rel="noopener noreferrer">Consultar el reparto</a>
            {mine.watched.includes(work.id) ? <p>Ya registraste esta obra.</p> : <><p>{watchPoints} puntos por persona del reparto. Puedes elegir hasta {Math.min(watchCap, work.cast.length)}.</p>
              {picks(work.cast.flatMap(id => people.get(id) ? [people.get(id)!] : []), selected, watchCap, setSelected)}
              <button type="button" className={actionButton} disabled={busy || loading || !selected.length}
                onClick={() => void save({ kind: 'watch', workId: work.id, ids: selected }, 'Obra registrada y puntos asignados.')}>Marcar como vista</button></>}</>}
        </>}
        {user?.role === 'admin' && <details><summary>Agregar una obra al catálogo</summary>
          <form onSubmit={event => { event.preventDefault(); void addWork(); }}>
            <div className="acting-filters">
              <Field label="Título"><input className="league-field" required maxLength={120} value={workForm.title} onChange={e => setWorkForm({ ...workForm, title: e.target.value })} /></Field>
              <Field label="Año de estreno"><input className="league-field" required type="number" min={1888} max={new Date().getFullYear()} value={workForm.year} onChange={e => setWorkForm({ ...workForm, year: e.target.value })} /></Field>
              <Field label="País de la obra"><select className="league-field" value={workForm.country} onChange={e => setWorkForm({ ...workForm, country: e.target.value })}>
                {countries.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Field>
              <Field label="Temporada de la serie (vacío para películas)"><input className="league-field" type="number" min={1} max={99} value={workForm.season} onChange={e => setWorkForm({ ...workForm, season: e.target.value })} /></Field>
            </div>
            <Field label="Enlace al reparto acreditado"><input className="league-field" type="url" required maxLength={1000} value={workForm.source} onChange={e => setWorkForm({ ...workForm, source: e.target.value })} /></Field>
            <Field label="Buscar a alguien del reparto"><input className="league-field" type="search" value={castQuery} onChange={e => setCastQuery(e.target.value)} /></Field>
            {picks(castQuery.trim() ? overview.people.filter(person => entered(person.name).includes(entered(castQuery.trim()))) :
              overview.people.filter(person => castIds.includes(person.id)), castIds, overview.people.length, setCastIds)}
            <button className={actionButton} disabled={busy || !castIds.length}>Guardar obra</button>
          </form>
        </details>}
      </section>}
    </>}
  </div>;
}
