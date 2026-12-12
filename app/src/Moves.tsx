import { useState } from 'react';
import { KIND_LABEL, type Tx } from '../../core/types';
import { restoreTx, saveTx, today, useStore } from './store';
import { catName, money, shortDate, sign } from './ui';

export interface Filter { category?: string; from?: string; to?: string }

export function Moves({ onEdit, filter, setFilter }: { onEdit: (t: Tx) => void; filter: Filter; setFilter: (f: Filter) => void }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [deleted, setDeleted] = useState(false);
  const label = (t: Tx) => [t.description, catName(state.categories, t.subcategoryId) || KIND_LABEL[t.kind]].filter(Boolean).join(' · ');
  const list = state.txs
    .filter(t => !!t.deletedAt === deleted)
    .filter(t => !filter.category || (t.categoryId === filter.category && (t.kind === 'expense' || t.kind === 'refund')))
    .filter(t => (!filter.from || t.date >= filter.from) && (!filter.to || t.date <= filter.to))
    .filter(t => label(t).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  return <div className="page">
    <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar movimientos" />
    <div className="row wrap">
      {(filter.category || filter.from) && <button className="chip" onClick={() => setFilter({})}>
        {filter.category ? catName(state.categories, filter.category) : 'Período'} ✕</button>}
      <button className="chip" onClick={() => setDeleted(!deleted)}>{deleted ? '← Volver' : 'Ver eliminados'}</button>
    </div>
    {!list.length && <p className="empty">No hay movimientos para mostrar.</p>}
    <ul className="list">
      {list.map(t => <li key={t.id}>
        <button className="item" onClick={() => (deleted ? restoreTx(t) : onEdit(t))}>
          <span><b>{label(t)}</b><small>{shortDate(t.date)}{t.payment ? ` · ${t.payment}` : ''}{t.status === 'pending' ? ' · pendiente' : ''}{deleted ? ' · tocá para restaurar' : ''}</small></span>
          <strong className={sign(t.kind) === '+' ? 'in' : ''}>{sign(t.kind)} {money(t.amountMinor, t.currency)}</strong>
        </button>
        {t.status === 'pending' && !deleted && <button className="chip" onClick={() => saveTx({ ...t, status: 'done', date: today() })}>Marcar pagado hoy</button>}
      </li>)}
    </ul>
  </div>;
}
