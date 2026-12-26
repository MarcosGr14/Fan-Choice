import { useEffect, useRef } from 'react';

export function Review({ title, items, close, confirm }: {
  title:string; items:{name:string; points:number}[]; close:()=>void; confirm:()=>void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{ dialog.current?.showModal(); },[]);
  return <dialog ref={dialog} className="vote-confirmation review-vote" aria-labelledby="review-title" onCancel={close}>
    <p className="eyebrow">{title}</p>
    <h2 id="review-title">Revisa tu voto</h2>
    <p>{items.length} en tu selección · {items.reduce((sum,item)=>sum+item.points,0)} puntos</p>
    <ol>{items.map(({name,points},i)=><li key={i}><span>{name}</span><b>{points} pts</b></li>)}</ol>
    <p>Una vez confirmado, no podrás cambiarlo.</p>
    <div><button type="button" className="home-link-button" onClick={close} autoFocus>Editar</button>
    <button type="button" className="league-button" onClick={()=>{close();confirm();}}>Confirmar voto</button></div>
  </dialog>;
}
