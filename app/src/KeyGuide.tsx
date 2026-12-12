// Guía para sacar la clave de cada servicio: pasos, enlace, dónde pegarla y botón para probarla.
import { useState } from 'react';
import { testKey } from './ai';
import { PREVIEW } from './env';
import { getKeys, setKeys } from './store';
import { Field, Sheet } from './ui';

const SERVICES = [
  { id: 'gemini', name: 'Gemini (Google)', url: 'https://aistudio.google.com/apikey', link: 'Ir a sacar la clave de Gemini',
    steps: ['Entrá con tu cuenta de Google y aceptá los términos.', 'Tocá "Create API key" (si ya aparece una creada, podés usar esa).', 'Copiá la clave.', 'Volvé acá, pegala abajo y tocá "Probar".'],
    note: 'Tiene plan gratis. En ese plan Google puede usar y revisar lo que se envía.' },
  { id: 'zai', name: 'Z.ai (opcional)', url: 'https://z.ai/manage-apikey/apikey-list', link: 'Ir a sacar la clave de Z.ai',
    steps: ['Creá una cuenta o iniciá sesión.', 'En "API Keys" creá una clave nueva.', 'Copiala, pegala abajo y tocá "Probar".', 'Para usarla, elegila en Configuración > Asistente de IA.'],
    note: 'El modelo GLM-4.7-Flash es gratuito, con límite de uso. Solo hace falta si no usás Gemini.' },
] as const;

export const KeyIcon = () => <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
  <circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M16 7l3 3M14 9l2 2" /></svg>;

export function KeyGuide({ onClose }: { onClose: () => void }) {
  const [keys, setK] = useState(getKeys);
  const [status, setStatus] = useState<Record<string, string>>({});
  return <Sheet title="Cómo sacar la clave" onClose={onClose}>
    {SERVICES.map((s, i) => <details key={s.id} open={i === 0}><summary>{s.name}</summary>
      <a className="chip" href={s.url} target="_blank" rel="noreferrer">{s.link} ↗</a>
      <ol>{s.steps.map(t => <li key={t}>{t}</li>)}</ol>
      {!PREVIEW && <>
        <Field label={`Pegar clave de ${s.id === 'gemini' ? 'Gemini' : 'Z.ai'}`}><input type="password" autoComplete="off" value={keys[s.id]}
          onChange={e => { const n = { ...keys, [s.id]: e.target.value.trim() }; setK(n); setKeys(n); setStatus({}); }} /></Field>
        <button type="button" disabled={!keys[s.id]} onClick={async () => {
          setStatus({ [s.id]: 'Probando…' });
          setStatus({ [s.id]: await testKey(s.id) });
        }}>Probar</button>
        <p role="status">{status[s.id]}</p>
      </>}
      <p className="muted">{s.note}</p>
    </details>)}
    <p className="muted">La clave queda solo en este teléfono: hay que pegarla en cada uno. No la compartas. El modelo del teléfono (Qwen o Gemma) no necesita clave.</p>
    {PREVIEW && <p className="muted">En esta vista de prueba no se puede pegar ni probar la clave; hacelo en la app.</p>}
  </Sheet>;
}
