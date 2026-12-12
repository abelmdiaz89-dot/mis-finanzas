// Asistente financiero. Los números SIEMPRE salen de los registros; el modelo solo redacta.
import { budgetStatus, cashStatus, goalPlan, monthEnd, monthStart, periods, recommendations, summarize } from './finance';
import { cardUsage, committed, dues, loanSummary, type Card, type Plan, type Recurring } from './agenda';
import { HOWTO, findTopic, type Go } from './help';
import { addDays, strip } from './parser';
import type { Budget, Category, Goal, Tx } from './types';

export type Provider = 'rules' | 'local' | 'gemini' | 'zai';
export interface AiSettings { mode: 'auto' | 'manual'; online: 'gemini' | 'zai'; manual: Provider; localModel: string }
export type Network = 'wifi' | 'cellular' | 'none' | 'unknown';

/** En automático: wifi usa el servicio en línea; datos móviles, sin señal o red desconocida usan el local. */
export function chooseProvider(s: AiSettings, net: Network, ready: Record<Provider, boolean>): { provider: Provider; why: string } {
  // Con red no detectada (iPhone, navegador) y sin modelo descargado, se usa el online.
  const wanted: Provider = s.mode === 'manual' ? s.manual : net === 'wifi' || (net === 'unknown' && !ready.local && ready[s.online]) ? s.online : 'local';
  const netName = { wifi: 'wifi', cellular: 'datos móviles', none: 'sin conexión', unknown: 'red no detectada' }[net];
  const base = s.mode === 'manual' ? 'elegido a mano' : `automático, ${netName}`;
  if (net === 'none' && (wanted === 'gemini' || wanted === 'zai')) return { provider: ready.local ? 'local' : 'rules', why: 'sin conexión' };
  if (!ready[wanted]) return { provider: 'rules', why: `${base}; el elegido no está configurado` };
  return { provider: wanted, why: base };
}

export interface Data { txs: Tx[]; categories: Category[]; budgets: Budget[]; goals: Goal[]; money: Record<string, number>; plans?: Plan[]; recurring?: Recurring[]; cards?: Card[]; rates?: Rates }
export interface Quote { sell: number; buy?: number; from: string; at: string }
export interface Rates { USD?: Quote; EUR?: Quote; blue?: Quote }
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
  if (d.rates?.USD) lines.push(`Dólar (${d.rates.USD.from}) venta ${money(d.rates.USD.sell * 100)}.`);
  const pend = committed({ plans: d.plans ?? [], recurring: d.recurring ?? [] }, d.txs, today);
  if (pend) lines.push(`Vencimientos sin pagar hasta fin de mes: ${money(pend)}.`);
  return lines.join('\n');
}

const day = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const asksRate = (q: string) => /\b(dolar|dolares|usd|euro|euros|cotizacion|blue)\b/.test(strip(q)) && !/\b(gaste|pague|compre|cobre|gastado)\b/.test(strip(q));

function rateAnswer(q: string, d: Data): string {
  const euro = /\beuros?\b/.test(q), r = euro ? d.rates?.EUR : d.rates?.USD, unit = euro ? 'euro' : 'dólar';
  if (!r) return `No tengo la cotización del ${unit}. Revisá la conexión o cargala a mano en Configuración > Cotizaciones.`;
  const ars = (v: number) => money(v * 100);
  const n = q.match(/(\d[\d.]*(?:,\d+)?)\s*(mil\b|millones?\b|lucas\b)?\s*(de\s+)?(dolares|dolar|usd|euros?|pesos)/);
  if (n) {
    const value = Number(n[1].replace(/\./g, '').replace(',', '.')) * (n[2]?.startsWith('mill') ? 1e6 : n[2] ? 1000 : 1);
    if (value > 0) return n[4] === 'pesos'
      ? `${ars(value)} son unos ${(value / r.sell).toFixed(2).replace('.', ',')} ${euro ? 'euros' : 'dólares'} a ${ars(r.sell)} (${r.from}).`
      : `${value.toLocaleString('es-AR')} ${euro ? 'euros' : 'dólares'} son ${ars(value * r.sell)} a ${ars(r.sell)} (${r.from}).`;
  }
  const lines = [`${euro ? 'Euro' : 'Dólar'} ${r.from}: ${r.buy ? `compra ${ars(r.buy)}, ` : ''}venta ${ars(r.sell)}.`];
  if (!euro && d.rates?.blue) lines.push(`Blue: ${d.rates.blue.buy ? `compra ${ars(d.rates.blue.buy)}, ` : ''}venta ${ars(d.rates.blue.sell)}.`);
  lines.push(`Dato del ${day(r.at)}.`);
  return lines.join('\n');
}

/** Separa las consultas que pide el modelo ("CONSULTA: ...") del texto libre. */
export function parseModel(text: string): { queries: string[]; rest: string } {
  const queries: string[] = [], rest: string[] = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\W*CONSULTA[\s*]*:[\s*"]*(.+?)[\s*"]*$/i);
    if (m) queries.push(m[1].trim()); else rest.push(line);
  }
  return { queries: queries.slice(0, 4), rest: rest.join('\n').trim() };
}

export interface Reply { text: string; kind: 'rate' | 'help' | 'money'; go?: Go }

/** Responde sin modelo: cotizaciones, ayuda de la app y preguntas sobre los registros. null si no entiende. */
export function reply(question: string, d: Data, today: string): Reply | null {
  const q = strip(question);
  const help = (): Reply | null => {
    const t = findTopic(q);
    return t ? { text: t.text, kind: 'help', go: t.go } : null;
  };
  if (/\bque (podes|puedes|sabes) hacer\b|^\s*(hola|buenas|buen dia)\b/.test(q)) return { kind: 'help', text: RULES_HELP };
  if (HOWTO.test(q)) { const h = help(); if (h) return h; }
  if (asksRate(question)) return { kind: 'rate', text: rateAnswer(q, d) };
  const money_ = answerWithRules(question, d, today);
  return money_ ? { kind: 'money', text: money_ } : help();
}

/** Respuestas exactas a las preguntas frecuentes. null si no entiende la pregunta. */
/** Formas comunes de decir lo mismo, para entender sin modelo. */
export const plain = (q: string) => strip(q)
  .replace(/\b(guita|mangos?|billete)\b/g, 'plata')
  .replace(/\bse (me|nos) (fue|va|esta yendo|fueron|van)\b/g, 'gaste')
  .replace(/\b(fui gastando|llevo gastado|llevo gastados|vengo gastando|me gaste|nos gastamos|garpe)\b/g, 'gaste')
  .replace(/\bcuanta plata (tengo|hay)\b/g, 'cuanto queda')
  .replace(/\b(morfi|comer)\b/g, 'comida');

export function answerWithRules(question: string, d: Data, today: string): string | null {
  const q = plain(question);
  const name = (id: string) => d.categories.find(c => c.id === id)?.name ?? 'Otros';
  const week = /\bsemana\b/.test(q), lastMonth = /\bmes pasado\b/.test(q);
  const from = week ? periods(today, 'week').from : lastMonth ? periods(today, 'month').prevFrom : monthStart(today);
  const to = lastMonth ? monthEnd(from) : today;
  const when = week ? 'esta semana' : lastMonth ? 'el mes pasado' : 'este mes';
  const s = summarize(d.txs, from, to);
  const scope = ` (registros del ${from} al ${to})`;

  const live = d.txs.filter(t => !t.deletedAt);
  if (/\bultimos?\b.*\b(movimientos?|gastos?|registros?)\b|\bultimo (gasto|movimiento)\b/.test(q)) {
    const list = [...live].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, /\bultimo (gasto|movimiento)\b/.test(q) ? 1 : 5);
    return list.length ? list.map(t => `• ${day(t.date)} ${t.description || name(t.subcategoryId ?? '')}: ${money(t.amountMinor)}${t.currency === 'ARS' ? '' : ` (${t.currency})`}`).join('\n') : 'Todavía no hay movimientos.';
  }
  if (/\b(deuda|deudas|debo|tarjetas?|prestamos?)\b/.test(q) && !/\b(gaste|pague)\b/.test(q)) {
    const plans = d.plans ?? [], cards = d.cards ?? [];
    const lines = [
      ...cards.map(c => { const u = cardUsage(c, plans, d.txs); return `• ${c.name}: debés ${money(u.pending)}, disponible ${money(u.available)}`; }),
      ...plans.filter(p => p.type === 'loan').map(p => { const s = loanSummary(p, d.txs); return `• ${p.name}: faltan ${s.left} cuotas, ${money(s.pending)}`; }),
    ];
    return lines.length ? lines.join('\n') : 'No hay tarjetas ni préstamos cargados en este teléfono.';
  }
  if (/\bpresupuestos?\b/.test(q)) {
    const b = budgetStatus(d.budgets, d.txs, today);
    return b.length ? b.map(x => `• ${name(x.categoryId)}: ${money(x.spent)} de ${money(x.monthlyMinor)} (${x.pct.toFixed(0)}%)`).join('\n') : 'No tenés presupuestos. Se cargan en Objetivos.';
  }
  if (/\b(hoy|ayer)\b/.test(q) && /\b(gaste|gasto|gastos|gastamos)\b/.test(q)) {
    const date = /\bayer\b/.test(q) ? addDays(today, -1) : today;
    const one = summarize(d.txs, date, date);
    return `Gastos del ${day(date)}: ${money(one.expense)}.`;
  }
  if (/\bpromedio\b|\bpor dia\b/.test(q) && /\bgast/.test(q)) return `Gastás en promedio ${money(Math.round(summarize(d.txs, monthStart(today), today).expense / Number(today.slice(8))))} por día este mes.`;
  if (/\b(como (voy|vamos|venimos|vengo)|resumen|balance)\b/.test(q)) {
    const p = periods(today, week ? 'week' : 'month');
    const now = summarize(d.txs, p.from, today), prev = summarize(d.txs, p.prevFrom, p.prevTo);
    return `${week ? 'Esta semana' : 'Este mes'}: ingresos ${money(now.income)}, gastos ${money(now.expense)}, resultado ${money(now.balance)}, apartado ${money(now.saved)}.\nEl período anterior, a esta altura, llevabas ${money(prev.expense)} de gastos.`;
  }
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
    const word = q.match(/\b(?:en|de) (?:el |la |los |las )?([a-z0-9ñ]{3,})/)?.[1];
    if (!cat && word && !['este', 'esta', 'mes', 'semana', 'total', 'pasado', 'pasada'].includes(word)) {
      const found = d.txs.filter(t => t.date >= from && t.date <= to && strip(t.description).includes(word));
      const v = summarize(found, from, to).expense;
      return v ? `En "${word}" ${when}: ${money(v)}${scope}.` : `No encontré gastos con "${word}" ${when}.`;
    }
    if (!cat) return `Gastos ${when}: ${money(s.expense)}${scope}.`;
    const v = cat.parentId
      ? summarize(d.txs.filter(t => t.subcategoryId === cat.id), from, to).expense
      : s.byCategory.get(cat.id) ?? 0;
    return `En ${cat.name} ${when}: ${money(v)}${scope}.`;
  }
  return null;
}

export const RULES_HELP = 'Preguntame por tus gastos, cuánto te queda, vencimientos, deudas, el dólar, o dónde está algo y cómo usarlo. También anoto: "anotá 5000 de pan".';
