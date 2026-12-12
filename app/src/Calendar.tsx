import { useState } from 'react';
import { dues, onDay } from '../../core/agenda';
import { active, addMonths, monthEnd, monthStart } from '../../core/finance';
import { CategorySelect } from './Cards';
import { Share } from './Share';
import { payDue, today, uid, update, useStore } from './store';
import { Confirm, Field, Sheet, money, shortDate, sign, toMinor } from './ui';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

function FixedForm({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ name: '', amount: '', day: '10', cat: 'alq' });
  const { state } = useStore();
  const cat = state.categories.some(c => c.id === f.cat && c.parentId) ? f.cat : 'varios';
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return <Sheet title="Gasto fijo mensual" onClose={onClose}>
    <Field label="Qué es"><input value={f.name} onChange={set('name')} placeholder="Alquiler, expensas, internet, seguro…" /></Field>
    <Field label="Importe"><input inputMode="decimal" value={f.amount} onChange={set('amount')} /></Field>
    <Field label="Día de vencimiento"><input inputMode="numeric" value={f.day} onChange={set('day')} /></Field>
    <CategorySelect value={cat} onChange={v => setF({ ...f, cat: v })} />
    {error && <p className="error">{error}</p>}
    <button className="primary" onClick={() => {
      const amount = toMinor(f.amount), d = Number(f.day);
      if (!f.name.trim() || !amount || !(d >= 1 && d <= 31)) return setError('Completá nombre, importe y un día entre 1 y 31.');
      update(s => ({ recurring: [...s.recurring, { id: uid(), name: f.name.trim(), amountMinor: amount, categoryId: cat, day: d, since: today().slice(0, 7), paid: {} }] }));
      onClose();
    }}>Guardar</button>
  </Sheet>;
}

export function Calendar() {
  const { state } = useStore();
  const now = today();
  const [month, setMonth] = useState(monthStart(now));
  const [sel, setSel] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const end = monthEnd(month);
  const list = dues(state, state.txs, month, end);
  const overdue = month === monthStart(now) ? dues(state, state.txs, '2000-01-01', onDay(addMonths(month, -1), 31)).filter(d => !d.paid) : [];
  const moves = active(state.txs).filter(t => t.date >= month && t.date <= end);
  const first = (new Date(month + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const days = Array.from({ length: +end.slice(8) }, (_, i) => onDay(month, i + 1));
  const shown = [...overdue, ...list].filter(d => !sel || d.date === sel);

  return <>
    <div className="row between"><button aria-label="Mes anterior" onClick={() => { setMonth(addMonths(month, -1)); setSel(null); }}>‹</button>
      <b>{MONTHS[+month.slice(5, 7) - 1]} {month.slice(0, 4)}</b>
      <button aria-label="Mes siguiente" onClick={() => { setMonth(addMonths(month, 1)); setSel(null); }}>›</button></div>
    <div className="cal">
      {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <small key={i}>{d}</small>)}
      {Array.from({ length: first }, (_, i) => <span key={`x${i}`} />)}
      {days.map(d => {
        const due = list.filter(x => x.date === d);
        return <button key={d} className={`${d === sel ? 'on' : ''} ${d === now ? 'now' : ''}`} onClick={() => setSel(sel === d ? null : d)}
          aria-label={`Día ${+d.slice(8)}`}>{+d.slice(8)}
          <i>{due.length > 0 && <em className={due.every(x => x.paid) ? 'ok' : 'due'} />}{moves.some(t => t.date === d) && <em />}</i></button>;
      })}
    </div>
    <h3>{sel ? `Día ${shortDate(sel)}` : 'Vencimientos del mes'}</h3>
    {!shown.length && <p className="muted">Sin vencimientos.</p>}
    {shown.map(d => <div key={d.key} className="lockline">
      <span><b>{d.name}</b><small>{shortDate(d.date)}{d.paid ? ' · pagado' : d.date < now ? ' · vencido' : ''}</small></span>
      <em>{money(d.amountMinor)}</em>
      {!d.paid && <button className="chip" onClick={() => payDue(d)}>Pagar</button>}
    </div>)}
    {sel && moves.filter(t => t.date === sel).map(t => <p key={t.id} className="row between"><span>{t.description}</span><b>{sign(t.kind)} {money(t.amountMinor, t.currency)}</b></p>)}
    <p className="muted">Pagar anota el gasto con fecha de hoy. Si lo borrás en Movimientos, vuelve a quedar pendiente.</p>
    <button onClick={() => setAdding(true)}>Agregar gasto fijo</button>
    {state.recurring.map(r => <div key={r.id} className="lockline"><span><b>{r.name}</b><small>Todos los meses, día {r.day}</small></span><em>{money(r.amountMinor)}</em>
      <Share item={r} onChange={priv => update(s => ({ recurring: s.recurring.map(x => x.id === r.id ? { ...x, private: priv } : x) }))} />
      <Confirm label="✕" onYes={() => update(s => ({ recurring: s.recurring.filter(x => x.id !== r.id) }))} /></div>)}
    {adding && <FixedForm onClose={() => setAdding(false)} />}
  </>;
}
