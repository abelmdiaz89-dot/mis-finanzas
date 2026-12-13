// Intérprete de mensajes en español rioplatense. Regla de oro: nunca inventar un importe.
import { PHRASES } from './categories';
import type { Category, Currency, Kind } from './types';

export interface Draft {
  kind: Kind;
  amountMinor: number;
  currency: Currency;
  categoryId: string | null;
  subcategoryId: string | null;
  description: string;
  date: string;
  payment: string | null;
  status: 'done' | 'pending';
  installments: number | null;
  source: string;
}
export type Result =
  | { type: 'draft'; draft: Draft; notes: string[] }
  | { type: 'ask'; question: string; options: { label: string; draft: Draft }[]; source: string };

export interface Context {
  today: string;                        // AAAA-MM-DD
  categories: Category[];
  learned?: Record<string, string>;     // palabra -> id de subcategoría confirmada
}

export const strip = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function validDate(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d, 12));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
}

/** Saca la fecha del texto. Sin año explícito toma la más reciente (o la próxima si es un pendiente). */
function extractDate(s: string, today: string, future: boolean): { text: string; date: string | null; bad: boolean } {
  let date: string | null = null, bad = false;
  const year = Number(today.slice(0, 4));
  const pick = (d: number, m: number, y?: number) => {
    let r = validDate(y ?? year, m, d);
    if (r && y === undefined) {
      if (!future && r > today) r = validDate(year - 1, m, d);
      else if (future && r < today) r = validDate(year + 1, m, d);
    }
    if (r) date = r; else bad = true;
  };
  s = s.replace(/\b(?:el )?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/, (_, d, m, y) => {
    pick(+d, +m, y ? (+y < 100 ? 2000 + +y : +y) : undefined); return ' ';
  });
  s = s.replace(new RegExp(`\\b(?:el )?(\\d{1,2}) de (${MONTHS.join('|')})(?: (?:de )?(\\d{4}))?\\b`), (_, d, m, y) => {
    pick(+d, MONTHS.indexOf(m) + 1, y ? +y : undefined); return ' ';
  });
  // "el 5 gasté..." o "... el 5": día del mes
  s = s.replace(/\bel (\d{1,2})(?=\s*$|\s+(?:gaste|pague|compre|cobre)\b)/, (_, d) => { pick(+d, Number(today.slice(5, 7))); return ' '; });
  s = s.replace(/\b(anteayer|antes de ayer|antier)\b/, () => { date = addDays(today, -2); return ' '; });
  s = s.replace(/\bayer\b|\banoche\b/, () => { date = addDays(today, -1); return ' '; });
  s = s.replace(/\bpasado manana\b/, () => { date = addDays(today, 2); return ' '; });
  if (future) s = s.replace(/(?<!(la|por la) )\bmanana\b/, () => { date = addDays(today, 1); return ' '; });
  s = s.replace(/\bhoy\b/, () => { date = today; return ' '; });
  s = s.replace(new RegExp(`\\bel (${DAYS.join('|')})(?: pasado)?\\b`), (_, d) => {
    const diff = DAYS.indexOf(d) - new Date(today + 'T12:00:00Z').getUTCDay();
    date = addDays(today, future ? (diff + 7) % 7 || 7 : -((-diff + 7) % 7)); return ' ';
  });
  return { text: s, date, bad };
}

/** "70.000" → 70000, "1.234,50" → 1234.5, "1,5" → 1.5. Devuelve null si el formato es dudoso. */
export function parseNumber(raw: string): number | null {
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(raw)) return Number(raw.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(raw)) return Number(raw.replace(/,/g, ''));
  if (/^\d+([.,]\d{1,2})?$/.test(raw)) return Number(raw.replace(',', '.'));
  return null;
}

interface Money { value: number; currency: Currency | null; explicit: boolean; start: number; end: number }

const CUR = '(?:u\\$s|us\\$|usd|u\\$d|dolares|dolar|euros|euro|€|pesos|ars|\\$)';
const MULT = '(?:millones|millon|palos|palo|mil|lucas|luca|k)';
const MONEY_RE = new RegExp(`(${CUR})?\\s*(\\d+(?:[.,]\\d+)*)(?:\\s*(${MULT})(?![a-z]))?(\\s+y medio)?(?:\\s*(${CUR})(?![a-z]))?`, 'g');
// Números que NO son dinero: cantidades, porcentajes, horas, cuotas, modelos.
const UNIT_AFTER = /^\s*(?:kg|kgs|kilos?|gr|grs|gramos|lts?|litros?|unidades|docenas?|cuotas?|%|hs|horas|km|x\b|dias|meses|anos|personas)\b/;

function curOf(c: string | undefined): Currency | null {
  if (!c) return null;
  if (/u\$s|us\$|usd|u\$d|dolar/.test(c)) return 'USD';
  if (/euro|€/.test(c)) return 'EUR';
  return c === 'pesos' || c === 'ars' ? 'ARS' : null;
}

export function findMoney(s: string): { money: Money[]; malformed: boolean } {
  const money: Money[] = [];
  let malformed = false;
  for (const m of s.matchAll(MONEY_RE)) {
    const [full, c1, num, mult, half, c2] = m;
    const start = m.index!, end = start + full.length;
    const before = s.slice(0, start + full.indexOf(num));
    if (/[a-z]$/.test(before)) continue;                         // "a4", "ps5"
    if (!c1 && !c2 && !mult && UNIT_AFTER.test(s.slice(end))) continue;
    let value = parseNumber(num);
    if (value === null) { malformed = true; continue; }
    if (mult) {
      if (/mill|palo/.test(mult)) value = (value + (half ? 0.5 : 0)) * 1_000_000;
      else value = (value + (half ? 0.5 : 0)) * 1000;
    }
    const currency = curOf(c2) ?? curOf(c1);
    money.push({ value, currency, explicit: !!(mult || c1 || c2), start, end });
  }
  // Compuestos: "1 millon 200 mil", "12 mil 500"
  for (let i = 0; i < money.length - 1; i++) {
    const a = money[i], b = money[i + 1];
    const gap = s.slice(a.end, b.start).trim();
    const ta = s.slice(a.start, a.end), tb = s.slice(b.start, b.end);
    const millionThenThousand = /millon|palo/.test(ta) && /mil\b|luca|k\b/.test(tb) && !/millon/.test(tb);
    const thousandThenUnits = /mil$|lucas?$/.test(ta.trim()) && /^\d{3}$/.test(tb.trim());
    if ((gap === '' || gap === 'y') && (millionThenThousand || thousandThenUnits)) {
      money.splice(i, 2, { ...a, value: a.value + b.value, end: b.end, currency: a.currency ?? b.currency });
      i--;
    }
  }
  return { money, malformed };
}

/** Separa un mensaje en movimientos. Los tramos sin número se pegan al vecino. */
export function splitMessage(s: string): string[] {
  const parts = s.split(/\n|;|,(?!\d)|\.(?=\s)|\s+(?:y|e|ademas|tambien|despues|mas)\s+(?!medio\b)/)
    .map(p => p.trim()).filter(Boolean);
  const out: string[] = [];
  let carry = '';
  for (const p of parts) {
    const t = carry ? `${carry} y ${p}` : p;
    if (/\d/.test(extractDate(p, '2000-06-15', false).text)) { out.push(t); carry = ''; }
    else carry = t;
  }
  if (carry) { if (out.length) out[out.length - 1] += ` y ${carry}`; else out.push(carry); }
  // "7000 en huevos 5000 en verduras" (sin separador)
  return out.flatMap(seg => {
    const money = findMoney(seg).money.filter(m => !/\bel\s*$/.test(seg.slice(0, m.start))); // "el 20 de..." es fecha
    if (money.length < 2 || !money.every(m => /^\s*(en|de|para)\b/.test(seg.slice(m.end)))) return [seg];
    return money.map((m, i) => seg.slice(i ? m.start : 0, money[i + 1]?.start ?? seg.length).trim());
  });
}

const RULES: [Kind, RegExp][] = [
  ['refund', /\b(me devolvieron|devolucion|reintegro|reintegraron|reembolso|reembolsaron)\b/],
  ['card_payment', /\b(pague|pago|abone)\b.*\b(tarjeta|visa|mastercard)\b(?!.*\bcon\b)|\bresumen de (la )?tarjeta\b/],
  ['loan_in', /\b(me prestaron|pedi prestado|me dieron un prestamo|saque un (prestamo|credito))\b/],
  ['saving', /\b(ahorre|guarde|aparte|compre (\S+ )?(dolares|usd|euros))\b/],
  ['investment', /\b(inverti|plazo fijo|compre (acciones|cedears|cripto))\b/],
  ['transfer', /\b(pase|movi|transferi)\b.*\b(a mi|a la cuenta|a mercado pago|al banco)\b|\b(saque|retire)\b.*\b(cajero|del banco)\b|\bextraccion\b/],
  ['income', /\b(cobre|cobro|me pagaron|me depositaron|ingreso|ingresaron|sueldo|aguinaldo|vendi|gane|horas extras)\b/],
];
const SPEND = /\b(gaste|gasto|pague|pago|compre|puse|cargue|abone|sali[oó])\b/;

const PAYMENTS: [RegExp, string][] = [
  [/\b(en )?efectivo\b|\bcash\b/, 'Efectivo'],
  [/\b(con )?(la )?(tarjeta de )?debito\b/, 'Débito'],
  [/\bcon (la )?(tarjeta( de credito)?|credito|visa|mastercard|naranja)\b|\ben \d+ cuotas\b|\btarjeta de credito\b|\bcredito$/, 'Crédito'],
  [/\b(por|con) (transferencia|mercado pago|mp)\b/, 'Transferencia'],
];

const STOP = new Set(('a al con de del el en la las lo los para por un una unos unas y e me le les se mi su que ' +
  'gaste gasto pague pago compre puse cargue abone cobre cobro salio hoy ayer pesos efectivo debito credito tarjeta ' +
  'transferencia cuotas tengo debo pagar vence fue').split(' '));

export const tokens = (s: string) => strip(s).split(/[^a-z]+/).filter(w => w.length > 2 && !STOP.has(w));

export function classify(text: string, ctx: Context): { categoryId: string; subcategoryId: string; sure: boolean } {
  const t = ` ${strip(text).replace(/[^a-z0-9]+/g, ' ')} `;
  const byId = new Map(ctx.categories.map(c => [c.id, c]));
  const found = (id: string) => ({ categoryId: byId.get(id)!.parentId ?? id, subcategoryId: id, sure: true });
  // 1) lo aprendido de confirmaciones anteriores
  for (const w of tokens(text)) { const id = ctx.learned?.[w]; if (id && byId.has(id)) return found(id); }
  // 2) frases, 3) palabras sueltas, 4) nombre de la categoría (sirve para las personalizadas)
  let best: { id: string; score: number } | null = null;
  for (const c of ctx.categories) {
    if (!c.parentId) continue;
    let kw = strip((c.keywords ?? []).join(' '));
    let score = 0;
    for (const p of PHRASES) if (kw.includes(p)) { kw = kw.replace(p, ' '); if (t.includes(` ${p} `)) score = Math.max(score, 100 + p.length); }
    for (const w of kw.split(/\s+/)) if (w && t.includes(` ${w} `)) score = Math.max(score, w.length);
    const name = strip(c.name);
    if (t.includes(` ${name} `)) score = Math.max(score, name.length);
    if (score && (!best || score > best.score)) best = { id: c.id, score };
  }
  if (best) return found(best.id);
  const fallback = byId.has('varios') ? 'varios' : ctx.categories.find(c => c.parentId)!.id;
  return { ...found(fallback), sure: false };
}

const fmt = (v: number) => new Intl.NumberFormat('es-AR').format(v);

export function parseMessage(message: string, ctx: Context): Result[] {
  const clean = strip(message).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const globalDate = extractDate(clean, ctx.today, /\b(tengo que|debo|vence)\b/.test(clean)).date;
  let lastVerbKind: Kind | null = null;

  // Para citar en las preguntas lo que la persona escribió, con sus tildes.
  const low = message.toLowerCase().replace(/\s+/g, ' ').trim();
  const original = (seg: string) => { const i = clean.indexOf(seg); return i >= 0 && low.length === clean.length ? low.slice(i, i + seg.length) : seg; };

  return splitMessage(clean).map((seg): Result => {
    const said = original(seg);
    const nothing = (question: string): Result => ({ type: 'ask', question, options: [], source: seg });
    if (/\bno (gaste|pague|compre|cobre)\b/.test(seg)) return nothing('Entendí que eso no ocurrió, así que no registré nada.');
    if (/\b(voy a|quiero|pienso|podria|queria)\b/.test(seg)) return nothing('Parece un plan, no un movimiento hecho. No lo registré.');
    const pending = /\b(tengo que pagar|debo pagar|falta pagar|vence)\b/.test(seg);
    const { text, date, bad } = extractDate(seg, ctx.today, pending);
    if (bad) return nothing(`La fecha de "${said}" no existe. ¿Me la escribís de nuevo?`);
    const inst = text.match(/\b(?:en )?(\d{1,3}) cuotas\b/);
    const { money, malformed } = findMoney(text);
    if (malformed) return nothing(`No entiendo el formato del número en "${said}". ¿Cuál es el importe?`);
    if (!money.length) return nothing(`No encontré un importe en "${said}". ¿Cuánto fue? Escribilo de nuevo con el número.`);

    let kind: Kind = RULES.find(([, re]) => re.test(text))?.[0] ?? (SPEND.test(text) || pending ? 'expense' : lastVerbKind ?? 'expense');
    if (SPEND.test(text) || RULES.some(([, re]) => re.test(text))) lastVerbKind = kind;
    const payment = PAYMENTS.find(([re]) => re.test(text))?.[1] ?? null;

    const build = (m: Money, k: Kind = kind, value = m.value): Draft => {
      const desc = (text.slice(0, m.start) + ' ' + text.slice(m.end))
        .replace(/\b(gaste|gasto|pague|compre|le puse|puse|cargue|abone|cobre|tengo que pagar|debo pagar)\b/g, ' ')
        .replace(/\b(en efectivo|con (la )?(tarjeta( de (credito|debito))?|debito|credito)|con (la )?(visa|mastercard|naranja)|en \d+ cuotas)\b/g, ' ')
        .replace(/\s+/g, ' ').trim().replace(/^((en|de|del|por|la|el|las|los|un|una)\s+)+/, '').replace(/(\s+(a|al|en|de|del|por|y|x|son|fue|sale|salio))+$/, '');
      const needsCat = k === 'expense' || k === 'refund';
      const cat = needsCat ? classify(desc || text, ctx) : null;
      // Se recupera la redacción original (con tildes) de la descripción.
      const i = strip(message).indexOf(desc);
      const pretty = desc && i >= 0 && strip(message).length === message.length ? message.slice(i, i + desc.length) : desc;
      return {
        kind: k, amountMinor: Math.round(value * 100), currency: m.currency ?? 'ARS',
        categoryId: cat?.categoryId ?? null, subcategoryId: cat?.subcategoryId ?? null,
        description: pretty ? pretty[0].toUpperCase() + pretty.slice(1) : '',
        date: date ?? globalDate ?? ctx.today, payment, status: pending ? 'pending' : 'done',
        installments: inst ? Number(inst[1]) : null, source: message,
      };
    };

    if (money.length > 1) {
      return { type: 'ask', source: seg, question: `Veo varios números en "${said}". ¿Cuál es el importe?`,
        options: money.map(m => ({ label: `$ ${fmt(m.value)}`, draft: build(m) })) };
    }
    const m = money[0];
    if (m.value <= 0) return nothing('El importe tiene que ser mayor que cero.');
    if (m.value > 1e11) return nothing('Ese importe es demasiado grande. Revisalo, por favor.');
    // "nafta 70": ¿70 o 70 mil?
    if (!m.explicit && m.value < 100 && (m.currency ?? 'ARS') === 'ARS') {
      return { type: 'ask', source: seg, question: `En "${said}", ¿son $ ${fmt(m.value)} o $ ${fmt(m.value * 1000)}?`,
        options: [m.value * 1000, m.value].map(v => ({ label: `$ ${fmt(v)}`, draft: build(m, kind, v) })) };
    }
    // Transferencias a o desde terceros: no se adivina.
    if (/\b(transferi|me transfirieron|le pase|me pasaron|me mandaron)\b/.test(text) && kind !== 'transfer') {
      const incoming = /\bme (transfirieron|pasaron|mandaron)\b/.test(text);
      const opts: [string, Kind][] = incoming
        ? [['Es un ingreso', 'income'], ['Me devolvieron un gasto', 'refund'], ['Entre cuentas propias', 'transfer']]
        : [['Es un gasto', 'expense'], ['Entre cuentas propias', 'transfer']];
      return { type: 'ask', source: seg, question: `¿Cómo cuento "${said}"?`, options: opts.map(([label, k]) => ({ label, draft: build(m, k) })) };
    }
    if (kind === 'expense' && !SPEND.test(text) && !pending && /\b(sueldo|venta)\b/.test(text)) kind = 'income';
    const draft = build(m, kind);
    const notes: string[] = [];
    if (kind === 'card_payment') notes.push('No lo sumo como gasto, para no contar dos veces las compras hechas con la tarjeta.');
    if (draft.subcategoryId === 'varios' && (kind === 'expense' || kind === 'refund')) notes.push('No reconocí el rubro. Tocá el movimiento para corregirlo y lo aprendo.');
    if (pending) notes.push('Queda como pendiente hasta que lo marques pagado.');
    return { type: 'draft', draft, notes };
  });
}
