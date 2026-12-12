// Asistente financiero. Los números SIEMPRE salen de los registros; el modelo solo redacta.
import { budgetStatus, cashStatus, goalPlan, monthEnd, monthStart, periods, recommendations, summarize } from './finance';
import { committed, dues, type Plan, type Recurring } from './agenda';
import { strip } from './parser';
import type { Budget, Category, Goal, Tx } from './types';

export type Provider = 'rules' | 'local' | 'gemini' | 'zai';
export interface AiSettings { mode: 'auto' | 'manual'; online: 'gemini' | 'zai'; manual: Provider; localModel: string }
export type Network = 'wifi' | 'cellular' | 'none' | 'unknown';

/** En automático: wifi usa el servicio en línea; datos móviles, sin señal o red desconocida usan el local. */
export function chooseProvider(s: AiSettings, net: Network, ready: Record<Provider, boolean>): { provider: Provider; why: string } {
  const wanted: Provider = s.mode === 'manual' ? s.manual : net === 'wifi' ? s.online : 'local';
  const netName = { wifi: 'wifi', cellular: 'datos móviles', none: 'sin conexión', unknown: 'red no detectada' }[net];
  const base = s.mode === 'manual' ? 'elegido a mano' : `automático, ${netName}`;
  if (net === 'none' && (wanted === 'gemini' || wanted === 'zai')) return { provider: ready.local ? 'local' : 'rules', why: 'sin conexión' };
  if (!ready[wanted]) return { provider: 'rules', why: `${base}; el elegido no está configurado` };
  return { provider: wanted, why: base };
}

export interface Data { txs: Tx[]; categories: Category[]; budgets: Budget[]; goals: Goal[]; money: Record<string, number>; plans?: Plan[]; recurring?: Recurring[] }
const due = (d: Data, today: string) => committed({ plans: d.plans ?? [], recurring: d.recurring ?? [] }, d.txs, today);

const money = (v: number) => '$ ' + new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(v / 100);

/** Resumen sin descripciones ni datos de otras personas: es lo único que se le pasa a un modelo. */
export function context(d: Data, today: string): string {
  const name = (id: string) => d.categories.find(c => c.id === id)?.name ?? 'Otros';
  const lines: string[] = [`Fecha de hoy: ${today}.`];
  for (const [label, type] of [['Este mes', 'month'], ['Esta semana', 'week']] as const) {
    const p = periods(today, type);
    const now = summarize(d.txs, p.from, today), prev = summarize(d.txs, p.prevFrom, p.prevTo);
    lines.push(`${label}: ingresos ${money(now.income)}, gastos ${money(now.expense)}, resultado ${money(now.balance)}, apartado ${money(now.saved)}.`);
    lines.push(`${label} por rubro: ${[...now.byCategory].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${name(k)} ${money(v)}`).join('; ') || 'sin gastos'}.`);
    lines.push(`Mismo tramo del período anterior: gastos ${money(prev.expense)}.`);
  }
  const cash = cashStatus(d.money, d.txs, today, due(d, today));
  if (cash) lines.push(`Plata del mes: ${money(cash.amount)}; quedan ${money(cash.left)}; ${money(cash.perDayLeft)} por día.`);
  for (const b of budgetStatus(d.budgets, d.txs, today)) lines.push(`Presupuesto ${name(b.categoryId)}: ${money(b.spent)} de ${money(b.monthlyMinor)}.`);
  for (const g of d.goals) {
    const p = goalPlan(g, d.txs, today);
    lines.push(`Objetivo ${g.name}: ${money(p.saved)} de ${money(g.targetMinor)}.`);
  }
  return lines.join('\n');
}

/** Respuestas exactas a las preguntas frecuentes. null si no entiende la pregunta. */
export function answerWithRules(question: string, d: Data, today: string): string | null {
  const q = strip(question);
  const name = (id: string) => d.categories.find(c => c.id === id)?.name ?? 'Otros';
  const week = /\bsemana\b/.test(q), lastMonth = /\bmes pasado\b/.test(q);
  const from = week ? periods(today, 'week').from : lastMonth ? periods(today, 'month').prevFrom : monthStart(today);
  const to = lastMonth ? monthEnd(from) : today;
  const when = week ? 'esta semana' : lastMonth ? 'el mes pasado' : 'este mes';
  const s = summarize(d.txs, from, to);
  const scope = ` (registros del ${from} al ${to})`;

  if (/\b(vence|vencimiento|vencimientos|cuota|cuotas)\b/.test(q)) {
    const list = dues({ plans: d.plans ?? [], recurring: d.recurring ?? [] }, d.txs, '2000-01-01', monthEnd(today)).filter(x => !x.paid);
    return list.length ? `Pendiente hasta fin de mes:\n${list.map(x => `• ${x.date.slice(8)}/${x.date.slice(5, 7)} ${x.name}: ${money(x.amountMinor)}`).join('\n')}` : 'No hay vencimientos pendientes este mes.';
  }
  if (/\b(queda|quedan|disponible|llego|alcanza)\b/.test(q)) {
    const c = cashStatus(d.money, d.txs, today, due(d, today));
    if (!c) return 'Todavía no cargaste con cuánta plata contás este mes. Hacelo en Objetivos.';
    if (c.left <= 0) return `No queda plata del mes: te pasaste por ${money(-c.left)} sobre ${money(c.amount)}.`;
    return `Te quedan ${money(c.left)} de ${money(c.amount)}. Son ${money(c.perDayLeft)} por día hasta fin de mes` +
      (c.pending ? `, ya descontando ${money(c.pending)} pendientes.` : '.') +
      (c.runsOutDay ? ` A este ritmo se terminaría cerca del día ${c.runsOutDay}.` : '');
  }
  if (/\b(consejo|recomend|ahorrar|recortar)/.test(q)) {
    const r = recommendations(d.txs, today, name);
    return r.length ? r.map(x => `• ${x.text}\n  Datos: ${x.data}`).join('\n') : 'Todavía faltan registros para recomendar algo con fundamento.';
  }
  if (/\bobjetivos?\b|\bmeta\b/.test(q)) {
    if (!d.goals.length) return 'No tenés objetivos cargados.';
    return d.goals.map(g => { const p = goalPlan(g, d.txs, today); return `• ${g.name}: ${money(p.saved)} de ${money(g.targetMinor)} (${p.pct.toFixed(0)}%)`; }).join('\n');
  }
  if (/\b(cobre|ingrese|ingresos|gane)\b/.test(q)) return `Ingresos ${when}: ${money(s.income)}${scope}.`;
  if (/\b(en que|donde)\b.*\b(gast|mas)|\bmayor gasto\b/.test(q)) {
    const top = [...s.byCategory].sort((a, b) => b[1] - a[1]).slice(0, 3);
    return top.length ? `Donde más gastaste ${when}:\n${top.map(([k, v]) => `• ${name(k)}: ${money(v)}`).join('\n')}` : `No hay gastos registrados ${when}.`;
  }
  if (/\b(gaste|gasto|gastos|gastamos|gastado)\b/.test(q)) {
    // Palabra completa: "gasté" no es el rubro "Gas".
    const words = ` ${q.replace(/[^a-z0-9ñ]+/g, ' ')} `;
    const cat = d.categories.find(c => words.includes(` ${strip(c.name).replace(/[^a-z0-9ñ]+/g, ' ').trim()} `));
    if (!cat) return `Gastos ${when}: ${money(s.expense)}${scope}.`;
    const v = cat.parentId
      ? summarize(d.txs.filter(t => t.subcategoryId === cat.id), from, to).expense
      : s.byCategory.get(cat.id) ?? 0;
    return `En ${cat.name} ${when}: ${money(v)}${scope}.`;
  }
  return null;
}

export const RULES_HELP = 'Puedo responder: cuánto gasté (total o por rubro, semana o mes), cuánto me queda, en qué gasto más, ingresos, objetivos y consejos.';
