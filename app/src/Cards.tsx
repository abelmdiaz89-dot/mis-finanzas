import { useState } from 'react';
import { cardStatement, cardUsage, firstDueDate, loanSummary, planDues, type Card, type Plan } from '../../core/agenda';
import { Share } from './Share';
import { payDue, removeTx, today, uid, update, useStore } from './store';
import { Confirm, Field, Sheet, catName, money, shortDate, toMinor } from './ui';

export function CategorySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { state } = useStore();
  return <Field label="Categoría del gasto"><select value={value} onChange={e => onChange(e.target.value)}>
    {state.categories.filter(c => !c.parentId).map(p => <optgroup key={p.id} label={p.name}>
      {state.categories.filter(c => c.parentId === p.id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
  </select></Field>;
}

function CardForm({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ name: '', limit: '', close: '25', due: '10' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return <Sheet title="Tarjeta" onClose={onClose}>
    <Field label="Nombre"><input value={f.name} onChange={set('name')} placeholder="Visa Nación" /></Field>
    <Field label="Límite"><input inputMode="decimal" value={f.limit} onChange={set('limit')} /></Field>
    <Field label="Día de cierre"><input inputMode="numeric" value={f.close} onChange={set('close')} /></Field>
    <Field label="Día de vencimiento"><input inputMode="numeric" value={f.due} onChange={set('due')} /></Field>
    <p className="muted">Se crea como "Solo mío". Si la compartís, la otra persona ve sus compras.</p>
    {error && <p className="error">{error}</p>}
    <button className="primary" onClick={() => {
      const limit = toMinor(f.limit), close = Number(f.close), due = Number(f.due);
      if (!f.name.trim() || !limit || !(close >= 1 && close <= 31) || !(due >= 1 && due <= 31)) return setError('Completá nombre, límite y días entre 1 y 31.');
      update(s => ({ cards: [...s.cards, { id: uid(), name: f.name.trim(), limitMinor: limit, closeDay: close, dueDay: due, private: true }] }));
      onClose();
    }}>Guardar</button>
  </Sheet>;
}

/** Deuda que la tarjeta ya tenía antes de usar la app: solo lo que falta pagar. */
function DebtForm({ card, onClose }: { card: Card; onClose: () => void }) {
  const [f, setF] = useState({ name: 'Saldo anterior', fee: '', count: '1', date: firstDueDate(today(), card.closeDay, card.dueDay), cat: 'varios' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return <Sheet title={`Deuda anterior de ${card.name}`} onClose={onClose}>
    <p className="muted">Para lo que ya debías. Si es el total del resumen, dejá 1 cuota.</p>
    <Field label="Qué es"><input value={f.name} onChange={set('name')} /></Field>
    <Field label="Cuánto pagás por cuota"><input inputMode="decimal" value={f.fee} onChange={set('fee')} /></Field>
    <Field label="Cuotas que te faltan"><input inputMode="numeric" value={f.count} onChange={set('count')} /></Field>
    <Field label="Próximo vencimiento"><input type="date" value={f.date} onChange={set('date')} /></Field>
    <CategorySelect value={f.cat} onChange={v => setF({ ...f, cat: v })} />
    {error && <p className="error">{error}</p>}
    <button className="primary" onClick={() => {
      const fee = toMinor(f.fee), count = Number(f.count);
      if (!f.name.trim() || !fee || !f.date || !Number.isInteger(count) || count < 1 || count > 360) return setError('Revisá importe, cuotas y fecha.');
      const plan: Plan = { id: uid(), type: 'card', cardId: card.id, name: f.name.trim(), categoryId: f.cat, installmentMinor: fee, count,
        firstDue: f.date, principalMinor: fee * count, paid: {}, skipped: 0 };
      update(s => ({ plans: [...s.plans, plan] }));
      onClose();
    }}>Guardar</button>
  </Sheet>;
}

/** Consumo en cuotas (card) o préstamo (card = null). `from` convierte un gasto ya anotado, sin duplicarlo. */
function PlanForm({ card, from, onClose }: { card: Card | null; from?: string; onClose: () => void }) {
  const { state } = useStore();
  const tx = state.txs.find(t => t.id === from);
  const [f, setF] = useState({
    name: tx?.description ?? '', total: tx ? String(tx.amountMinor / 100).replace('.', ',') : '', count: String(tx?.installments ?? (card ? 1 : 12)),
    fee: '', date: tx?.date ?? today(), first: '', skipped: '0', cat: tx?.subcategoryId ?? (card ? 'varios' : 'prest'),
  });
  const cat = state.categories.some(c => c.id === f.cat && c.parentId) ? f.cat : 'varios';
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = () => {
    const total = toMinor(f.total), count = Number(f.count), skipped = Number(f.skipped) || 0;
    const fee = f.fee ? toMinor(f.fee) : total && Math.round(total / count);
    if (!f.name.trim() || !total || !fee || !Number.isInteger(count) || count < 1 || count > 360 || skipped < 0 || skipped > count) return setError('Revisá nombre, importe y cuotas.');
    if (!card && !f.first) return setError('Poné la fecha del primer vencimiento.');
    const plan: Plan = { id: uid(), type: card ? 'card' : 'loan', cardId: card?.id ?? null, name: f.name.trim(), categoryId: cat, installmentMinor: fee, count,
      firstDue: card ? firstDueDate(f.date, card.closeDay, card.dueDay) : f.first, principalMinor: total, paid: {}, skipped };
    if (tx) removeTx(tx);
    update(s => ({ plans: [...s.plans, plan] }));
    onClose();
  };
  return <Sheet title={card ? `Compra con ${card.name}` : 'Préstamo o deuda'} onClose={onClose}>
    <Field label="Qué es"><input value={f.name} onChange={set('name')} /></Field>
    <Field label={card ? 'Importe total de la compra' : 'Capital recibido'}><input inputMode="decimal" value={f.total} onChange={set('total')} /></Field>
    <Field label="Cantidad de cuotas"><input inputMode="numeric" value={f.count} onChange={set('count')} /></Field>
    <Field label={card ? 'Valor de cada cuota (vacío: sin interés)' : 'Valor de cada cuota (con intereses)'}><input inputMode="decimal" value={f.fee} onChange={set('fee')} /></Field>
    {card ? <Field label="Fecha de la compra"><input type="date" value={f.date} onChange={set('date')} /></Field>
      : <Field label="Primer vencimiento"><input type="date" value={f.first} onChange={set('first')} /></Field>}
    <Field label="Cuotas que ya pagaste"><input inputMode="numeric" value={f.skipped} onChange={set('skipped')} /></Field>
    <CategorySelect value={cat} onChange={v => setF({ ...f, cat: v })} />
    <p className="muted">Cada cuota cuenta como gasto cuando la marcás pagada. No anotes además la compra en el chat.</p>
    {error && <p className="error">{error}</p>}
    <button className="primary" onClick={save}>Guardar</button>
  </Sheet>;
}

export function Cards() {
  const { state } = useStore();
  const [newCard, setNewCard] = useState(false);
  const [form, setForm] = useState<{ card: Card | null; from?: string } | null>(null);
  const [debt, setDebt] = useState<Card | null>(null);
  const pendingInChat = state.txs.filter(t => !t.deletedAt && t.kind === 'expense' && t.status === 'done' && (t.payment === 'Crédito' || (t.installments ?? 0) > 1));
  const planLine = (p: Plan) => {
    const s = loanSummary(p, state.txs), next = planDues(p, state.txs).find(d => !d.paid);
    return <div key={p.id} className="lockline">
      <span><b>{p.name}</b><small>{s.paid}/{p.count} pagas · falta {money(s.pending)}{p.type === 'loan' ? ` · capital aprox. ${money(s.capitalLeft)}` : ''}{s.interest ? ` · interés total ${money(s.interest)}` : ''}</small>
        <small>{next ? `Próxima: ${shortDate(next.date)} por ${money(next.amountMinor)} · ${catName(state.categories, p.categoryId)}` : 'Terminado'}</small></span>
      {next && <button className="chip" onClick={() => payDue(next)}>Pagar</button>}
      {p.type === 'loan' && <Share item={p} onChange={priv => update(x => ({ plans: x.plans.map(y => y.id === p.id ? { ...y, private: priv } : y) }))} />}
      <Confirm label="✕" onYes={() => update(x => ({ plans: x.plans.filter(y => y.id !== p.id) }))} />
    </div>;
  };
  return <>
    <h3>Tarjetas de crédito</h3>
    {state.cards.map(c => {
      const u = cardUsage(c, state.plans, state.txs);
      const st = cardStatement(c, state.plans, state.txs);
      return <div key={c.id} className="card">
        <div className="row between"><b>{c.name}</b>
          <Share item={c} onChange={priv => update(s => ({ cards: s.cards.map(x => x.id === c.id ? { ...x, private: priv } : x) }))} /></div>
        <p>Disponible {money(u.available)} de {money(c.limitMinor)} · cierra el {c.closeDay}, vence el {c.dueDay}</p>
        <p>Saldo pendiente: {money(u.pending)}</p>
        {st && <div className="row between wrap"><span>A pagar el {shortDate(st.date)}: <b>{money(st.amountMinor)}</b></span>
          <Confirm label="Pagar resumen" onYes={() => st.items.forEach(payDue)} /></div>}
        {state.plans.filter(p => p.cardId === c.id).map(planLine)}
        <div className="row wrap"><button onClick={() => setForm({ card: c })}>Agregar compra</button>
          <button onClick={() => setDebt(c)}>Cargar deuda anterior</button>
          <Confirm label="Eliminar tarjeta" onYes={() => update(s => ({ cards: s.cards.filter(x => x.id !== c.id), plans: s.plans.filter(p => p.cardId !== c.id) }))} /></div>
      </div>;
    })}
    <button onClick={() => setNewCard(true)}>Agregar tarjeta</button>

    <h3>Préstamos y deudas</h3>
    <div className="card">{state.plans.filter(p => p.type === 'loan').map(planLine)}
      <button onClick={() => setForm({ card: null })}>Agregar préstamo</button></div>

    {pendingInChat.length > 0 && state.cards.length > 0 && <>
      <h3>Compras con tarjeta sin asignar</h3>
      <p className="muted">Hoy cuentan enteras como gasto. Pasalas a una tarjeta para que se descuenten al pagar.</p>
      {pendingInChat.map(t => <div key={t.id} className="lockline"><span><b>{t.description || catName(state.categories, t.subcategoryId)}</b><small>{money(t.amountMinor)} en {t.installments ?? 1} cuota(s)</small></span>
        {state.cards.map(c => <button key={c.id} className="chip" onClick={() => setForm({ card: c, from: t.id })}>A {c.name}</button>)}</div>)}
    </>}
    {debt && <DebtForm card={debt} onClose={() => setDebt(null)} />}
    {newCard && <CardForm onClose={() => setNewCard(false)} />}
    {form && <PlanForm card={form.card} from={form.from} onClose={() => setForm(null)} />}
  </>;
}
