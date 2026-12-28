import { useState } from 'react';
import { actingWatchPoints, actingWatchWindow, type ActingAction, type ActingPerson, type ActingWork } from './types/acting';
import { modes, watchBlock, watchPoints, type WatchMode, type WatchRecord } from './types/watch';

type Props = {
  work: ActingWork; record?: WatchRecord; today: string; busy: boolean;
  people: Map<string, ActingPerson>; save: (action: ActingAction, message: string) => Promise<void>;
};

export function WatchPanel({ work, record, today, busy, people, save }: Props) {
  const latest = [today, record?.registered ?? today, actingWatchWindow.end].sort()[0];
  const [day, setDay] = useState(record?.watchedOn ?? (record?.editable ? '' : latest));
  const [mode, setMode] = useState<WatchMode>(record?.mode ?? 'catalog');
  const [favorite, setFavorite] = useState(record?.favoriteId ?? '');
  const [confirmed, setConfirmed] = useState(false);
  const locked = record && !record.editable;
  const cast = record?.cast ?? work.cast;
  const blocked = watchBlock(work, day, latest, mode);
  const submit = () => save({
    kind: record ? 'watch-update' : 'watch', completed: true, workId: work.id,
    watchedOn: day, mode, followedWeekly: mode === 'air', favoriteId: record ? undefined : favorite || undefined,
  }, record ? 'Historial actualizado. Se conservan los puntos originales.' : 'Obra terminada registrada y puntos asignados.');

  return <div className="watch-panel">
    <div><h2>{work.title}{work.season && ' · T' + work.season}</h2>
      {work.countedOn && <p>{work.season ? 'Último episodio' : 'Estreno'} · {work.countedOn}</p>}
      <a href={work.source} target="_blank" rel="noopener noreferrer">Consultar ficha y reparto</a></div>
    {locked ? <p>Registrada · {record.watchedOn ?? record.registered} · {record.mode ? modes[record.mode].label : 'Archivo'}</p> : <>
      {record && <p>Puedes corregir la fecha y modalidad. Se conservan el reparto y favorito originales y se ajusta únicamente la diferencia de puntos.</p>}
      <label className="acting-field">¿Cuándo terminaste de verla? · Fecha de visualización
        <input type="date" className="league-field" min={actingWatchWindow.start} max={latest} value={day}
          onChange={e => { setDay(e.target.value); setConfirmed(false); }} /></label>
      <div role="radiogroup" aria-label="Modalidad de visualización" className="watch-modes">
        {(Object.keys(modes) as WatchMode[]).map(key => {
          const reason = watchBlock(work, day, latest, key);
          const option = modes[key];
          return <label key={key} aria-disabled={!!reason}>
            <span><input type="radio" name="watch-mode" checked={mode === key} disabled={!!reason}
              onChange={() => { setMode(key); setConfirmed(false); }} /> {option.label} · +{option.percent}%</span>
            <small>{reason || (key === 'air' ? 'Seguimiento semanal y final en 7 días.' :
              key === 'fresh' ? 'Hasta 30 días desde el estreno o final.' : 'De cualquier año.')}</small>
          </label>;
        })}
      </div>
      {mode === 'air' && work.weeklyRelease !== true && <p>Al confirmar, esta serie quedará marcada como de emisión semanal para ambas cuentas.</p>}
      {!record && cast.length > 1 && <label className="acting-field">Tu favorito del reparto (opcional)
        <select className="league-field" value={favorite} onChange={e => { setFavorite(e.target.value); setConfirmed(false); }}>
          <option value="">Sin favorito</option>
          {cast.map(id => <option key={id} value={id}>{people.get(id)?.name ?? id}</option>)}
        </select></label>}
    </>}
    {(locked || !blocked) && <div aria-live="polite"><strong>{record?.editable ? 'Puntos adicionales' : 'Puntos por intérprete'}</strong>
      {cast.map(id => {
        const base = actingWatchPoints.cast + (id === favorite ? actingWatchPoints.favorite : 0);
        const points = watchPoints(base, mode);
        return <div className="watch-line" key={id}><span>{people.get(id)?.name ?? id} {favorite === id && <b>★ Favorito</b>}</span>
          <strong>{points} pts en total</strong></div>;
      })}
    </div>}
    {!locked && <><label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> Confirmo que terminé la obra en la fecha indicada{mode === 'air' && ' y seguí su emisión semanal hasta el final'}.</label>
      <button type="button" className="league-button acting-primary" disabled={busy || !!blocked || !confirmed} onClick={() => void submit()}>
        {record ? 'Confirmar ajuste definitivo' : 'Registrar y repartir puntos'}</button></>}
  </div>;
}
