// Cálculos financieros. Todo en centavos de peso; funciones puras.
import { addDays } from './parser';
import type { Budget, Goal, Tx } from './types';

export const toARS = (t: Tx): number | null =>
  t.currency === 'ARS' ? t.amountMinor : t.fxRate ? Math.round(t.amountMinor * t.fxRate) : null;

export const active = (txs: Tx[]) => txs.filter(t => !t.deletedAt && t.status === 'done');

export interface Summary {
  income: number; expense: number; balance: number; saved: number; missingFx: number;
  byCategory: Map<string, number>;
}

export function summarize(txs: Tx[], from: string, to: string): Summary {
  const s: Summary = { income: 0, expense: 0, balance: 0, saved: 0, missingFx: 0, byCategory: new Map() };
  for (const t of active(txs)) {
    if (t.date < from || t.date > to) continue;
    if (!['income', 'expense', 'refund', 'saving', 'investment'].includes(t.kind)) continue; // transferencias, pago de tarjeta y préstamos no cuentan
    const v = toARS(t);
    if (v === null) { s.missingFx++; continue; }
    if (t.kind === 'income') s.income += v;
    else if (t.kind === 'saving' || t.kind === 'investment') s.saved += v;
    else {
      const sign = t.kind === 'refund' ? -1 : 1;
      s.expense += sign * v;
      const k = t.categoryId ?? 'otros';
      s.byCategory.set(k, (s.byCategory.get(k) ?? 0) + sign * v);
    }
  }
  s.balance = s.income - s.expense; // resultado real: ingresos menos gastos netos registrados
  return s;
}

export const monthStart = (d: string) => d.slice(0, 7) + '-01';
export function addMonths(d: string, n: number): string {
  const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + n, 1, 12));
  return t.toISOString().slice(0, 10);
}
export const monthEnd = (d: string) => addDays(addMonths(d, 1), -1);
export const weekStart = (d: string) => addDays(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7));

/** Período actual y el anterior recortado a los mismos días transcurridos (comparación justa). */
export function periods(today: string, type: 'week' | 'month') {
  const from = type === 'week' ? weekStart(today) : monthStart(today);
  const prevFrom = type === 'week' ? addDays(from, -7) : addMonths(from, -1);
  const elapsed = Math.round((Date.parse(today) - Date.parse(from)) / 864e5);
  let prevTo = addDays(prevFrom, elapsed);
  if (prevTo >= from) prevTo = addDays(from, -1);
  return { from, to: type === 'week' ? addDays(from, 6) : monthEnd(from), prevFrom, prevTo };
}

export interface Bucket { from: string; to: string; label: string; full: string }
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAYS_SHORT = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const dm = (d: string) => `${+d.slice(8)}/${+d.slice(5, 7)}`;

export const monthBucket = (d: string): Bucket => ({ from: monthStart(d), to: monthEnd(d),
  label: MONTHS_SHORT[+d.slice(5, 7) - 1], full: `${MONTHS_SHORT[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` });

/** Tramos de las gráficas: semana -> día por día; mes -> semana por semana; período -> según su largo. */
export function chartBuckets(mode: 'week' | 'month' | 'custom', from: string, to: string): { unit: 'día' | 'semana' | 'mes'; list: Bucket[] } {
  const days = from && to && from <= to ? Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1 : 0;
  const unit = mode === 'week' || (mode === 'custom' && days <= 14) ? 'día' : mode === 'month' || days <= 92 ? 'semana' : 'mes';
  const list: Bucket[] = [];
  for (let d = from; days && d <= to && list.length < 240;) {
    const end = unit === 'día' ? d : unit === 'semana' ? addDays(weekStart(d), 6) : monthEnd(d);
    const last = end > to ? to : end;
    if (unit === 'día') {
      const name = DAYS_SHORT[(new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7];
      list.push({ from: d, to: d, label: days <= 7 ? name : String(+d.slice(8)), full: `${name} ${dm(d)}` });
    } else if (unit === 'semana') {
      list.push({ from: d, to: last, label: dm(d), full: d === last ? dm(d) : `del ${dm(d)} al ${dm(last)}` });
    } else list.push({ ...monthBucket(d), from: d, to: last });
    d = addDays(last, 1);
  }
  return { unit, list: list.slice(-12 - (unit === 'mes' ? 0 : 8)) };
}

export const pctChange = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : null);

export function budgetStatus(budgets: Budget[], txs: Tx[], today: string, group?: { month: string; cats: Record<string, number> }) {
  const s = summarize(txs, monthStart(today), monthEnd(today));
  return budgets.map(b => {
    // Presupuesto compartido: cuenta lo de los dos (total del grupo, sin detalle de quién).
    const both = !b.private && group?.month === today.slice(0, 7) ? group.cats[b.categoryId] ?? 0 : 0;
    const spent = Math.max(s.byCategory.get(b.categoryId) ?? 0, both);
    const pct = (spent / b.monthlyMinor) * 100;
    const alert = pct >= 100 ? 100 : pct >= 90 ? 90 : pct >= 70 ? 70 : null;
    return { ...b, spent, left: b.monthlyMinor - spent, pct, alert: alert as 70 | 90 | 100 | null };
  });
}

/** Meses completos anteriores que tienen algún registro (máximo 3). */
function history(txs: Tx[], today: string) {
  const first = active(txs).map(t => t.date).sort()[0];
  if (!first) return [];
  return [1, 2, 3].map(i => addMonths(today, -i)).filter(m => monthEnd(m) >= first)
    .map(m => summarize(txs, m, monthEnd(m)));
}

export function suggestBudget(txs: Tx[], categoryId: string, today: string): number | null {
  const v = history(txs, today).map(s => s.byCategory.get(categoryId) ?? 0).sort((a, b) => a - b);
  if (!v.length) return null;
  const median = v.length % 2 ? v[(v.length - 1) / 2] : Math.round((v[v.length / 2 - 1] + v[v.length / 2]) / 2);
  return median > 0 ? median : null;
}

export function goalPlan(goal: Goal, txs: Tx[], today: string) {
  const contributed = active(txs).filter(t => t.goalId === goal.id && (t.kind === 'saving' || t.kind === 'investment'))
    .reduce((a, t) => a + (toARS(t) ?? 0), 0);
  const saved = goal.initialMinor + contributed + (goal.othersMinor ?? 0);
  const remaining = Math.max(0, goal.targetMinor - saved);
  const h = history(txs, today);
  const avgReal = h.length ? Math.round(h.reduce((a, s) => a + s.balance, 0) / h.length) : null;

  let monthly: number | null = null, months: number | null = null, basis = '';
  if (remaining === 0) { months = 0; monthly = 0; basis = 'Objetivo alcanzado'; }
  else if (goal.targetDate) {
    const days = Math.round((Date.parse(goal.targetDate) - Date.parse(today)) / 864e5);
    if (days > 0) { months = days / (365.25 / 12); monthly = Math.ceil(remaining / Math.max(months, 1)); basis = 'Según la fecha objetivo'; }
    else basis = 'La fecha objetivo ya pasó';
  } else if (goal.monthlyMinor && goal.monthlyMinor > 0) {
    monthly = goal.monthlyMinor; months = Math.ceil(remaining / monthly); basis = 'Según tu aporte mensual';
  } else if (avgReal && avgReal > 0) {
    monthly = avgReal; months = Math.ceil(remaining / monthly);
    basis = `Según tu resultado promedio de ${h.length} mes(es) registrados (estimación)`;
  } else basis = 'Faltan meses con ingresos y gastos para estimar; agregá una fecha o un aporte';

  return {
    saved, remaining, monthly, months, basis,
    weekly: monthly === null ? null : Math.ceil((monthly * 12) / (365.25 / 7)),
    daily: monthly === null ? null : Math.ceil((monthly * 12) / 365.25),
    pct: Math.min(100, (saved / goal.targetMinor) * 100),
  };
}

export function emergencyFundProposal(txs: Tx[], today: string): number | null {
  const h = history(txs, today).filter(s => s.expense > 0);
  return h.length ? Math.round(h.reduce((a, s) => a + s.expense, 0) / h.length) * 3 : null;
}

const money = (v: number) => '$ ' + new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(v / 100);

/** Recomendaciones basadas solo en registros; cada una dice qué datos usó. */
export function recommendations(txs: Tx[], today: string, catName: (id: string) => string): { text: string; data: string }[] {
  const p = periods(today, 'week');
  const now = summarize(txs, p.from, today), prev = summarize(txs, p.prevFrom, p.prevTo);
  const out: { text: string; data: string }[] = [];
  for (const [id, v] of [...now.byCategory].sort((a, b) => b[1] - a[1])) {
    const before = prev.byCategory.get(id) ?? 0, ch = pctChange(v, before);
    if (ch !== null && Math.abs(ch) >= 10) out.push({
      text: `${catName(id)}: ${ch > 0 ? 'subió' : 'bajó'} ${Math.abs(ch).toFixed(0)}% respecto de la semana anterior.`,
      data: `${money(v)} (${p.from} a ${today}) contra ${money(before)} (${p.prevFrom} a ${p.prevTo})`,
    });
  }
  const month = summarize(txs, monthStart(today), today);
  const top = [...month.byCategory].sort((a, b) => b[1] - a[1])[0];
  if (top && month.expense > 0 && top[1] > 0) {
    out.push({ text: `${catName(top[0])} es el rubro más grande del mes: ${((top[1] / month.expense) * 100).toFixed(0)}% de los gastos.`,
      data: `${money(top[1])} de ${money(month.expense)} registrados este mes` });
  }
  const varios = summarize(txs.filter(t => t.subcategoryId === 'varios'), addDays(today, -27), today).expense;
  const weekly = Math.round(varios / 4);
  if (weekly >= 100000) {
    const cut = Math.round(weekly / 4 / 10000) * 10000;
    out.push({ text: `Ahorro potencial (no realizado): con ${money(cut)} menos por semana en gastos varios serían unos ${money(cut * 4)} cada cuatro semanas.`,
      data: `Gastos varios de los últimos 28 días: ${money(varios)}` });
  }
  return out.slice(0, 5);
}

/** Plata del mes: lo que la persona dijo tener para gastar, menos lo gastado y lo apartado. */
export function cashStatus(amounts: Record<string, number>, txs: Tx[], today: string, due = 0) {
  const month = today.slice(0, 7);
  // Si no se cargó este mes, se toma el último cargado.
  const key = Object.keys(amounts).filter(k => k <= month).sort().pop();
  if (!key || !amounts[key]) return null;
  const amount = amounts[key];
  const s = summarize(txs, monthStart(today), today);
  const used = s.expense + s.saved;
  const left = amount - used;
  const pending = txs.filter(t => !t.deletedAt && t.status === 'pending' && t.kind === 'expense' && t.date <= monthEnd(today))
    .reduce((a, t) => a + (toARS(t) ?? 0), 0) + due;
  const day = Number(today.slice(8)), days = Number(monthEnd(today).slice(8));
  const perDayLeft = Math.max(0, Math.floor((left - pending) / (days - day + 1)));
  const pace = s.expense / day; // gasto promedio por día transcurrido
  const runsOutDay = left > 0 && pace > 0 && day + left / pace <= days ? Math.ceil(day + left / pace) : null;
  const pct = (left / amount) * 100;
  const level = left <= 0 ? 4 : pct <= 10 ? 3 : pct <= 25 ? 2 : pct <= 50 ? 1 : 0;
  return { month, amount, used, left, pending, perDayLeft, runsOutDay, pct, level, carried: key !== month, missingFx: s.missingFx };
}
