import { useId, useState, type FormEvent } from 'react';
import { apiClient, ApiRequestError } from './services/apiClient';
import { ErrorNotice, toUserError, type UserError } from './ErrorNotice';
import { actingCountries } from './types/acting';

export default function ActingCatalogForm() {
  const title = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<UserError | null>(null);
  const [notice, setNotice] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    setNotice('');
    setError(null);
    try {
      const response = await apiClient.request<{ id: string }>('/admin/acting/participants', {
        method: 'POST', body: JSON.stringify(fields),
      });
      if (!response.data) throw new ApiRequestError(response.error ?? 'No se pudo guardar.', response.errorCode ?? 'ACTING_PARTICIPANT');
      form.reset();
      setNotice(`${fields.name} ya está en Actuación.`);
    } catch (cause) {
      setError(toUserError(cause));
    } finally {
      setBusy(false);
    }
  }

  return <section className="league-panel" aria-labelledby={title}>
    <h2 className="text-xl font-bold mb-4" id={title}>Añadir participante de Actuación</h2>
    <form className="grid gap-4 md:grid-cols-3" onSubmit={save}>
      <label>Nombre<input className="league-field mt-1" name="name" required maxLength={150}/></label>
      <label>País<select className="league-field mt-1" name="country">
        {Object.entries(actingCountries).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Categoría<select className="league-field mt-1" name="category">
        <option value="male">Actores</option><option value="female">Actrices</option>
      </select></label>
      <label>Fecha de nacimiento<input className="league-field mt-1" name="birthday" type="date" min="1900-01-01" required/></label>
      <label>Enlace HTTPS del retrato (opcional)<input className="league-field mt-1" name="portrait" type="url" maxLength={1000}/></label>
      <label>Fuente del retrato (opcional)<input className="league-field mt-1" name="portraitSource" type="url" maxLength={1000}/></label>
      <button className="league-button justify-self-start" disabled={busy}>{busy ? 'Guardando…' : 'Añadir participante'}</button>
    </form>
    {error && <ErrorNotice compact error={error} onDismiss={() => setError(null)}/>}
    {notice && <p className="mt-3" role="status">{notice}</p>}
  </section>;
}
