import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Tx } from '../../core/types';
import { Assistant } from './Assistant';
import { Chat } from './Chat';
import { autoSync } from './cloud';
import { PREVIEW } from './env';
import { checkCash, dueAlert, scheduleDues } from './notify';
import { Goals } from './Goals';
import { Moves, type Filter } from './Moves';
import { Settings } from './Settings';
import { Shop } from './Shop';
import { Stats } from './Stats';
import { load, refreshRates, useStore } from './store';
import { TxEditor } from './ui';
import { setView } from './nav';
import type { Go } from '../../core/help';
import './styles.css';

const TABS = [['stats', '📊', 'Estadísticas'], ['movs', '🧾', 'Movimientos'], ['inicio', '💬', 'Inicio'], ['goals', '🎯', 'Objetivos'], ['config', '⚙️', 'Configuración']] as const;

function App() {
  const { state, status } = useStore();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(location.hash === '#admin' ? 'config' : 'inicio');
  const [editing, setEditing] = useState<Tx | null>(null);
  const [filter, setFilter] = useState<Filter>({});

  const [visit, setVisit] = useState(0);
  const [shop, setShop] = useState(false);
  const openShop = (view = '') => { setView(view); setTab('inicio'); setShop(true); setVisit(v => v + 1); };
  const go = (g: Go) => {
    setShop(!!g.view?.startsWith('shop'));
    setView(g.view ?? '');
    if (g.tab === 'movs') setFilter({});
    setTab(g.tab); setVisit(v => v + 1);
    setTimeout(() => {
      if (!g.section) return;
      const s = [...document.querySelectorAll('summary')].find(x => x.textContent === g.section);
      if (s) { (s.parentElement as HTMLDetailsElement).open = true; s.scrollIntoView({ block: 'start' }); }
    }, 100);
  };
  const [alert, setAlert] = useState('');
  const [due, setDue] = useState('');
  useEffect(() => { void load().then(() => { if (!PREVIEW) { autoSync(); return refreshRates(); } }); }, []);
  useEffect(() => {
    if (status === 'loading') return;
    const text = checkCash();
    if (text) setAlert(text);
  }, [status, state.txs, state.money]);
  useEffect(() => {
    if (status === 'loading') return;
    const text = dueAlert();
    if (text) setDue(text);
  }, [status]);
  useEffect(() => { if (status !== 'loading') void scheduleDues(); }, [status, state.plans, state.recurring, state.txs]);
  useEffect(() => {
    if (state.theme === 'auto') delete document.documentElement.dataset.mode;
    else document.documentElement.dataset.mode = state.theme;
  }, [state.theme]);

  if (status === 'loading') return <p className="empty">Cargando…</p>;
  return <div className="app">
    <nav>{TABS.map(([id, icon, label]) => <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id}
      onClick={() => { if (id === 'movs') setFilter({}); setView(''); setShop(false); setTab(id); }}><span aria-hidden>{icon}</span>{label}</button>)}</nav>
    <main key={visit}>
      {alert && <button className="alert" role="alert" onClick={() => setAlert('')}>⚠ {alert} <span>✕</span></button>}
      {due && <button className="alert" onClick={() => setDue('')}>📅 {due} <span>✕</span></button>}
      {status === 'memory' && <p className="error banner">Este navegador no deja guardar: los datos se pierden al cerrar. Exportá una copia.</p>}
      {tab === 'inicio' && (shop ? <Shop onBack={() => { setView(''); setShop(false); }} /> : <Chat onEdit={setEditing} onShop={openShop} />)}
      {tab === 'movs' && <Moves onEdit={setEditing} filter={filter} setFilter={setFilter} />}
      {tab === 'stats' && <Stats openMoves={f => { setFilter(f); setTab('movs'); }} openPrices={() => openShop('shop:precios')} />}
      {tab === 'goals' && <Goals />}
      {tab === 'config' && <Settings />}
    </main>
    <Assistant onGo={go} tab={tab} />
    {editing && <TxEditor key={editing.id} tx={editing} cats={state.categories} onClose={() => setEditing(null)} />}
  </div>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
if ('serviceWorker' in navigator && import.meta.env.PROD && import.meta.env.MODE !== 'single') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
