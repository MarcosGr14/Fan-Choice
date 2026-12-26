import { useEffect, useId, useState } from 'react';
import { ArrowUp, Sparkles, TrendingUp } from 'lucide-react';
import { ProfileButton } from './CompetitorProfiles';
import { apiClient } from './services/apiClient';
import type { ProfileLeague } from './types/competitorProfile';
import type { HighlightKind, WeeklyHighlights as Highlights } from './types/weeklyHighlights';

const cards = [
  { kind: 'climbed', title: 'Mayor subida', icon: ArrowUp, value: (n: number) => `+${n} ${n === 1 ? 'puesto' : 'puestos'}` },
  { kind: 'gained', title: 'Más puntos esta semana', icon: TrendingUp, value: (n: number) => `+${n.toLocaleString('es-PA')} pts` },
  { kind: 'entered', title: 'Entró al Top 10', icon: Sparkles, value: (n: number) => `#${n}` },
] satisfies { kind: HighlightKind; title: string; icon: typeof ArrowUp; value: (n: number) => string }[];
const shortDate = new Intl.DateTimeFormat('es-PA', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function WeeklyHighlights({ acting = false, summary }: { acting?: boolean; summary?: Highlights }) {
  const heading = useId();
  const [music, setMusic] = useState<'artist' | 'idol'>('artist');
  const [results, setResults] = useState<Partial<Record<ProfileLeague, Highlights>>>({});
  const [failed, setFailed] = useState<Partial<Record<ProfileLeague, boolean>>>({});
  const [retry, setRetry] = useState(0);
  const league = acting ? 'acting' : music;
  const result = summary ?? results[league];

  useEffect(() => {
    if (summary) return;
    let active = true;
    async function load() {
      const response = await apiClient.request<Highlights>('/weekly-highlights/' + league);
      if (!active) return;
      setFailed(previous => ({ ...previous, [league]: !response.data }));
      if (response.data) setResults(previous => ({ ...previous, [league]: response.data! }));
    }
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 120_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [league, retry, summary]);

  return <section className="weekly-highlights" aria-labelledby={heading}>
    <div className="weekly-highlights-heading">
      <div><h2 id={heading}>Esta semana en Fan Choice</h2>
        {result && <p>{shortDate.format(new Date(result.from))} – {shortDate.format(new Date(result.through))} · hora de Panamá</p>}</div>
      {!acting && <div className="weekly-highlights-switch" role="group" aria-label="Liga del resumen">
        <button type="button" aria-pressed={music === 'artist'} onClick={() => setMusic('artist')}>Artistas</button>
        <button type="button" aria-pressed={music === 'idol'} onClick={() => setMusic('idol')}>Idols</button>
      </div>}
    </div>
    {result ? <div className="weekly-highlights-grid">{cards.map(({ kind, title, icon: Icon, value }) => {
      const entry = result.highlights[kind];
      return <article key={kind} className="weekly-highlight profile-linked-row">
        <h3><Icon size={16} aria-hidden="true"/> {title}</h3>
        {entry ? <>
          <ProfileButton league={entry.league} id={entry.id} name={entry.name}/>
          <div className="weekly-highlight-person">
            {entry.portrait && <img src={entry.portrait} alt="" width={42} height={42} loading="lazy" decoding="async"
              onError={event => { event.currentTarget.hidden = true; }}/>}
            <div><strong>{entry.name}</strong><span>{entry.category}</span></div>
            <b>{value(entry.value)}</b>
          </div>
          <p className="weekly-highlight-context">
            {kind === 'climbed' && entry.previousRank !== null
              ? `Puesto #${entry.previousRank} → #${entry.currentRank} · +${entry.pointsThisWeek.toLocaleString('es-PA')} pts esta semana`
              : kind === 'entered'
                ? `${entry.previousRank === null ? 'Primera puntuación' : `Antes #${entry.previousRank}`} · +${entry.pointsThisWeek.toLocaleString('es-PA')} pts esta semana`
                : `Total de temporada: ${entry.currentPoints.toLocaleString('es-PA')} pts`}
          </p>
        </> : <p>Aún sin novedades esta semana.</p>}
      </article>;
    })}</div> : failed[league] ? <p>No pudimos cargar el resumen. <button type="button" onClick={() => {
      setFailed(previous => ({ ...previous, [league]: false })); setRetry(value => value + 1);
    }}>Reintentar</button></p> : <p role="status">Cargando el resumen semanal…</p>}
  </section>;
}
