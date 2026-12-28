import { useEffect } from 'react';

export const tabs: Record<string,string> = {
  rankings:'/', ranking:'/musica/ranking', voting:'/musica/votar', idols:'/musica/idols',
  engagement:'/musica/escuchando', periodic:'/musica/mega-voto', games:'/musica/juegos', luck:'/musica/suerte',
  archive:'/musica/archivo', history:'/musica/spotify', acting:'/actuacion', admin:'/administracion'
};
export function readTab(path = location.pathname) {
  return Object.keys(tabs).find(key => path === tabs[key] || path.startsWith(tabs[key]+'/')) ?? 'rankings';
}
export const gamePaths = {idols:'match', 'idol-duels':'duelos', groups:'grupos', bingo:'bingo'};
export function musicRoute() {
  return (Object.keys(gamePaths) as (keyof typeof gamePaths)[]).find(k => location.pathname.endsWith('/'+gamePaths[k])) ?? 'idols';
}
export const query = (name:string) => new URLSearchParams(location.search).get(name);
export const gender = () => query('categoria') === 'female' ? 'female' : 'male';
export function filter(name:string, value:string) {
  const url = new URL(location.href);
  url.searchParams.set(name,value);
  history.replaceState(history.state,'',url);
}

let cancelRestore = () => {};
export function visit(path:string, top=true) {
  cancelRestore();
  if (location.pathname + location.search !== path) {
    history.replaceState({y:scrollY},'');
    history.pushState(null,'',path);
  }
  if (top) {
    document.getElementById('league-content')?.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'instant'});
  }
}

export function listenBack(update:()=>void) {
  history.scrollRestoration='manual';
  function back(event:PopStateEvent) {
    cancelRestore();
    update();
    const y = event.state?.y ?? 0;
    // Lazy pages may not yet have enough height to restore the previous position.
    const observer = new ResizeObserver(() => {
      window.scrollTo({top:y, behavior:'instant'});
      if (Math.abs(scrollY-y)<2) cancelRestore();
    });
    const timer = window.setTimeout(stop,3000);
    function stop() {
      clearTimeout(timer);
      observer.disconnect();
      for (const name of ['wheel','touchstart','keydown','pointerdown']) window.removeEventListener(name,stop);
    }
    cancelRestore = stop;
    for (const name of ['wheel','touchstart','keydown','pointerdown']) window.addEventListener(name,stop);
    observer.observe(document.body);
  }
  window.addEventListener('popstate',back);
  return () => { cancelRestore(); window.removeEventListener('popstate',back); history.scrollRestoration='auto'; };
}

export function useNavEdges(section:string) {
  useEffect(()=>{
    const nav = document.querySelector<HTMLElement>('.site-nav');
    if (!nav) return;
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
    const edges = () => {
      nav.classList.toggle('has-left',nav.scrollLeft>2);
      nav.classList.toggle('has-right',nav.scrollWidth-nav.clientWidth-nav.scrollLeft>2);
    };
    if (active && nav.scrollWidth>nav.clientWidth) {
      nav.scrollLeft += active.getBoundingClientRect().left-nav.getBoundingClientRect().left-(nav.clientWidth-active.clientWidth)/2;
    }
    const resize = new ResizeObserver(edges);
    resize.observe(nav);
    nav.addEventListener('scroll',edges);
    return ()=>{resize.disconnect();nav.removeEventListener('scroll',edges);};
  },[section]);
}
