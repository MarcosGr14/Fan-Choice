import { useId, useRef, useState, type ReactNode } from 'react';
import { Check, Plus } from 'lucide-react';
import { IdolPortrait } from './IdolPortrait';
import { ErrorNotice, userErrorFromResponse, type UserError } from './ErrorNotice';
import { DraftNote } from './DraftNote';
import { ballotDraftKey, useBallotDraft } from './useBallotDraft';
import { apiClient } from './services/apiClient';
import { musicOpeningAward, type Idol, type MusicOpeningRound } from './types/idols';

export function MusicOpening({ round, catalog, account, seasonId, date, onSaved }: {
  round: MusicOpeningRound; catalog: Idol[]; account: string; seasonId: string; date: string; onSaved: () => void;
}) {
  const draft = useBallotDraft(ballotDraftKey(account, seasonId, 'idol-opening-new', round.id));
  const titleId = useId();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<UserError>();
  const idols = catalog.filter(idol => round.idolIds.includes(idol.id));
  const groupIds = round.groups.filter(group => draft.picks.includes(group.id)).map(group => group.id);
  const idolIds = idols.filter(idol => draft.picks.includes(idol.id)).map(idol => idol.id);
  const count = groupIds.length + idolIds.length;
  function toggle(id: string) {
    draft.set(picks => picks.includes(id) ? picks.filter(pick => pick !== id) : [...picks, id]);
  }
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setError(undefined);
    setBusy(true);
    try {
      const response = await apiClient.request('/idols/votes', { method: 'POST', signal: AbortSignal.timeout(20_000),
        body: JSON.stringify({ kind: 'opening-new', batch: round.id, seasonId, competitionDate: date, idolIds, groupIds }),
      });
      if (!response.data) {
        setError(userErrorFromResponse(response.error, response.errorCode));
        return;
      }
      draft.set([]);
      onSaved();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function choice(id: string, name: string, detail: string, portrait: ReactNode) {
    const selected = draft.picks.includes(id);
    return <button key={id} type="button" className={selected ? 'selected' : ''} aria-pressed={selected}
      disabled={busy} onClick={() => toggle(id)}>
      {portrait}<span><strong>{name}</strong><small>{detail}</small></span>
      <b aria-hidden="true">{selected ? <Check size={16}/> : <Plus size={16}/>}</b>
    </button>;
  }
  return <details className="league-panel space-y-4 music-opening">
    <summary id={titleId}><strong>Favoritos de nuevas incorporaciones</strong>
      <span>{round.groups.map(group => group.name).join(' · ')}</span>
    </summary>
    <div className="space-y-4" role="group" aria-labelledby={titleId}>
      <p>Elige cuantas incorporaciones quieras. Cada selección recibe {musicOpeningAward(round.id)} puntos en su ranking.</p>
      <DraftNote stored={draft.stored} present={count > 0}/>
      <h3>Artistas</h3>
      <div className="idol-picker">{round.groups.map(group => choice(group.id, group.name, 'Artista',
        <span className="idol-portrait" aria-hidden="true"><img src={group.portrait} alt="" loading="lazy" width={72} height={72}/></span>))}</div>
      {!!idols.length && <><h3>Idols</h3>
        <div className="idol-picker">{idols.map(idol => choice(idol.id, idol.name, idol.group, <IdolPortrait idol={idol}/>))}</div></>}
      {error && <ErrorNotice compact error={error} onDismiss={() => setError(undefined)}/>}
      <div className="idol-save"><span aria-live="polite">{count} {count === 1 ? 'selección' : 'selecciones'}</span>
        <button type="button" className="league-button" disabled={busy} onClick={() => void save()}>
          {busy ? 'Guardando…' : count ? 'Guardar favoritos nuevos' : 'Guardar sin elegir'}
        </button>
      </div>
    </div>
  </details>;
}
