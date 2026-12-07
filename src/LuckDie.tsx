const pips = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];

export function LuckDie({ face, animate = false }: { face?: number; animate?: boolean }) {
  const positions = pips[face ?? 5] ?? pips[5];
  return <div className="daily-luck-face-wrap" role="status">
    <div className={`daily-luck-face${animate ? ' daily-luck-reveal' : ''}`} aria-hidden="true">
      {Array.from({ length: 9 }, (_, index) => <span key={index} className={positions.includes(index + 1) ? 'daily-luck-pip' : ''}/>)}
    </div>
    {face && <strong>Salió {face}</strong>}
    <small>Una vez al día · hora de Panamá</small>
  </div>;
}
