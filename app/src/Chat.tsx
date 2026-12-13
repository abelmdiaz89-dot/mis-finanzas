import { useEffect, useRef, useState } from 'react';
import { parseMessage } from '../../core/parser';
import { KIND_LABEL, type Tx } from '../../core/types';
import { answer, answerTypedPayment, choosePay, getState, logStock, removePlan, send, today, update, useStore } from './store';
import { stockCommand } from '../../core/shop-assistant';
import { applyPhrase, shopData } from './shop-store';
import { planDues } from '../../core/agenda';
import { Confirm, Trash, catName, money, shortDate, sign } from './ui';

const EXAMPLES = ['Gasté 7000 en huevos y 5000 en verduras', 'Cobré 1.200.000 de sueldo', 'Le puse 70 mil de nafta'];

export function Chat({ onEdit, onShop }: { onEdit: (t: Tx) => void; onShop: (view?: string) => void }) {
  const { state } = useStore();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [state.messages]);

  const submit = () => {
    const m = text.trim();
    if (!m) return;
    const stock = stockCommand(m, shopData(getState()));
    if (stock) logStock(m, applyPhrase(stock));
    else if (!answerTypedPayment(m)) send(m, parseMessage(m, { today: today(), categories: state.categories, learned: state.learned }));
    setText('');
  };

  return <div className="chat">
    <div className="chat-tools">
      <button type="button" className="trash cart" aria-label="Compras inteligentes" title="Compras inteligentes" onClick={() => onShop()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11h10.2L20 7H6M9 20h.01M17 20h.01" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <Trash disabled={!state.messages.length} onYes={() => update(() => ({ messages: [] }))} />
    </div>
    <div className="bubbles">
      {!state.messages.length && <div className="empty">
        <p>Escribí tus movimientos como en un chat.</p>
        {EXAMPLES.map(e => <button key={e} className="chip" onClick={() => setText(e)}>{e}</button>)}
      </div>}
      {state.messages.slice(-200).map(m => <div key={m.id} className="exchange">
        <div className="bubble mine">{m.text}<time>{new Date(m.at).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time></div>
        {m.replies.map(r => {
          if (r.type === 'ask') return <div key={r.id} className="bubble theirs ask">
            <p>{r.question}</p>
            {r.options.length > 0 && <div className="options">
              {r.options.map(o => <button key={o.label} className="chip" onClick={() => answer(m.id, r.id, o.draft)}>{o.label}</button>)}
              <button className="chip" onClick={() => answer(m.id, r.id, null)}>Cancelar</button></div>}
          </div>;
          if (r.type === 'pay') {
            const total = r.drafts.reduce((a, d) => a + d.amountMinor, 0), many = r.drafts.length > 1;
            const what = r.drafts.map(d => `${money(d.amountMinor, d.currency)} ${d.description || catName(state.categories, d.subcategoryId)}`).join(' · ');
            return <div key={r.id} className="bubble theirs ask">
              <p>{r.only === 'card' ? '¿Con qué tarjeta' : '¿Cómo'} {r.only === 'card' ? (many ? 'fueron' : 'fue') : (many ? 'pagaste estos gastos' : 'lo pagaste')}?</p>
              <p className="muted">{what}{many ? ` (${money(total)})` : ''}</p>
              <p className="muted">Todavía no está anotado: elegí una opción.</p>
              <div className="options">
                {r.only !== 'card' && ['Efectivo', 'Débito', 'Transferencia'].map(p => <button key={p} className="chip" onClick={() => choosePay(m.id, r.id, { payment: p, cardId: null })}>{p}</button>)}
                {state.cards.map(c => <button key={c.id} className="chip" onClick={() => choosePay(m.id, r.id, { payment: 'Crédito', cardId: c.id })}>💳 {c.name}</button>)}
                {!state.cards.length && <button className="chip" onClick={() => choosePay(m.id, r.id, { payment: 'Crédito', cardId: null })}>Tarjeta de crédito</button>}
                <button className="chip" onClick={() => choosePay(m.id, r.id, null)}>Cancelar</button></div>
            </div>;
          }
          if (r.type === 'stock') return <button key={r.text} className="bubble theirs record" onClick={() => onShop('shop:despensa')}>
            <span className="check">🛒 Despensa</span><span>{r.text}</span></button>;
          if (r.type === 'plan') {
            const p = state.plans.find(x => x.id === r.planId);
            if (!p) return <div key={r.planId} className="bubble theirs muted">Compra con tarjeta eliminada</div>;
            const next = planDues(p, state.txs).find(d => !d.paid);
            return <div key={p.id} className="bubble theirs record planrec">
              <span className="check">💳 Anotado en {state.cards.find(c => c.id === p.cardId)?.name ?? 'la tarjeta'}</span>
              <strong>{money(p.principalMinor)}</strong>
              <span>{[catName(state.categories, p.categoryId), p.name].join(' · ')}</span>
              <span className="muted">{p.count > 1 ? `${p.count} cuotas de ${money(p.installmentMinor)}` : '1 pago'}{next ? ` · vence ${shortDate(next.date)}` : ' · pagado'}</span>
              <span className="muted">Se descuenta cuando pagás el resumen.</span>
              {r.notes.map(n => <span key={n} className="note">{n}</span>)}
              <Confirm label="Eliminar" onYes={() => removePlan(p.id)} />
            </div>;
          }
          const t = state.txs.find(x => x.id === r.txId);
          if (!t) return null;
          if (t.deletedAt) return <div key={t.id} className="bubble theirs muted">Registro eliminado</div>;
          return <button key={t.id} className="bubble theirs record" onClick={() => onEdit(t)}>
            <span className="check">{t.status === 'pending' ? '⏳ Pendiente' : '✓ Registrado'} · {KIND_LABEL[t.kind]}</span>
            <strong>{sign(t.kind)} {money(t.amountMinor, t.currency)}</strong>
            <span>{[catName(state.categories, t.categoryId), catName(state.categories, t.subcategoryId), t.description].filter(Boolean).join(' · ')}</span>
            <span className="muted">{shortDate(t.date)}{t.payment ? ` · ${t.payment}` : ''}{t.installments ? ` · ${t.installments} cuotas` : ''}</span>
            {t.currency !== 'ARS' && !t.fxRate && <span className="error">Falta la cotización: no entra en los totales en pesos.</span>}
            {r.notes.map(n => <span key={n} className="note">{n}</span>)}
          </button>;
        })}
      </div>)}
      <div ref={end} />
    </div>
    <form className="composer" onSubmit={e => { e.preventDefault(); submit(); }}>
      <input value={text} onChange={e => setText(e.target.value)} placeholder="Ej.: gasté 8000 en almuerzo" aria-label="Escribir movimiento" />
      <button type="submit" className="send" aria-label="Enviar">➤</button>
    </form>
  </div>;
}
