import { useEffect, useRef, useState } from 'react';
import { parseMessage } from '../../core/parser';
import { KIND_LABEL, type Tx } from '../../core/types';
import { answer, send, today, update, useStore } from './store';
import { Trash, catName, money, shortDate, sign } from './ui';

const EXAMPLES = ['Gasté 7000 en huevos y 5000 en verduras', 'Cobré 1.200.000 de sueldo', 'Le puse 70 mil de nafta'];

export function Chat({ onEdit }: { onEdit: (t: Tx) => void }) {
  const { state } = useStore();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [state.messages]);

  const submit = () => {
    const m = text.trim();
    if (!m) return;
    send(m, parseMessage(m, { today: today(), categories: state.categories, learned: state.learned }));
    setText('');
  };

  return <div className="chat">
    {state.messages.length > 0 && <div className="chat-tools"><Trash onYes={() => update(() => ({ messages: [] }))} /></div>}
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
