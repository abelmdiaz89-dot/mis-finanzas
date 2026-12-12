import { useState } from 'react';
import { budgetStatus, emergencyFundProposal, goalPlan, suggestBudget } from '../../core/finance';
import type { Goal } from '../../core/types';
import { Calendar } from './Calendar';
import { Cards } from './Cards';
import { peekView } from './nav';
import { Cash } from './Cash';
import { Share } from './Share';
import { saveTx, today, txFromDraft, uid, update, useStore } from './store';
import { Confirm, Field, Sheet, catName, fromMinor, money, toMinor } from './ui';

function GoalForm({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const [f, setF] = useState({
    name: goal.name, target: goal.targetMinor ? fromMinor(goal.targetMinor) : '', initial: goal.initialMinor ? fromMinor(goal.initialMinor) : '',
    monthly: goal.monthlyMinor ? fromMinor(goal.monthlyMinor) : '', date: goal.targetDate ?? '', priority: goal.priority,
  });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = () => {
    const target = toMinor(f.target);
    if (!target) return setError('Poné el importe que querés juntar.');
    if ((f.initial && toMinor(f.initial) === null && f.initial !== '0') || (f.monthly && !toMinor(f.monthly))) return setError('Revisá los importes.');
    const g: Goal = { ...goal, name: f.name.trim() || 'Mi ahorro', targetMinor: target, initialMinor: toMinor(f.initial) ?? 0,
      monthlyMinor: toMinor(f.monthly), targetDate: f.date || null, priority: Number(f.priority) };
    update(s => ({ goals: [...s.goals.filter(x => x.id !== g.id), g] }));
    onClose();
  };
  return <Sheet title="Objetivo" onClose={onClose}>
    <Field label="Importe deseado"><input inputMode="decimal" value={f.target} onChange={set('target')} /></Field>
    <Field label="Nombre (opcional)"><input value={f.name} onChange={set('name')} placeholder="Fondo de emergencia" /></Field>
    <Field label="Fecha objetivo (opcional)"><input type="date" value={f.date} onChange={set('date')} /></Field>
    <Field label="Ahorro inicial"><input inputMode="decimal" value={f.initial} onChange={set('initial')} /></Field>
    <Field label="Aporte mensual (si no hay fecha)"><input inputMode="decimal" value={f.monthly} onChange={set('monthly')} /></Field>
    <Field label="Prioridad"><select value={f.priority} onChange={set('priority')}><option value={1}>Alta</option><option value={2}>Media</option><option value={3}>Baja</option></select></Field>
    {error && <p className="error">{error}</p>}
    <div className="row">
      <Confirm label="Eliminar" onYes={() => { update(s => ({ goals: s.goals.filter(x => x.id !== goal.id) })); onClose(); }} />
      <button className="primary" onClick={save}>Guardar</button>
    </div>
  </Sheet>;
}

function Contribute({ goal }: { goal: Goal }) {
  const { state } = useStore();
  const [v, setV] = useState('');
  return <form className="row" onSubmit={e => {
    e.preventDefault();
    const a = toMinor(v);
    if (!a) return;
    saveTx({ ...txFromDraft({ kind: 'saving', amountMinor: a, currency: 'ARS', categoryId: null, subcategoryId: null,
      description: `Aporte a ${goal.name}`, date: today(), payment: null, status: 'done', installments: null, source: '' }, state), goalId: goal.id });
    setV('');
  }}>
    <input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} placeholder="Importe" aria-label={`Aportar a ${goal.name}`} />
    <button>Aportar</button>
  </form>;
}

function GoalsList({ tabs }: { tabs: React.ReactNode }) {
  const { state } = useStore();
  const [edit, setEdit] = useState<Goal | null>(null);
  const blank = (extra: Partial<Goal> = {}): Goal => ({ id: uid(), name: '', targetMinor: 0, initialMinor: 0, monthlyMinor: null, targetDate: null, priority: 2, ...extra });
  const proposal = emergencyFundProposal(state.txs, today());
  const budgets = budgetStatus(state.budgets, state.txs, today(), state.groupSpent ?? undefined);
  const [cat, setCat] = useState('alim');
  const [limit, setLimit] = useState('');
  const suggestion = suggestBudget(state.txs, cat, today());

  return <div className="page">
    {tabs}
    <Cash />
    <h3>Objetivos</h3>
    {!state.goals.length && <div className="card">
      {proposal
        ? <><p>Propuesta: un fondo de emergencia de {money(proposal)} (3 meses de tus gastos registrados).</p>
          <button onClick={() => setEdit(blank({ name: 'Fondo de emergencia', targetMinor: proposal, priority: 1 }))}>Usar esta propuesta</button></>
        : <p className="muted">Cuando haya un mes completo de gastos voy a proponerte un fondo de emergencia. También podés crear tu objetivo ahora.</p>}
    </div>}
    {[...state.goals].sort((a, b) => a.priority - b.priority).map(g => {
      const p = goalPlan(g, state.txs, today());
      return <div key={g.id} className="card">
        <div className="row between"><b>{g.name}</b><button onClick={() => setEdit(g)}>Editar</button></div>
        <div className="meter"><i style={{ width: `${p.pct}%` }} /></div>
        <p>{money(p.saved)} de {money(g.targetMinor)} ({p.pct.toFixed(0)}%)</p>
        {p.monthly !== null && p.remaining > 0 && <p>{money(p.monthly)} por mes · {money(p.weekly!)} por semana · {money(p.daily!)} por día · unos {Math.ceil(p.months!)} mes(es)</p>}
        <small className="muted">{p.basis}</small>
        {!!g.othersMinor && <p className="muted">Incluye {money(g.othersMinor)} que aportó la otra persona.</p>}
        <Share item={g} onChange={priv => update(s => ({ goals: s.goals.map(x => x.id === g.id ? { ...x, private: priv } : x) }))} />
        <Contribute goal={g} />
      </div>;
    })}
    <button className="primary" onClick={() => setEdit(blank())}>Nuevo objetivo</button>

    <h3>Presupuestos del mes</h3>
    {state.sync && <p className="muted">Son compartidos: cuentan el gasto de los dos.</p>}
    {budgets.map(b => <div key={b.categoryId} className="card">
      <div className="row between"><b>{catName(state.categories, b.categoryId)}</b>
        <Confirm label="Quitar" onYes={() => update(s => ({ budgets: s.budgets.filter(x => x.categoryId !== b.categoryId) }))} /></div>
      <div className="meter"><i className={b.alert ? `a${b.alert}` : ''} style={{ width: `${Math.max(0, Math.min(100, b.pct))}%` }} /></div>
      <p>{money(b.spent)} de {money(b.monthlyMinor)} ({b.pct.toFixed(0)}%) · disponible {money(b.left)}</p>
      {b.alert && <p className="error">⚠ Alcanzaste el {b.alert}% del presupuesto.</p>}
    </div>)}
    <form className="card" onSubmit={e => {
      e.preventDefault();
      const a = toMinor(limit);
      if (!a) return;
      update(s => ({ budgets: [...s.budgets.filter(x => x.categoryId !== cat), { ...s.budgets.find(x => x.categoryId === cat), categoryId: cat, monthlyMinor: a }] }));
      setLimit('');
    }}>
      <Field label="Categoría"><select value={cat} onChange={e => setCat(e.target.value)}>
        {state.categories.filter(c => !c.parentId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="Límite mensual"><input inputMode="decimal" value={limit} onChange={e => setLimit(e.target.value)} /></Field>
      {suggestion && <button type="button" className="chip" onClick={() => setLimit(String(Math.round(suggestion / 100)))}>Sugerido según tu historial: {money(suggestion)}</button>}
      <button>Fijar límite</button>
    </form>
    {edit && <GoalForm goal={edit} onClose={() => setEdit(null)} />}
  </div>;
}

export function Goals() {
  const [view, setView] = useState<'goals' | 'calendar' | 'cards'>(() => (peekView() === 'calendar' ? 'calendar' : peekView() === 'cards' ? 'cards' : 'goals'));
  const tabs = <div className="segmented">{([['goals', 'Objetivos'], ['calendar', 'Calendario'], ['cards', 'Tarjetas']] as const).map(([k, l]) =>
    <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}</div>;
  return view === 'goals' ? <GoalsList tabs={tabs} /> : <div className="page">{tabs}{view === 'calendar' ? <Calendar /> : <Cards />}</div>;
}
