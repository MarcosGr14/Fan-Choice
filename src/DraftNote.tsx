export function DraftNote({ stored, present }: { stored: boolean; present: boolean }) {
  if (!present) return null;
  return <p className="ballot-draft-note" role="status">{stored ? 'Borrador guardado en este navegador.' : 'Borrador disponible mientras esta página siga abierta.'}</p>;
}
