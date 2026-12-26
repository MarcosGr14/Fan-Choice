import { useEffect, useState } from 'react';
import { ArrowRight, ListChecks, CheckCircle2 } from 'lucide-react';
import { apiClient } from './services/apiClient';
import type { ActingStatus } from './types/acting';
import { actingTasks, plusDays, type Journey, type Task } from './types/journey';

const calendar = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Panama',year:'numeric',month:'2-digit',day:'2-digit'});
export const panamaDay = (value=Date.now() as number|string) => calendar.format(new Date(value));
const shortDate = new Intl.DateTimeFormat('es-PA',{day:'numeric',month:'short',timeZone:'UTC'});
function deadline(task:Task,date:string) {
  if (task.done>=task.total) return 'Completado';
  if (!task.until) return 'Esta temporada';
  const last = plusDays(task.until,-1);
  return (last===date?'Hoy':shortDate.format(Date.parse(last)))+' · 23:59';
}

export function JourneyPanel({area,mine,start,open}:{
  area:'music'|'acting'; mine?:ActingStatus; start?:string; open:(path:string)=>void;
}) {
  const [data,setData] = useState<Journey>();
  const [failed,setFailed] = useState(false);
  const [version,retry] = useState(0);
  const [expanded,toggle] = useState(false);
  useEffect(()=>{
    let active=true;
    const refresh = ()=>{if (!document.hidden) retry(n=>n+1);};
    void apiClient.request<Journey>('/journey/'+area).then(reply=>{
      if (!active) return;
      setFailed(!reply.data);
      if (reply.data) setData(reply.data);
    }).catch(()=>{if (active) setFailed(true);});
    const timer = setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
  },[area,version,mine?.date]);
  const tasks = [...(mine && start ? actingTasks(mine,start) : []), ...data?.tasks ?? []];
  const pending = tasks.filter(t=>t.done<t.total).sort((a,b)=>(a.until??'z').localeCompare(b.until??'z'));
  const completed = tasks.filter(t=>t.done>=t.total);
  const next = pending[0];
  if (data && !tasks.length) return null;
  return <section className="journey" aria-label="Mi jornada">
    <div className="journey-head">
      <div><h2><ListChecks size={21}/> Mi jornada</h2>
        {data && <small>{completed.length} de {tasks.length} actividades · Panamá</small>}
      </div>
      {failed ? <button className="home-link-button" onClick={()=>retry(n=>n+1)}>Reintentar carga</button> :
        !data || (mine && mine.date!==data.date) ? <p role="status">Actualizando jornada…</p> : <>
        {next ? <button className="journey-next" onClick={()=>open(next.path)}>
          <span><small>{deadline(next,data.date)} · {next.done}/{next.total}</small><strong>{next.label}</strong></span>
          <ArrowRight size={19}/></button> : <strong>¡Todo al día!</strong>}
        <button className="home-link-button" aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
          {expanded?'Ocultar lista':'Ver todas'}</button>
      </>}
    </div>
    {expanded && data && !failed && (!mine || mine.date===data.date) && <div className="journey-list">
      {[...pending,...completed].map(t=><button key={t.path} onClick={()=>open(t.path)}>
        <span><strong>{t.label}</strong><small>{deadline(t,data.date)}</small></span>
        <b>{t.done}/{t.total}</b>{t.done>=t.total?<CheckCircle2 size={17}/>:<ArrowRight size={17}/>}
      </button>)}
    </div>}
  </section>;
}
