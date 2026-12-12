import type { LucideIcon } from 'lucide-react';
import './gameNavigation.css';

export function GameNavigation<T extends string>({ options, active, onChange, disabled }: {
  options: readonly { id: T; label: string; icon: LucideIcon }[];
  active: T;
  onChange: (id: T) => void;
  disabled?: boolean;
}) {
  return <section className="game-navigation league-panel" aria-label="Juegos">
    <h1>Juegos</h1>
    <div className="game-navigation-options" role="group" aria-label="Elegir juego">
      {options.map(({ id, label, icon: Icon }) => <button key={id} type="button"
        aria-pressed={id === active} disabled={disabled} onClick={() => onChange(id)}>
        <Icon size={18} aria-hidden="true"/><span>{label}</span>
      </button>)}
    </div>
  </section>;
}
