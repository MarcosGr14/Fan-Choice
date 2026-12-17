import { ArrowLeft, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiClient } from './services/apiClient';
import type { CompetitorProfile, ProfileLeague, ProfileParticipation, ProfilePlace, ProfileTarget } from './types/competitorProfile';
import './profile.css';

const leagueLabels: Record<ProfileLeague, string> = { artist: 'Artistas', idol: 'Idols', acting: 'Actuación' };
const number = new Intl.NumberFormat('es-PA');
const shortDate = new Intl.DateTimeFormat('es-PA', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function Places({ places }: { places: ProfilePlace[] }) {
  return <ul className="profile-places">{places.map(place => <li key={place.label}>
    <strong>#{place.rank}</strong> {place.label}
  </li>)}</ul>;
}

function Participation({ section }: { section: ProfileParticipation }) {
  const { current, history, breakdown, weeks, comparison } = section;
  const max = Math.max(1, ...weeks.map(week => week.points));
  const delta = comparison ? comparison.points - comparison.previous : 0;
  return <div className="profile-participation">
    <section aria-label="Temporada actual">
      <h3>{current?.name ?? 'Temporada actual'}</h3>
      {current ? <>
        <p className="profile-score"><strong>{number.format(current.points)}</strong> <span>puntos acumulados</span></p>
        <Places places={current.places} />
        {!!breakdown.length && <dl className="profile-breakdown">{breakdown.map(item =>
          <div key={item.label}><dt>{item.label}</dt><dd>{number.format(item.points)}</dd></div>
        )}</dl>}
      </> : <p>{section.unavailable ? 'Las estadísticas de esta liga todavía no están disponibles.' : 'Sin resultado en la temporada activa.'}</p>}
    </section>
    {section.watchStats && current && <section aria-label="Vistos">
      <h3>Vistos · Temporada actual</h3>
      <dl className="profile-week-sources">
        <div><dt>Obras distintas</dt><dd>{section.watchStats.works}</dd></div>
        <div><dt>Visualizaciones de ambas cuentas</dt><dd>{section.watchStats.views}</dd></div>
        <div><dt>Veces elegido como favorito</dt><dd>{section.watchStats.favorites}</dd></div>
        <div><dt>En emisión</dt><dd>{section.watchStats.air}</dd></div>
        <div><dt>Estrenos recientes</dt><dd>{section.watchStats.fresh}</dd></div>
        <div><dt>Puntos por Vistos</dt><dd>{number.format(section.watchStats.points)}</dd></div>
      </dl>
    </section>}
    {!!weeks.length && <section aria-label="Evolución semanal">
      <h3>Evolución semanal</h3>
      {comparison && <p>{delta === 0 ? `Igual que hace dos semanas: ${number.format(comparison.points)} puntos.` :
        `${number.format(Math.abs(delta))} puntos ${delta > 0 ? 'más' : 'menos'} que hace dos semanas.`}
        {' '}Comparación hasta el mismo día, hora de Panamá.</p>}
      <ol className="profile-weeks">{weeks.map((week, index) => <li key={week.from}>
        <details className="profile-week">
          <summary>
            <span>{shortDate.format(new Date(week.from))} – {shortDate.format(new Date(week.through))}{index === weeks.length - 1 ? ' · actual' : ''}</span>
            <span className="profile-week-track" aria-hidden="true"><span style={{ width: Math.max(0, week.points) / max * 100 + '%' }}/></span>
            <strong>{number.format(week.points)} pts</strong>
          </summary>
          {week.sources?.length ? <dl className="profile-week-sources">{week.sources.map(item => <div key={item.label}>
            <dt>{item.label}</dt><dd>{item.points > 0 ? '+' : ''}{number.format(item.points)} pts</dd>
          </div>)}</dl> : <p>Sin movimientos de puntos en esta semana.</p>}
        </details>
      </li>)}</ol>
    </section>}
    <section aria-label="Temporadas cerradas"><h3>Temporadas cerradas</h3>
      {history.length ? <ul className="profile-history">{history.map(season => <li key={season.id}>
        <div><strong>{season.name}</strong><span>{number.format(season.points)} pts</span></div>
        <Places places={season.places} />
      </li>)}</ul> : <p>Aún no hay resultados archivados para este perfil.</p>}
    </section>
  </div>;
}

export default function ProfileDialog({ initial, onClose }: { initial: ProfileTarget; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [trail, setTrail] = useState<ProfileTarget[]>([initial]);
  const target = trail[trail.length - 1];
  const [profile, setProfile] = useState<CompetitorProfile | null>(null);
  const [league, setLeague] = useState<ProfileLeague>(target.league);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [failedPortrait, setFailedPortrait] = useState('');

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let active = true;
    setProfile(null);
    setError('');
    setLeague(target.league);
    body.current?.scrollTo({ top: 0 });
    void apiClient.request<CompetitorProfile>(`/profiles/${target.league}/${encodeURIComponent(target.id)}`)
      .then(result => {
        if (!active) return;
        if (result.data) setProfile(result.data);
        else setError(result.error || 'No se pudo cargar el perfil.');
      });
    return () => { active = false; };
  }, [target, retry]);
  useEffect(() => {
    if (profile && trail.length > 1) heading.current?.focus();
  }, [profile, trail.length]);

  const section = profile?.participations.find(item => item.league === league);
  return <dialog className="competitor-profile" ref={dialog} aria-labelledby="competitor-profile-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="profile-window">
      <header className="profile-top">
        {trail.length > 1 && <button type="button" onClick={() => setTrail(items => items.slice(0, -1))}><ArrowLeft size={18} /> Volver al grupo</button>}
        <button type="button" aria-label="Cerrar perfil" autoFocus onClick={onClose}><X size={22}/></button>
      </header>
      <div className="profile-body" ref={body}>
        <div className="profile-identity">
          {profile && <div className="profile-portrait">
            {profile.portrait && failedPortrait !== profile.portrait ? <img src={profile.portrait} alt="" width={128} height={128}
              onError={() => setFailedPortrait(profile.portrait || '')} /> : <span aria-hidden="true">{profile.name.slice(0, 2).toUpperCase()}</span>}
          </div>}
          <div><h2 ref={heading} tabIndex={-1} id="competitor-profile-title">{profile?.name ?? 'Perfil'}</h2>
            {profile?.description && <p>{profile.description}</p>}</div>
        </div>
        {!profile && (error ? <p role="alert">{error} <button type="button" onClick={() => setRetry(value => value + 1)}>Reintentar</button></p> :
          <p role="status">Cargando el historial…</p>)}
        {!!profile?.members.length && <section className="profile-members"><h3>Integrantes</h3>
          <ul>{profile.members.map(member => <li key={member.id}>
            <button type="button" onClick={() => setTrail(items => [...items, { league: 'idol', id: member.id }])}>{member.name}</button>
          </li>)}</ul>
        </section>}
        {profile && profile.participations.length > 1 && <div className="profile-leagues" role="group" aria-label="Participaciones">
          {profile.participations.map(item => <button type="button" key={item.league} aria-pressed={item.league === league}
            onClick={() => setLeague(item.league)}>{leagueLabels[item.league]}</button>)}
        </div>}
        {section && <Participation key={section.league} section={section} />}
      </div>
    </div>
  </dialog>;
}
