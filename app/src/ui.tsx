import { useState, type ReactNode } from 'react';
import { parseNumber } from '../../core/parser';
import { KIND_LABEL, type Category, type Currency, type Kind, type Tx } from '../../core/types';
import { removeTx, saveTx } from './store';

export const money = (minor: number, cur: Currency = 'ARS') =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: cur, maximumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);
export const shortDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const catName = (cats: Category[], id: string | null) => cats.find(c => c.id === id)?.name ?? '';
export const sign = (k: Kind) => (k === 'income' || k === 'refund' || k === 'loan_in' ? '+' : k === 'expense' ? '−' : '');

/** "1.500,50" o "1500" → centavos; null si no es un número positivo. */
export function toMinor(text: string): number | null {
  const v = parseNumber(text.trim().replace(/^\$\s*/, ''));
  return v && v > 0 ? Math.round(v * 100) : null;
}
export const fromMinor = (m: number) => (m / 100).toString().replace('.', ',');

export function Confirm({ label, onYes }: { label: string; onYes: () => void }) {
  const [armed, setArmed] = useState(false);
  return <button type="button" className="danger" onBlur={() => setArmed(false)} onClick={() => (armed ? (setArmed(false), onYes()) : setArmed(true))}>
    {armed ? '¿Seguro?' : label}</button>;
}

/** Limpia solo la pantalla del chat (los movimientos quedan). Dos toques para evitar accidentes. */
export function Trash({ onYes, disabled }: { onYes: () => void; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  return <button type="button" disabled={disabled} className={armed ? 'trash armed' : 'trash'} aria-label={armed ? 'Tocar de nuevo para limpiar el chat' : 'Limpiar chat'}
    title="Limpiar chat (los movimientos quedan guardados)" onBlur={() => setArmed(false)}
    onClick={() => (armed ? (setArmed(false), onYes()) : setArmed(true))}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M9 7V4h6v3M6 7l1 13h10l1-13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    {armed && <span>¿Limpiar?</span>}
  </button>;
}

export function Sheet({ title, onClose, actions, children }: { title: string; onClose: () => void; actions?: ReactNode; children: ReactNode }) {
  return <div className="overlay" onClick={onClose}>
    <div className="sheet" role="dialog" aria-label={title} onClick={e => e.stopPropagation()}>
      <header><h2>{title}</h2><span className="actions">{actions}<button onClick={onClose} aria-label="Cerrar">✕</button></span></header>
      {children}
    </div>
  </div>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

export function TxEditor({ tx, cats, onClose }: { tx: Tx; cats: Category[]; onClose: () => void }) {
  const [t, setT] = useState(tx);
  const [amount, setAmount] = useState(fromMinor(tx.amountMinor));
  const [fx, setFx] = useState(tx.fxRate ? String(tx.fxRate) : '');
  const [error, setError] = useState('');
  const needsCat = t.kind === 'expense' || t.kind === 'refund';
  const subs = cats.filter(c => c.parentId);
  const save = () => {
    const a = toMinor(amount);
    if (!a) return setError('Revisá el importe.');
    if (!t.date) return setError('Falta la fecha.');
    const sub = needsCat ? t.subcategoryId ?? 'varios' : null;
    saveTx({ ...t, amountMinor: a, subcategoryId: sub,
      categoryId: needsCat ? cats.find(c => c.id === sub)?.parentId ?? 'otros' : null,
      fxRate: t.currency === 'ARS' ? null : Number(fx.replace(',', '.')) || null });
    onClose();
  };
  return <Sheet title="Editar movimiento" onClose={onClose}>
    <Field label="Importe"><input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></Field>
    <Field label="Moneda"><select value={t.currency} onChange={e => setT({ ...t, currency: e.target.value as Currency })}>
      <option value="ARS">Pesos</option><option value="USD">Dólares</option><option value="EUR">Euros</option></select></Field>
    {t.currency !== 'ARS' && <Field label="Cotización (pesos por unidad)"><input inputMode="decimal" value={fx} onChange={e => setFx(e.target.value)} /></Field>}
    <Field label="Tipo"><select value={t.kind} onChange={e => setT({ ...t, kind: e.target.value as Kind })}>
      {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
    {needsCat && <Field label="Categoría"><select value={t.subcategoryId ?? 'varios'} onChange={e => setT({ ...t, subcategoryId: e.target.value })}>
      {cats.filter(c => !c.parentId).map(p => <optgroup key={p.id} label={p.name}>
        {subs.filter(c => c.parentId === p.id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
    </select></Field>}
    <Field label="Descripción"><input value={t.description} onChange={e => setT({ ...t, description: e.target.value })} /></Field>
    <Field label="Fecha"><input type="date" value={t.date} onChange={e => setT({ ...t, date: e.target.value })} /></Field>
    <Field label="Medio de pago"><select value={t.payment ?? ''} onChange={e => setT({ ...t, payment: e.target.value || null })}>
      {['', 'Efectivo', 'Débito', 'Crédito', 'Transferencia', 'Resumen de tarjeta'].map(p => <option key={p} value={p}>{p || 'Sin informar'}</option>)}</select></Field>
    <Field label="Estado"><select value={t.status} onChange={e => setT({ ...t, status: e.target.value as Tx['status'] })}>
      <option value="done">Realizado</option><option value="pending">Pendiente</option></select></Field>
    {error && <p className="error">{error}</p>}
    <div className="row"><Confirm label="Eliminar" onYes={() => { removeTx(tx); onClose(); }} /><button className="primary" onClick={save}>Guardar</button></div>
  </Sheet>;
}
