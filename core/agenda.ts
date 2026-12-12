// Tarjetas, préstamos, gastos fijos y vencimientos. Funciones puras.
// Cada cuota cuenta como gasto cuando se paga (así no se suma dos veces la misma compra).
import { addMonths, monthEnd } from './finance';
import type { Tx } from './types';

export interface Card { id: string; name: string; limitMinor: number; closeDay: number; dueDay: number }
export interface Plan {
  id: string; type: 'card' | 'loan'; cardId: string | null; name: string; categoryId: string;
  installmentMinor: number; count: number; firstDue: string; principalMinor: number;
  paid: Record<number, string>;     // cuota -> id del movimiento que la pagó
  skipped: number;                  // cuotas ya pagadas antes de cargar el plan
}
export interface Recurring {
  id: string; name: string; amountMinor: number; categoryId: string; day: number; since: string; // AAAA-MM
  paid: Record<string, string>;     // AAAA-MM -> id del movimiento
}
export interface Due {
  key: string; source: 'card' | 'loan' | 'fixed'; id: string; index: number | string;
  date: string; name: string; amountMinor: number; categoryId: string; paid: boolean;
}

/** Día del mes, sin pasarse del último (31 en febrero -> 28 o 29). */
export function onDay(month: string, day: number): string {
  const last = +monthEnd(month.slice(0, 7) + '-01').slice(8, 10);
  return `${month.slice(0, 7)}-${String(Math.min(Math.max(1, day), last)).padStart(2, '0')}`;
}

/** Vencimiento del primer resumen que incluye una compra. */
export function firstDueDate(purchase: string, closeDay: number, dueDay: number): string {
  let close = onDay(purchase, closeDay);
  if (purchase > close) close = onDay(addMonths(purchase, 1), closeDay);
  const due = onDay(close, dueDay);
  return due > close ? due : onDay(addMonths(close, 1), dueDay);
}

export function planDues(p: Plan, txs: Tx[]): Due[] {
  const alive = new Set(txs.filter(t => !t.deletedAt).map(t => t.id));
  const day = +p.firstDue.slice(8, 10);
  return Array.from({ length: p.count }, (_, i) => ({
    key: `${p.id}:${i}`, source: p.type, id: p.id, index: i,
    date: onDay(addMonths(p.firstDue, i), day), name: `${p.name} (cuota ${i + 1}/${p.count})`,
    amountMinor: p.installmentMinor, categoryId: p.categoryId,
    paid: i < p.skipped || (!!p.paid[i] && alive.has(p.paid[i])),
  }));
}

export function fixedDues(r: Recurring, txs: Tx[], from: string, to: string): Due[] {
  const alive = new Set(txs.filter(t => !t.deletedAt).map(t => t.id));
  const out: Due[] = [];
  for (let m = (from.slice(0, 7) > r.since ? from.slice(0, 7) : r.since) + '-01'; m <= to; m = addMonths(m, 1)) {
    const date = onDay(m, r.day), key = m.slice(0, 7);
    if (date >= from && date <= to) out.push({
      key: `${r.id}:${key}`, source: 'fixed', id: r.id, index: key, date, name: r.name,
      amountMinor: r.amountMinor, categoryId: r.categoryId, paid: !!r.paid[key] && alive.has(r.paid[key]),
    });
  }
  return out;
}

export interface Agenda { plans: Plan[]; recurring: Recurring[] }
export function dues(a: Agenda, txs: Tx[], from: string, to: string): Due[] {
  return [
    ...a.plans.flatMap(p => planDues(p, txs).filter(d => d.date >= from && d.date <= to)),
    ...a.recurring.flatMap(r => fixedDues(r, txs, from, to)),
  ].sort((x, y) => x.date.localeCompare(y.date) || x.name.localeCompare(y.name));
}

/** Sin pagar hasta fin de mes, incluidos los atrasados. */
export function committed(a: Agenda, txs: Tx[], today: string): number {
  return dues(a, txs, '2000-01-01', monthEnd(today)).filter(d => !d.paid).reduce((s, d) => s + d.amountMinor, 0);
}

export function cardUsage(card: Card, plans: Plan[], txs: Tx[]) {
  const pending = plans.filter(p => p.cardId === card.id).flatMap(p => planDues(p, txs)).filter(d => !d.paid)
    .reduce((s, d) => s + d.amountMinor, 0);
  return { pending, available: card.limitMinor - pending };
}

export function loanSummary(p: Plan, txs: Tx[]) {
  const all = planDues(p, txs), left = all.filter(d => !d.paid).length;
  const total = p.installmentMinor * p.count;
  return {
    paid: p.count - left, left, pending: left * p.installmentMinor, total,
    interest: Math.max(0, total - p.principalMinor),
    // Aproximación lineal: el banco puede amortizar distinto.
    capitalLeft: Math.round((p.principalMinor * left) / p.count),
  };
}
