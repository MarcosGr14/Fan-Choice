import { Award, Crown, TrendingUp } from 'lucide-react';
import { useId, useState } from 'react';
import { ProfileButton } from './CompetitorProfiles';
import type { ArchivedSeasonRecord, ArtistCumulativeStats } from './types';
import type { ActingOverview } from './types/acting';
import type { IdolStanding } from './types/idols';
import type { GalaClimb, GalaMoment, GalaWinner } from './types/seasonGala';
import './seasonGala.css';

const number = new Intl.NumberFormat('es-PA');
const day = new Intl.DateTimeFormat('es-PA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Panama' });

function artistWinner(row: ArtistCumulativeStats, category: string): GalaWinner {
  return { league: 'artist', id: row.artist.id, name: row.artist.displayName,
    portrait: row.artist.imageUrl, category, points: row.cumulativePoints };
}
function idolWinner(row: IdolStanding, category: string): GalaWinner {
  return { league: 'idol', id: row.id, name: row.name, portrait: '/images/idols/' + row.id + '.webp', category, points: row.points };
}
function closeMargins(boards: GalaWinner[][]): { category: string; first: string; second: string; gap: number } | undefined {
  return boards.flatMap(([first, second]) => first && second && second.points > 0
    ? [{ category: first.category, first: first.name, second: second.name, gap: first.points - second.points }] : [])
    .sort((a,b) => a.gap - b.gap)[0];
}
function GalaPortrait({ entry }: { entry: GalaWinner }) {
  const [failed, setFailed] = useState(false);
  return <span className="gala-portrait" aria-hidden="true">
    {entry.portrait && !failed ? <img src={entry.portrait} alt="" width={56} height={56} loading="lazy" decoding="async" onError={() => setFailed(true)}/>
      : entry.name.split(/\s+/).map(word => word[0]).slice(0, 2).join('')}
  </span>;
}

function Gala({ name, closedAt, champion, boards, climb, moments }: {
  name: string; closedAt: string; champion?: GalaWinner; boards: GalaWinner[][]; climb?: GalaClimb | null; moments: GalaMoment[];
}) {
  const id = useId();
  const podiums = boards.filter(board => board[0]?.points > 0);
  const margin = closeMargins(boards);
  return <section className="season-gala" aria-labelledby={id}>
    <header className="gala-header">
      <p><Award size={17} aria-hidden="true"/> Gala de fin de temporada</p>
      <h2 id={id}>{name}</h2>
      <span>Cerró el {day.format(new Date(closedAt))} · hora de Panamá</span>
    </header>
    {champion && champion.points > 0 && <article className="gala-champion profile-linked-row">
      <ProfileButton league={champion.league} id={champion.id} name={champion.name}/>
      <GalaPortrait entry={champion}/>
      <div><p><Crown size={16} aria-hidden="true"/> {champion.category}</p><h3>{champion.name}</h3></div>
      <strong>{number.format(champion.points)} pts</strong>
    </article>}
    <div className="gala-section"><h3>Podios de la temporada</h3>
      {podiums.length ? <div className="gala-winners">{podiums.map(board =>
        <section className="gala-board" key={board[0].category}>
          <h4>{board[0].category}</h4>
          <ol>{board.slice(0, 3).map((entry, index) => entry.points > 0 && (
            <li className="gala-winner profile-linked-row" key={entry.id}>
              <ProfileButton league={entry.league} id={entry.id} name={entry.name}/>
              <span className="gala-position">0{index + 1}</span>
              <GalaPortrait entry={entry}/>
              <strong>{entry.name}</strong>
              <b>{number.format(entry.points)} pts</b>
            </li>
          ))}</ol>
        </section>
      )}</div> : <p>El archivo no registra ganadores con puntos.</p>}
    </div>
    <div className="gala-section"><h3>Momentos destacados</h3>
      <div className="gala-moments">
        <article className={`gala-moment${climb ? ' profile-linked-row' : ''}`}>
          <h4><TrendingUp size={16} aria-hidden="true"/> Remontada del cierre</h4>
          {climb ? <>
            <ProfileButton league={climb.league} id={climb.id} name={climb.name}/>
            <p><strong>{climb.name}</strong> pasó del #{climb.previousRank} al #{climb.rank} en los últimos siete días.</p>
            <p>{climb.category}</p>
          </> : <p>{climb === null ? 'No se registraron subidas comparables en los últimos siete días.' : 'Esta temporada se archivó sin esa comparación.'}</p>}
        </article>
        {margin && <article className="gala-moment">
          <h4>El cierre más ajustado</h4>
          <p><strong>{margin.first}</strong> y <strong>{margin.second}</strong> {margin.gap === 0
            ? 'terminaron empatados en puntos. El puesto se decidió por las reglas de desempate.'
            : `terminaron a ${number.format(margin.gap)} ${margin.gap === 1 ? 'punto' : 'puntos'} de distancia.`}</p>
          <p>{margin.category}</p>
        </article>}
      </div>
      <dl className="gala-stats">{moments.map(item => <div key={item.label}>
        <dt>{item.label}</dt><dd>{number.format(item.value)}</dd>
      </div>)}</dl>
    </div>
  </section>;
}

export function MusicSeasonGala({ archive }: { archive: ArchivedSeasonRecord }) {
  const boards = [
    archive.maleTop10.map(row => artistWinner(row, 'Artistas · Hombres')),
    archive.femaleTop10.map(row => artistWinner(row, 'Artistas · Mujeres')),
    (archive.idolRankings?.male ?? []).slice(0, 3).map(row => idolWinner(row, 'Idols · Hombres')),
    (archive.idolRankings?.female ?? []).slice(0, 3).map(row => idolWinner(row, 'Idols · Mujeres')),
  ];
  return <Gala name={archive.season.name} closedAt={archive.closedAt} boards={boards}
    champion={archive.absoluteChampion ? artistWinner(archive.absoluteChampion, 'Campeón absoluto · Artistas') : undefined}
    climb={archive.closingClimb}
    moments={[{ label: 'Selecciones contabilizadas en el archivo', value: archive.totalVotesCast },
      { label: 'Reproducciones de la temporada', value: archive.totalStreamsLogged }]}/>;
}

export function ActingSeasonGala({ overview }: { overview: ActingOverview }) {
  const season = overview.season;
  if (!season?.closedAt) return null;
  const people = new Map(overview.people.map(person => [person.id, person]));
  const rows = overview.ranking.flatMap(row => {
    const person = people.get(row.id);
    return person ? [{ league: 'acting' as const, id: row.id, name: person.name, portrait: person.portrait,
      category: person.category === 'male' ? 'Actores' : 'Actrices', points: row.points }] : [];
  });
  return <Gala name={season.name} closedAt={season.closedAt}
    boards={['Actores', 'Actrices'].map(category => rows.filter(row => row.category === category))}
    champion={rows[0] && { ...rows[0], category: 'Liderazgo absoluto · Actuación' }}
    climb={overview.closingClimb}
    moments={[{ label: 'Intérpretes con puntos', value: rows.filter(row => row.points > 0).length },
      { label: 'Puntos acumulados en la temporada', value: rows.reduce((total, row) => total + row.points, 0) }]}/>;
}
