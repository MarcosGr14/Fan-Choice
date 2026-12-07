import { createContext, lazy, Suspense, useContext, useRef, useState, type ReactNode } from 'react';
import type { ProfileTarget } from './types/competitorProfile';

const ProfileDialog = lazy(() => import('./ProfileDialog'));
const OpenProfile = createContext<((target: ProfileTarget, trigger: HTMLButtonElement) => void) | null>(null);

export function CompetitorProfiles({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<ProfileTarget | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  return <OpenProfile.Provider value={(next, button) => { trigger.current = button; setTarget(next); }}>
    {children}
    {target && <Suspense fallback={
      <button className="profile-loading" type="button" onClick={() => { setTarget(null); trigger.current?.focus(); }}>
        Cargando perfil… Cancelar
      </button>
    }>
      <ProfileDialog initial={target} onClose={() => {
        setTarget(null);
        requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
      }} />
    </Suspense>}
  </OpenProfile.Provider>;
}

export function ProfileButton({ league, id, name }: ProfileTarget & { name: string }) {
  const open = useContext(OpenProfile);
  return open && <button type="button" className="ranking-profile-button" aria-label={`Ver perfil de ${name}`}
    aria-haspopup="dialog" onClick={event => open({ league, id }, event.currentTarget)} />;
}
