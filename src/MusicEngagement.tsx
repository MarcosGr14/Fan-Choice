import { useEffect, useState } from 'react';
import { Headphones, Sparkles, ChevronUp, ChevronDown, X, CheckCircle2 } from 'lucide-react';
import { apiClient } from './services/apiClient';
import { listeningPoints, presencePoints, idolOfDayPoints, type EngagementKind, type MusicEngagement } from './types/musicEngagement';
import type { Participant } from './types';
import { IdolPortrait } from './IdolPortrait';

type Person={id:string;name:string;portrait?:string;group?:string};
type Status={seasonId:string;day:string;week:string;artists:Person[];idols:Person[];
  listening:MusicEngagement|null;presence:MusicEngagement|null};

function ArtistPortrait({ person }: { person: Person }) {
  const [failedSource, setFailedSource] = useState('');
  return <span className="engagement-portrait" aria-hidden="true">
    <span>{person.name.split(/\s+/).map(part=>part[0]).slice(0,2).join('')}</span>
    {person.portrait && failedSource!==person.portrait && <img src={person.portrait} alt="" width={56} height={56}
      loading="lazy" decoding="async" onError={()=>setFailedSource(person.portrait ?? '')}/>}
  </span>;
}

function EngagementPortrait({ person, isIdol }: { person: Person; isIdol: boolean }) {
  return isIdol ? <IdolPortrait idol={person}/> : <ArtistPortrait person={person}/>;
}

export default function MusicEngagementPage({user,onLogin,onSaved}:{user:Participant|null;onLogin:()=>void;onSaved:()=>void}) {
  const [data,setData]=useState<Status>();
  const [kind,setKind]=useState<EngagementKind>('listening');
  const [picks,setPicks]=useState<string[]>([]);
  const [idol,setIdol]=useState('');
  const [search,setSearch]=useState('');
  const [visibleCount,setVisibleCount]=useState(30);
  const [preview,setPreview]=useState<MusicEngagement>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if (!user) return;
    let active=true;
    void apiClient.request<Status>('/music-engagement').then(r=>{
      if (!active) return;
      if (!r.data) setError(r.error||'No se pudo cargar la actividad.');
      else {setData(r.data);setError('');}
    }).catch(()=>{if(active)setError('No se pudo conectar.');});
    return ()=>{active=false;};
  },[user?.id,attempt]);
  useEffect(()=>{
    const saved=data?.[kind];
    setPicks(saved ? kind==='listening'?saved.artists:saved.idols : []);
    setIdol(saved?.idolOfDay??'');setSearch('');setVisibleCount(30);setPreview(undefined);
  },[data,kind]);
  const people=kind==='listening'?data?.artists??[]:data?.idols??[];
  const max=kind==='listening'?10:3;
  const saved=data?.[kind];
  const savedPicks=saved ? kind==='listening'?saved.artists:saved.idols : [];
  const matchesSaved=!!saved && picks.length===savedPicks.length && picks.every((id,i)=>id===savedPicks[i]) &&
    (kind==='listening'||idol===(saved.idolOfDay??''));
  const previousScoring=kind==='presence' && !!saved &&
    saved.awards.some((award,i)=>award.points!==(i<saved.idols.length ? presencePoints[0] : idolOfDayPoints));
  const matches=people.filter(p=>(p.name+' '+(p.group??'')).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  function change(ids:string[]) {setPicks(ids);setPreview(undefined);}
  function move(i:number,delta:number) {
    const next=[...picks]; [next[i],next[i+delta]]=[next[i+delta],next[i]];change(next);
  }
  async function send(confirm:boolean) {
    if (!data||busy) return;
    setBusy(true);setError('');
    try {
      const r=await apiClient.request<{entry:MusicEngagement}>('/music-engagement',{method:'POST',body:JSON.stringify({
        seasonId:data.seasonId,period:kind==='listening'?data.week:data.day,kind,
        artists:kind==='listening'?picks:[],idols:kind==='presence'?picks:[],idolOfDay:kind==='presence'?idol||null:null,preview:!confirm
      })});
      if (!r.data) {setError(r.error||'No se pudo guardar.');return;}
      if (!confirm) setPreview(r.data.entry);
      else {
        setData({...data,[kind]:r.data.entry});setPreview(undefined);onSaved();
      }
    } catch {setError('No se pudo conectar. Intenta de nuevo.');}
    finally {setBusy(false);}
  }
  const name=(id:string)=>people.find(p=>p.id===id)?.name??id;
  const idolName=(id:string)=>data?.idols.find(p=>p.id===id)?.name??id;
  return <section className="engagement-page">
    <header><p className="home-section-kicker">Fan Choice · Música</p><h1>Escuchando y Presencia</h1>
      <p>Reconoce la música que escuchaste y los idols que destacaron para ti.</p></header>
    <div className="engagement-tabs" role="group" aria-label="Actividad">
      <button disabled={busy} aria-pressed={kind==='listening'} onClick={()=>setKind('listening')}><Headphones size={18}/> Escuchando semanal</button>
      <button disabled={busy} aria-pressed={kind==='presence'} onClick={()=>setKind('presence')}><Sparkles size={18}/> Presencia e Idol del día</button>
    </div>
    {!user ? <button className="league-button" onClick={onLogin}>Entrar para participar</button> :
      !data ? <p role="status">{error||'Cargando actividad…'} {error&&<button onClick={()=>retry(n=>n+1)}>Reintentar</button>}</p> :
      <div className="league-panel engagement-panel">
        <h2>{kind==='listening'?'Tu Top 10 semanal':'Presencia e Idol del día'}</h2>
        <p>{kind==='listening'? 'Ordena los 10 artistas que más escuchaste. Puedes editar hasta el domingo 23:59, hora de Panamá. Los miembros vinculados reciben un 20 % adicional, una vez por semana.' :
          'Elige hasta 3 idols cuyo contenido viste hoy. Cada uno recibe 50 puntos. El Idol del día recibe 150 puntos adicionales.'}</p>
        {matchesSaved && !preview && <div className="engagement-saved" role="status">
          <CheckCircle2 size={20} aria-hidden="true"/>
          <div><strong>Selección guardada</strong><p>{previousScoring
            ? 'Esta selección conserva los puntos anteriores. Puedes revisarla para actualizar su puntuación.'
            : 'Tu resultado está registrado. Puedes cambiarlo durante este período.'}</p></div>
        </div>}
        <label>Buscar {kind==='listening'?'artistas':'idols'}
          <input value={search} onChange={e=>{setSearch(e.target.value);setVisibleCount(30);}} placeholder="Nombre o grupo"/></label>
        <div className="engagement-layout">
          <div className="engagement-results" aria-label="Resultados de búsqueda">
            {matches.slice(0,visibleCount).map(p=><button key={p.id} disabled={picks.includes(p.id)||picks.length>=max} onClick={()=>change([...picks,p.id])}>
              <EngagementPortrait person={p} isIdol={kind==='presence'}/>
              <span className="engagement-person-text"><strong>{p.name}</strong>{p.group&&<small>{p.group}</small>}</span>
            </button>)}
            {!matches.length&&<p>Sin coincidencias.</p>}
            {matches.length>visibleCount && <button type="button" className="league-button engagement-more" onClick={()=>setVisibleCount(n=>n+30)}>
              Mostrar más · {Math.min(visibleCount,matches.length)}/{matches.length}</button>}
          </div>
          <div className="engagement-picks"><h3>Selección · {picks.length}/{max}</h3>
            <ol>{picks.map((id,i)=><li key={id}>
              {people.find(p=>p.id===id) && <EngagementPortrait person={people.find(p=>p.id===id)!} isIdol={kind==='presence'}/>}
              <span className="engagement-pick-text">{name(id)} <small>+{kind==='listening' ? listeningPoints[i] : matchesSaved && saved ? saved.awards[i]?.points ?? presencePoints[i] : presencePoints[i]} pts</small></span>
              {kind==='listening'&&<><button aria-label="Subir" disabled={!i} onClick={()=>move(i,-1)}><ChevronUp size={16}/></button>
                <button aria-label="Bajar" disabled={i===picks.length-1} onClick={()=>move(i,1)}><ChevronDown size={16}/></button></>}
              <button aria-label={'Quitar '+name(id)} onClick={()=>change(picks.filter(x=>x!==id))}><X size={16}/></button>
            </li>)}</ol>
            {kind==='presence'&&<label>Idol del día · opcional (+{idolOfDayPoints})
              <select value={idol} onChange={e=>{setIdol(e.target.value);setPreview(undefined);}}>
                <option value="">Sin elección</option>{data.idols.map(p=><option key={p.id} value={p.id}>{p.name} · {p.group}</option>)}
              </select></label>}
            {kind==='presence' && idol && data.idols.find(p=>p.id===idol) &&
              <div className="engagement-featured"><EngagementPortrait person={data.idols.find(p=>p.id===idol)!} isIdol/>
                <span>{idolName(idol)} <small>· Idol del día</small></span></div>}
            {kind==='presence' && <>
              {error && <p role="alert">{error}</p>}
              <button type="button" className="league-button" disabled={busy || (!picks.length && !idol) || (matchesSaved && !previousScoring)}
                onClick={()=>void send(true)}>
                {busy ? 'Guardando…' : matchesSaved && !previousScoring ? 'Guardado' : 'Guardar presencia e Idol del día'}
              </button>
              <small>Tu selección se guarda al pulsar el botón.</small>
            </>}
          </div>
        </div>
        {kind==='listening' && error&&<p role="alert">{error}</p>}
        {kind==='presence' ? null : preview ? <div className="engagement-preview">
          <h3>Revisar puntos</h3>
          <p>Se reemplazará tu selección del período actual.</p>
          <ul>{preview.awards.filter(a=>a.target===(kind==='listening'?'artist':'idol')).map((a,i)=><li key={i}>{kind==='listening'?name(a.id):idolName(a.id)} · +{a.points} pts</li>)}</ul>
          {kind==='listening'&&<details><summary>Bonificaciones de integrantes · {preview.awards.filter(a=>a.target==='idol').length}</summary>
            <ul>{preview.awards.filter(a=>a.target==='idol').map(a=><li key={a.id}>{idolName(a.id)} · +{a.points} pts</li>)}</ul></details>}
          <button className="league-button" disabled={busy} onClick={()=>void send(true)}>Confirmar</button>
          <button onClick={()=>setPreview(undefined)}>Volver</button>
        </div> : matchesSaved && !previousScoring ? null :
          <button className="league-button" disabled={busy||(kind==='listening'?picks.length!==10:!picks.length&&!idol)} onClick={()=>void send(false)}>
            {matchesSaved && previousScoring ? 'Revisar y actualizar puntos' : 'Revisar selección'}
          </button>}
      </div>}
  </section>;
}
