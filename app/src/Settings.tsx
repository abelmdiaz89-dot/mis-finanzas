import { useState } from 'react';
import { version as VERSION } from '../../package.json';
import { Admin } from './Admin';
import { saveFile } from './save';
import { AccountSettings } from './Account';
import { Reset } from './Reset';
import { removeStore, savedStores } from './shop-store';
import { AiSettings } from './AiSettings';
import { PREVIEW } from './env';
import { KIND_LABEL, type Category } from '../../core/types';
import { exportState, parseBackup, refreshRates, replaceAll, uid, update, useStore, type State } from './store';
import { Confirm, catName } from './ui';

const download = (name: string, content: string, type: string) => saveFile(name, new Blob([content], { type }));

async function downloadManual() {
  const { default: url } = await import('./manual.pdf?inline');
  const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0));
  return saveFile('Manual Mis finanzas.pdf', new Blob([bytes], { type: 'application/pdf' }));
}

// Evita que Excel ejecute como fórmula una descripción que empiece con = + - @
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;

function toCsv(s: State) {
  const head = ['Fecha', 'Tipo', 'Categoría', 'Subcategoría', 'Descripción', 'Importe', 'Moneda', 'Cotización', 'Medio de pago', 'Estado'];
  const rows = s.txs.filter(t => !t.deletedAt).sort((a, b) => a.date.localeCompare(b.date)).map(t => [
    t.date, KIND_LABEL[t.kind], catName(s.categories, t.categoryId), catName(s.categories, t.subcategoryId), t.description,
    (t.amountMinor / 100).toFixed(2).replace('.', ','), t.currency, t.fxRate ? String(t.fxRate).replace('.', ',') : '', t.payment ?? '',
    t.status === 'done' ? 'Realizado' : 'Pendiente']);
  return '﻿' + [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n');
}

function Categories() {
  const { state } = useStore();
  const [name, setName] = useState('');
  const [parent, setParent] = useState('');
  const [added, setAdded] = useState('');
  const tops = state.categories.filter(c => !c.parentId);
  const rename = (id: string, v: string) => v.trim() && update(s => ({ categories: s.categories.map(c => (c.id === id ? { ...c, name: v.trim() } : c)) }));
  const move = (c: Category, dir: -1 | 1) => update(s => {
    const list = [...s.categories];
    const siblings = list.filter(x => x.parentId === c.parentId);
    const other = siblings[siblings.findIndex(x => x.id === c.id) + dir];
    if (!other) return {};
    const i = list.findIndex(x => x.id === c.id), j = list.findIndex(x => x.id === other.id);
    [list[i], list[j]] = [list[j], list[i]];
    return { categories: list };
  });
  const remove = (c: Category) => update(s => {
    const gone = new Set([c.id, ...s.categories.filter(x => x.parentId === c.id).map(x => x.id)]);
    return {
      categories: s.categories.filter(x => !gone.has(x.id)),
      txs: s.txs.map(t => gone.has(t.subcategoryId ?? '')
        ? { ...t, categoryId: 'otros', subcategoryId: 'varios', version: t.version + 1, updatedAt: new Date().toISOString() } : t),
      budgets: s.budgets.filter(b => !gone.has(b.categoryId)),
      learned: Object.fromEntries(Object.entries(s.learned).filter(([, v]) => !gone.has(v))),
    };
  });
  const line = (c: Category) => <div className="catline" key={c.id}>
    <input defaultValue={c.name} aria-label="Nombre" onBlur={e => rename(c.id, e.target.value)} />
    <button onClick={() => move(c, -1)} aria-label="Subir">↑</button><button onClick={() => move(c, 1)} aria-label="Bajar">↓</button>
    {c.id !== 'otros' && c.id !== 'varios' ? <Confirm label="✕" onYes={() => remove(c)} /> : <span className="spacer" />}
  </div>;

  return <details><summary>Categorías (agregar o cambiar)</summary>
    <form className="card addcat" onSubmit={e => {
      e.preventDefault();
      if (!name.trim()) return;
      update(s => ({ categories: [...s.categories, ...(parent
        ? [{ id: uid(), name: name.trim(), parentId: parent, keywords: [] }]
        : ((id: string) => [{ id, name: name.trim(), parentId: null }, { id: uid(), name: 'General', parentId: id, keywords: [name.trim()] }])(uid()))] }));
      setName(''); setAdded(name.trim());
    }}>
      <b>➕ Agregar categoría nueva</b>
      <input value={name} onChange={e => setName(e.target.value)} placeholder="Nueva categoría" aria-label="Nueva categoría" />
      <select value={parent} onChange={e => setParent(e.target.value)} aria-label="Dentro de">
        <option value="">Como rubro principal</option>{tops.map(t => <option key={t.id} value={t.id}>Dentro de {t.name}</option>)}</select>
      <button>Agregar</button>
      {added && <p role="status">Agregada: {added}</p>}
    </form>
    {tops.map(t => <details key={t.id} className="sub"><summary>{t.name}</summary>
      {line(t)}<div className="indent">{state.categories.filter(c => c.parentId === t.id).map(line)}</div></details>)}
  </details>;
}

function Stores() {
  const { state } = useStore();
  const list = savedStores(state);
  return <details><summary>Comercios guardados</summary>
    {!list.length && <p className="muted">Se guardan solos cuando los escribís en Compras.</p>}
    <ul className="list">{list.map(x => <li key={x.id} className="row between"><span>{x.name}</span><Confirm label="Quitar" onYes={() => removeStore(x.id)} /></li>)}</ul>
  </details>;
}

function PetSettings() {
  const { state } = useStore();
  const pet = state.pet;
  const set = (patch: Partial<State['pet']>) => update(s => ({ pet: { ...s.pet, ...patch } }));
  const [msg, setMsg] = useState('');
  const check = (key: 'animations' | 'talk' | 'move' | 'discreet', label: string) => <label className="check-line">
    <input type="checkbox" checked={pet[key]} onChange={e => set({ [key]: e.target.checked })} /><span>{label}</span></label>;
  return <details><summary>Robot asistente (mascota)</summary>
    {check('animations', 'Animaciones')}
    {check('talk', 'Globos de diálogo')}
    {check('move', 'Que se desplace por la pantalla')}
    {check('discreet', 'Modo discreto (quieto, sin globos ni extremidades)')}
    <label className="field"><span>Frecuencia de actividades</span>
      <select value={pet.frequency} onChange={e => set({ frequency: e.target.value as State['pet']['frequency'] })}>
        <option value="poca">Poca</option><option value="normal">Normal</option><option value="mucha">Mucha</option></select></label>
    <div className="row wrap">
      <button onClick={() => { window.dispatchEvent(new Event('pet-reset')); setMsg('Volvió a su forma y lugar originales.'); }}>Restablecer apariencia</button>
      <button onClick={() => { set({ dislikes: {}, name: undefined }); setMsg('Olvidó tus preferencias.'); }}>Olvidar lo que aprendió de vos</button>
    </div>
    <p role="status">{msg}</p>
    <p className="muted">Si el teléfono tiene activado "reducir movimiento", no se desplaza ni se anima.</p>
  </details>;
}

export function Settings() {
  const { state } = useStore();
  const [info, setInfo] = useState('');
  const [admin, setAdmin] = useState(location.hash === '#admin');
  const [manual, setManual] = useState('');
  if (admin) return <Admin onBack={() => { setAdmin(false); if (location.hash) history.replaceState(null, '', location.pathname); }} categories={<Categories />} />;
  return <div className="page">
    <div className="row between"><h3>Apariencia</h3>
      <button className="icon-btn" aria-label="Descargar manual en PDF" title="Manual de uso (PDF)" onClick={() => void downloadManual().then(setManual, () => setManual('No se pudo abrir el manual.'))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4M12 10v7M9 14.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button></div>
    {manual && <p role="status">{manual}</p>}
    <div className="segmented">{([['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']] as const).map(([k, l]) =>
      <button key={k} className={state.theme === k ? 'on' : ''} onClick={() => update(() => ({ theme: k }))}>{l}</button>)}</div>

    <h3>Cotizaciones (venta, en pesos)</h3>
    {(['USD', 'EUR'] as const).map(c => <label key={c} className="field">
      <span>{c === 'USD' ? 'Dólar' : 'Euro'}{state.rates[c] ? ` · ${state.rates[c]!.source === 'auto' ? state.rates[c]!.from ?? 'automática' : 'manual'}, ${new Date(state.rates[c]!.at).toLocaleDateString('es-AR')}` : ' · sin dato'}</span>
      <input key={state.rates[c]?.at} inputMode="decimal" defaultValue={state.rates[c]?.value ?? ''} onBlur={e => {
        const v = Number(e.target.value.replace(',', '.'));
        if (v > 0 && v !== state.rates[c]?.value) update(s => ({ rates: { ...s.rates, [c]: { value: v, at: new Date().toISOString(), source: 'manual' } } }));
      }} /></label>)}
    {!PREVIEW && <button onClick={async () => setInfo((await refreshRates()) ? 'Cotizaciones actualizadas.' : 'No pude actualizar. Cargá el valor a mano.')}>Actualizar ahora</button>}
    {PREVIEW && <p className="muted">En esta vista de prueba la cotización se carga a mano.</p>}
    <p className="muted">El dólar se toma del Banco Nación (venta, publicado por CriptoYa); si no responde, el oficial de DolarAPI, y arriba se indica cuál se usó. El euro, de DolarAPI. Cada movimiento guarda la cotización del momento en que se registra.</p>

    <AiSettings />
    <AccountSettings />
    <Categories />
    <Stores />
    <PetSettings />
    <button onClick={() => setAdmin(true)}>Panel de administración</button>

    <h3>Tus datos</h3>
    <div className="row wrap">
      {PREVIEW ? <button onClick={() => navigator.clipboard.writeText(exportState()).then(() => setInfo('Copia en el portapapeles. Pegala en un archivo .json.'), () => setInfo('El navegador no permitió copiar.'))}>Copiar copia de seguridad</button> : <>
        <button onClick={() => download('movimientos.csv', toCsv(state), 'text/csv')}>Exportar a Excel (CSV)</button>
        <button onClick={() => download('copia-finanzas.json', exportState(), 'application/json')}>Guardar copia de seguridad</button></>}
      <label className="button">Restaurar copia<input type="file" accept=".json,application/json" hidden onChange={async e => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
          const next = parseBackup(await file.text());
          replaceAll(next);
          setInfo(`Copia restaurada: ${next.txs.length} movimientos.`);
        } catch { setInfo('Ese archivo no es una copia válida. No cambié nada.'); }
      }} /></label>
    </div>
    <p role="status">{info}</p>
    <Reset />
    <p className="muted">Restaurar reemplaza los datos actuales. La copia no incluye claves de IA, datos de la cuenta ni movimientos de otras personas.</p>
    <p className="muted">Versión {VERSION}</p>
  </div>;
}
