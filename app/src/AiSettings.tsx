import { useEffect, useState } from 'react';
import { chooseProvider, type AiSettings as S, type Provider } from '../../core/assistant';
import { LOCAL_MODELS, NAMES, loadLocal, localDownloaded, network, ready } from './ai';
import { PREVIEW } from './env';
import { getKeys, setKeys, update, useStore } from './store';
import { Field } from './ui';

export function AiSettings() {
  const { state } = useStore();
  const ai = state.ai;
  const [keys, setK] = useState(getKeys);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState('');
  const set = (p: Partial<S>) => update(s => ({ ai: { ...s.ai, ...p } }));
  useEffect(() => { void (async () => {
    const c = chooseProvider(ai, await network(), await ready());
    setStatus(`Ahora respondería: ${NAMES[c.provider]} (${c.why}).`);
  })(); }, [ai, keys, progress]);
  const key = (p: 'gemini' | 'zai') => <Field label={`Clave de API de ${NAMES[p]}`}>
    <input type="password" autoComplete="off" value={keys[p]} onChange={e => { const n = { ...keys, [p]: e.target.value.trim() }; setK(n); setKeys(n); }} /></Field>;

  return <details open><summary>Asistente de IA</summary>
    <div className="segmented">{([['auto', 'Automático'], ['manual', 'Manual']] as const).map(([k, l]) =>
      <button key={k} className={ai.mode === k ? 'on' : ''} onClick={() => set({ mode: k })}>{l}</button>)}</div>
    {ai.mode === 'auto'
      ? <><p className="muted">Con wifi usa el servicio en línea; con datos móviles o sin conexión, el modelo del teléfono. Si el teléfono no informa la red (iPhone) y no hay modelo descargado, usa el de en línea.</p>
        <Field label="Servicio en línea (wifi)"><select value={ai.online} onChange={e => set({ online: e.target.value as S['online'] })}>
          <option value="gemini">Gemini</option><option value="zai">Z.ai (GLM)</option></select></Field></>
      : <Field label="Usar siempre"><select value={ai.manual} onChange={e => set({ manual: e.target.value as Provider })}>
        {Object.entries(NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>}
    <Field label="Modelo del teléfono"><select value={ai.localModel} onChange={e => set({ localModel: e.target.value })}>
      {Object.entries(LOCAL_MODELS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select></Field>
    {!PREVIEW && <button disabled={!!progress && !progress.startsWith('No')} onClick={async () => {
      setProgress('Preparando…');
      try { await loadLocal(ai.localModel, p => setProgress(`Descargando ${p}%`)); setProgress(''); }
      catch (e) { setProgress(`No se pudo cargar: ${e instanceof Error ? e.message : 'error'}`); }
    }}>{localDownloaded(ai.localModel) ? 'Modelo descargado · cargar' : 'Descargar modelo (usá wifi)'}</button>}
    <p role="status">{progress}</p>
    {!PREVIEW && <>{key('gemini')}{key('zai')}</>}
    {!PREVIEW && !keys.gemini && <p className="muted">La clave de Gemini se saca gratis en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a> y se pega en cada teléfono.</p>}
    <p className="muted">{status}</p>
    {PREVIEW && <p className="muted">En esta vista de prueba solo funcionan las reglas: no permite conectarse a Gemini ni descargar modelos.</p>}
    <p className="muted">Los servicios en línea reciben tu pregunta y un resumen de totales, sin descripciones. En el plan gratuito de Gemini, Google puede usar y revisar lo enviado.</p>
  </details>;
}
