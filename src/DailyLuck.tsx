import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ErrorNotice, toUserError, type UserError } from './ErrorNotice';
import { ApiRequestError, apiClient } from './services/apiClient';
import { dailyLuckGroups, dailyLuckPoints, type DailyLuckStatus, type LuckGroup, type LuckSelections } from './types/dailyLuck';

function emptySelections(): LuckSelections {
  return { maleArtists: [''], femaleArtists: [''], maleIdols: ['', ''], femaleIdols: ['', ''] };
}

const pips: Record<number, number[]> = {
  1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9],
};

async function requestLuck(action?: 'roll' | 'choose', body?: object): Promise<DailyLuckStatus> {
  const response = await apiClient.request<DailyLuckStatus>(action ? `/daily-luck/${action}` : '/daily-luck', action ? {
    method:'POST', body:JSON.stringify(body),
  } : undefined);
  if (!response.data) throw new ApiRequestError(response.error || 'No se pudo cargar la tirada.', response.errorCode || 'DAILY_LUCK');
  return response.data;
}

export default function DailyLuck({ signedIn, onLogin }: { signedIn: boolean; onLogin: () => void }) {
  const [data, setData] = useState<DailyLuckStatus | null>(null);
  const [selections, setSelections] = useState(emptySelections);
  const [error, setError] = useState<UserError | null>(null);
  const [busy, setBusy] = useState(false);
  const [animate, setAnimate] = useState(false);
  const action = useRef(false);
  const requestVersion = useRef(0);

  const refresh = useCallback(async () => {
    if (!signedIn || action.current) return;
    const version = ++requestVersion.current;
    try {
      const next = await requestLuck();
      if (version === requestVersion.current) { setData(next); setAnimate(false); }
    } catch (problem) {
      if (version === requestVersion.current) setError(toUserError(problem));
    }
  }, [signedIn]);

  useEffect(() => {
    // Sync again at Panama midnight, using the date confirmed by the server.
    const timer = data?.date ? window.setTimeout(() => void refresh(),
      Math.max(1000, Date.parse(`${data.date}T00:00:00-05:00`) + 86400000 - Date.now() + 1000)) : undefined;
    return () => window.clearTimeout(timer);
  }, [data, refresh]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { setSelections(emptySelections()); }, [data?.date, data?.seasonId]);

  async function play(move: 'roll' | 'choose') {
    if (!data?.seasonId || action.current) return;
    action.current = true;
    requestVersion.current++;
    setBusy(true);
    setError(null);
    try {
      const next = await requestLuck(move, { date:data.date, seasonId:data.seasonId, ...(move === 'choose' ? {selections} : {}) });
      setAnimate(move === 'roll' && !data.roll && !!next.roll);
      setData(next);
    } catch (problem) {
      setError(toUserError(problem));
    } finally {
      action.current = false;
      setBusy(false);
    }
  }

  function choose(key: LuckGroup, index: number, id: string) {
    setSelections(previous => ({ ...previous, [key]:previous[key].map((value, position) => position === index ? id : value) }));
  }

  const repeatArtist = (key: LuckGroup, id: string) =>
    (key === 'maleArtists' && selections.femaleArtists.includes(id)) ||
    (key === 'femaleArtists' && selections.maleArtists.includes(id));
  const valid = selections.maleArtists[0] !== selections.femaleArtists[0] && dailyLuckGroups.every(({key}) => selections[key].every(Boolean) && new Set(selections[key]).size === selections[key].length);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (valid && data?.canChoose) void play('choose');
  }

  const roll = data?.roll;
  return <section className="daily-luck" aria-labelledby="daily-luck-title">
    <header className="league-panel daily-luck-intro">
      <div>
        <h1 id="daily-luck-title">Suerte diaria</h1>
        <p>Una tirada al día. Con 4, 5 o 6 tú eliges a quién apoyar. Con 1, 2 o 3 se reparten los puntos por sorteo.</p>
        <p>Por categoría, un artista recibe <strong>{roll?.artistPoints ?? dailyLuckPoints.artist} puntos</strong> y dos idols reciben <strong>{roll?.idolPoints ?? dailyLuckPoints.idol} cada uno</strong>.</p>
        {!signedIn && <button className="league-button" onClick={onLogin}>Entrar para tirar</button>}
        {data?.canRoll && <button type="button" className="league-button" disabled={busy} onClick={() => void play('roll')}>{busy ? 'Guardando tirada…' : 'Tirar el dado'}</button>}
      </div>
      <div className="daily-luck-face-wrap" role="status">
        <div className={`daily-luck-face${animate ? ' daily-luck-reveal' : ''}`} aria-hidden="true">
          {Array.from({length:9}, (_, index) => <span key={index} className={pips[roll?.face ?? 5].includes(index + 1) ? 'daily-luck-pip' : ''}/>)}
        </div>
        {roll && <strong>Salió {roll.face}</strong>}
        <small>Una vez al día · hora de Panamá</small>
      </div>
    </header>
    {error && <ErrorNotice compact error={error} onRetry={() => { setError(null); void refresh(); }} onDismiss={() => setError(null)}/>}
    {signedIn && !data && !error && <p role="status">Cargando tu tirada…</p>}
    {data && !roll && !data.canRoll && <p className="league-panel">{data.seasonId ? 'Faltan candidatos elegibles para jugar hoy.' : 'La suerte diaria se abre con una temporada activa.'}</p>}
    {data?.canChoose && <form className="league-panel daily-luck-choices" onSubmit={submit}>
      <h2>Elige a quién apoyar</h2>
      <p>Confirma tus seis selecciones antes de medianoche, hora de Panamá.</p>
      <div className="daily-luck-grid">
        {dailyLuckGroups.map(({key, label, count}) => <fieldset key={key}>
          <legend>{label}</legend>
          {Array.from({length:count}, (_, index) => <select className="league-field" key={index}
            aria-label={`${label}, selección ${index + 1}`} disabled={busy} required
            value={selections[key][index]} onChange={event => choose(key, index, event.target.value)}>
            <option value="">Elige participante</option>
            {data.catalog[key].map(item => <option key={item.id} value={item.id} disabled={repeatArtist(key, item.id) || selections[key].some((value, position) => position !== index && value === item.id)}>
              {item.name}{item.detail ? ` · ${item.detail}` : ''}
            </option>)}
          </select>)}
        </fieldset>)}
      </div>
      <button className="league-button" type="submit" disabled={busy || !valid}>{busy ? 'Guardando…' : 'Confirmar puntos'}</button>
    </form>}
    {roll && !roll.selections && !data?.canChoose && <p className="league-panel">Tu tirada quedó registrada, pero la elección ya no está disponible.</p>}
    {roll?.selections && <section className="league-panel daily-luck-choices" aria-label="Resultado de hoy">
      <h2>{roll.face >= 4 ? 'Tus puntos están repartidos' : 'El sorteo repartió tus puntos'}</h2>
      <div className="daily-luck-grid">{dailyLuckGroups.map(({key, label, kind}) => <div key={key}>
        <h3>{label}</h3>
        <ul>{roll.selections![key].map(id => <li key={id}>
          <span>{data?.catalog[key].find(item => item.id === id)?.name ?? data?.recipientNames[id] ?? 'Participante del catálogo'}</span>
          <strong>+{kind === 'artist' ? roll.artistPoints : roll.idolPoints} pts</strong>
        </li>)}</ul>
      </div>)}</div>
    </section>}
  </section>;
}
