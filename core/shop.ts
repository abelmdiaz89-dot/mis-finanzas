// Compras inteligentes: renglones de compra, stock del hogar, consumo, recomendaciones y precios.
// Todo sale de lo registrado; si no alcanza, se dice "información insuficiente".
import { addDays, parseNumber, strip } from './parser';

export type Measure = 'un' | 'kg';
export interface Item {
  id: string; name: string; qty: number; measure: Measure;
  size: number | null; sizeUnit: 'g' | 'ml' | null;     // contenido de cada envase
  unitPriceMinor: number | null; totalMinor: number | null;
  note: string; category: string; expires: string | null;
}
export interface Payment { method: string; cardId: string | null; installments: number; amountMinor: number }
export interface Purchase {
  store: string; date: string; items: Item[]; payments: Payment[]; note: string; at: string;
  txIds: string[]; planIds: string[]; linkedTxId: string | null;
  planData?: unknown[];                               // cuotas creadas, para poder restaurar
  shareStock: boolean; deletedAt: string | null;
  planned?: { key: string; name: string; qty: number }[]; // la lista que había al comprar
}
export type EventType = 'compra' | 'consumo' | 'descarte' | 'conteo' | 'ajuste' | 'visto';
export interface StockEvent { key: string; name: string; type: EventType; qty: number; date: string; at: string; measure?: Measure; purchaseId?: string; expires?: string | null }
export interface Summary { purchaseId: string; store: string; date: string; totalMinor: number; cats: Record<string, number> }
/** priceMinor y fromCart: lo que quedó anotado desde una compra. via/was*: la compra en curso que lo tocó (para deshacerlo si se quita). */
export interface ListEntry { key: string; name: string; qty: number; done: boolean; priceMinor?: number | null; fromCart?: boolean; via?: string; wasQty?: number; wasDone?: boolean }

/** Lo que una compra en curso hace con la lista: tilda lo que está, agrega lo que no estaba y ajusta cantidad y precio. */
export function linkList<T extends { id: string; kind: string; data: unknown }>(shop: T[], draftId: string, items: Item[], keyOf: (name: string) => string, newId: () => string, share = true): T[] {
  // Sin "mostrar el detalle", lo compartido solo se tilda: ni precio ni cantidad nueva salen del dispositivo, y lo nuevo queda privado.
  const by = new Map<string, { name: string; qty: number; total: number | null }>();
  for (const i of items) {
    const k = keyOf(i.name), o = by.get(k);
    by.set(k, { name: o?.name ?? i.name, qty: (o?.qty ?? 0) + i.qty, total: o ? (o.total === null || i.totalMinor === null ? null : o.total + i.totalMinor) : i.totalMinor });
  }
  const unit = (v: { qty: number; total: number | null }) => (v.total === null || !v.qty ? null : Math.round(v.total / v.qty));
  const out: T[] = [];
  for (const d of shop) {
    if (d.kind !== 'list') { out.push(d); continue; }
    const e = d.data as ListEntry, v = by.get(e.key);
    if (v) { by.delete(e.key); out.push({ ...d, data: { ...e, done: true, ...((d as { private?: boolean }).private || share ? { qty: v.qty, priceMinor: unit(v) } : {}), via: draftId, wasQty: e.via === draftId ? e.wasQty : e.qty, wasDone: e.via === draftId ? e.wasDone : e.done } }); }
    else if (e.via === draftId) {
      if (e.fromCart) continue;                                     // la agregó esta compra: se quita con el producto
      const { via: _v, wasQty, wasDone, priceMinor: _p, ...rest } = e;
      out.push({ ...d, data: { ...rest, qty: wasQty ?? e.qty, done: wasDone ?? false } });
    } else out.push(d);
  }
  for (const [key, v] of by) out.push({ id: newId(), kind: 'list', private: !share, data: { key, name: v.name, qty: v.qty, done: true, priceMinor: unit(v), fromCart: true, via: draftId } } as unknown as T);
  return out;
}

export const STORES = ['Gómez Pardo', 'Carrefour', 'Chango Más', 'Libertad', 'Makro', 'Almacén', 'Verdulería', 'Carnicería', 'Farmacia', 'Otros'];
export const METHODS = ['Efectivo', 'Débito', 'Crédito', 'Transferencia', 'Billetera virtual', 'Otros'];
export const PERIODS = [15, 30, 60, 90, 120];

// ---------- nombres y categorías ----------
const WRAP = /^(?:(?:paquetes?|paq|rollos?|unidades?|u|botellas?|latas?|cajas?|sobres?|bolsas?|frascos?|potes?|sachets?|docenas?|kilos?|kg|litros?)\s+(?:de\s+)?)/;
const singular = (w: string) => w.length <= 3 ? w : /ces$/.test(w) ? w.slice(0, -3) + 'z'
  : /[aeiou][nlr]es$/.test(w) ? w.slice(0, -2) : /s$/.test(w) && !/(ss|is|us)$/.test(w) ? w.slice(0, -1) : w;

/** Clave que une el mismo producto escrito distinto ("Yerbas", "paquetes de yerba"). */
export function productKey(name: string, aliases: Record<string, string> = {}): string {
  let s = strip(name).replace(/\b\d+(?:[.,]\d+)?\s*(?:kg|kilos?|g|gr|grs|gramos|l|lt|lts|litros?|ml|cc)\b/g, ' ').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(WRAP, '').split(' ').map(singular).join(' ');
  for (let i = 0; i < 5 && aliases[s]; i++) s = aliases[s];
  return s;
}

const CATEGORY_WORDS: [string, RegExp][] = [
  ['Limpieza', /lavandina|detergente|jabon en polvo|suavizante|limpiador|desinfectante|esponja|trapo|bolsa de residuo|servilleta|rollo de cocina/],
  ['Higiene y perfumería', /papel higienico|shampoo|champu|acondicionador|jabon|dentifrico|pasta dental|desodorante|toallita|panal|algodon|afeitar/],
  ['Farmacia', /remedio|ibuprofeno|paracetamol|curita|alcohol|vitamina/],
  ['Mascotas', /balanceado|piedras sanitarias|gato|perro/],
  ['Bebidas', /gaseosa|agua|cerveza|vino|jugo|soda|coca|fernet/],
  ['Carnes y fiambres', /carne|pollo|cerdo|pescado|milanesa|salchicha|jamon|salame|fiambre|chorizo|asado/],
  ['Frutas y verduras', /papa|tomate|cebolla|zanahoria|lechuga|banana|manzana|naranja|limon|zapallo|fruta|verdura|mandarina|palta|morron/],
  ['Lácteos y huevos', /leche|queso|yogur|manteca|crema|huevo/],
  ['Almacén', /yerba|cafe|te\b|azucar|edulcorante|arroz|fideo|harina|aceite|sal\b|galletita|pan\b|salsa|pure|lenteja|atun|mayonesa|mermelada|cacao|polenta|avena/],
];
export const guessCategory = (name: string) => {
  const s = strip(name);
  return CATEGORY_WORDS.find(([, re]) => re.test(s))?.[0] ?? 'Otros';
};
const BY_WEIGHT = new Set(['Carnes y fiambres', 'Frutas y verduras']);

// ---------- lectura de un renglón ----------
const WORDS: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12 };
const toNum = (s: string) => WORDS[s] ?? parseNumber(s);
const NUM = String.raw`\d+(?:[.,]\d+)*`;

export interface Line { name: string; qty: number; measure: Measure; size: number | null; sizeUnit: 'g' | 'ml' | null; unitPriceMinor: number | null; totalMinor: number | null; note: string; expires: string | null }

/**
 * "yerba 4 x 5000" · "4 yerba 5000" · "Yerba | 4 | 5000" · "arroz 1kg 2 a 1800" · "carne 1,5 kg total 12000" · "leche 6 (larga vida)".
 * Un precio sin aclarar es por unidad; "total" indica el total del renglón.
 */
export function parseLine(input: string, today = ''): Line | null {
  let s = ` ${input.replace(/\|/g, ' ')} `;
  let note = '', expires: string | null = null;
  s = s.replace(/\(([^)]*)\)/g, (_, n) => { note = n.trim(); return ' '; }).replace(/;(.*)$/, (_, n) => { note = n.trim(); return ' '; });
  s = s.replace(/\bvence\s+(?:el\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/i, (_, d, m, y) => {
    let year = y ? (+y < 100 ? 2000 + +y : +y) : +(today.slice(0, 4) || new Date().getFullYear());
    let date = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (!y && today && date < today) date = `${year + 1}${date.slice(4)}`;
    expires = date; return ' ';
  });
  s = s.replace(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*mil(?![a-z])`, 'gi'), (_, n) => String(Math.round(Number(n.replace(',', '.')) * 1000)));

  let size: number | null = null, sizeUnit: 'g' | 'ml' | null = null, weight: number | null = null;
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*(kilos?|kg|gramos|grs?|g|litros?|lts?|l|ml|cc)(?![a-záéíóú])/i, (_, n, u) => {
    const v = Number(n.replace(',', '.')), unit = u.toLowerCase();
    sizeUnit = /^(ml|cc|l|lt|lts|litro|litros)$/.test(unit) ? 'ml' : 'g';
    size = /^(k|l)/.test(unit) ? v * 1000 : v;
    weight = sizeUnit === 'g' ? size / 1000 : null;
    return ' ';
  });

  let total: number | null = null, qty: number | null = null, price: number | null = null;
  s = s.replace(new RegExp(`\\btotal\\s*:?\\s*\\$?\\s*(${NUM})|\\$?\\s*(${NUM})\\s*(?:en\\s+)?total\\b`, 'i'), (_, a, b) => { total = parseNumber(a ?? b); return ' '; });
  s = s.replace(/\b(c\/u|cada un[oa]|por unidad|el kilo|por kilo)\b/gi, ' ');
  s = s.replace(new RegExp(`(?:\\$\\s*|\\b(?:a|x)\\s+\\$?\\s*)(${NUM})(?=\\s)`, 'i'), (m0, n) => {
    const v = parseNumber(n);
    if (v === null || (v < 50 && !m0.includes('$'))) return m0;
    price = v; return ' ';
  });
  s = s.replace(new RegExp(`\\bx\\s*(\\d{1,2})(?=\\s)|(?<=\\s)(\\d{1,3})\\s*(?:x|u|un|unid|unidades)(?=\\s)`, 'i'), (_, a, b) => { qty = Number(a ?? b); return ' '; });

  const numbers: { v: number; raw: string; at: number }[] = [];
  for (const m of s.matchAll(new RegExp(`(?<=\\s)\\$?(${NUM})(?=\\s)`, 'g'))) {
    const v = parseNumber(m[1]);
    if (v !== null) numbers.push({ v, raw: m[0], at: m.index! });
  }
  // Con dos números sueltos: cantidad y precio. Con uno: precio si es grande, cantidad si es chico.
  const used: typeof numbers = [];
  if (price === null && total === null) {
    const big = [...numbers].reverse().find(n => n.v >= 50);
    if (big) { price = big.v; used.push(big); }
  }
  if (qty === null) {
    const small = numbers.find(n => !used.includes(n) && n.v > 0 && n.v < 1000);
    if (small) { qty = small.v; used.push(small); }
  }
  for (const n of used.sort((a, b) => b.at - a.at)) s = s.slice(0, n.at) + s.slice(n.at + n.raw.length);
  const lead = /^\s*(un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce)\s+/i.exec(s);
  if (qty === null && lead) { qty = WORDS[lead[1].toLowerCase()]; s = s.slice(lead[0].length); }

  let name = s.replace(/[$:,]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^de\s+/i, '').replace(/\s+(a|x|de)$/i, '');
  if (!/[a-zñáéíóú]/i.test(name)) return null;
  name = name.replace(/^(?:paquetes?|rollos?|unidades|botellas?|latas?|cajas?|sobres?|bolsas?)\s+de\s+/i, '');
  name = name[0].toUpperCase() + name.slice(1);

  // Carne, fiambre, fruta y verdura con peso y sin cantidad: se cuentan en kilos.
  let measure: Measure = 'un';
  if (weight !== null && qty === null && BY_WEIGHT.has(guessCategory(name))) { measure = 'kg'; qty = weight; size = 1000; sizeUnit = 'g'; }
  const q = qty ?? 1;
  if (!(q > 0) || q > 10000) return null;
  const unit = total !== null ? (total * 100) / q : price !== null ? price * 100 : null;
  return { name, qty: q, measure, size, sizeUnit, unitPriceMinor: unit === null ? null : Math.round(unit),
    totalMinor: total !== null ? Math.round(total * 100) : price !== null ? Math.round(price * 100 * q) : null, note, expires };
}

export function splitLines(text: string): string[] {
  return text.split(/\n|,\s+(?=[^\d\s]{2}|\d+\s+[a-zñ])/i).map(x => x.trim()).filter(Boolean);
}

export const itemTotal = (i: Item) => i.totalMinor ?? 0;
export const purchaseTotal = (p: { items: Item[] }) => p.items.reduce((a, i) => a + itemTotal(i), 0);
export const purchaseCount = (p: { items: Item[] }) => p.items.reduce((a, i) => a + (i.measure === 'kg' ? 1 : i.qty), 0);
export function byCategory(items: Item[]) {
  const out: Record<string, number> = {};
  for (const i of items) out[i.category] = (out[i.category] ?? 0) + itemTotal(i);
  return out;
}

// ---------- stock y consumo ----------
export type Basis = 'datos' | 'estimacion' | 'insuficiente';
export const BASIS_LABEL: Record<Basis, string> = { datos: 'Con datos', estimacion: 'Estimación', insuficiente: 'Información insuficiente' };
export interface Interval { from: string; to: string; days: number; used: number; estimated: boolean; ranOut: boolean }
export interface Product {
  key: string; name: string; measure: Measure; category: string;
  verified: { qty: number; date: string } | null;   // último relevamiento
  registered: number;                               // relevado + compras − consumos anotados
  stock: number | null;                             // estimado hoy
  rate: number | null;                              // consumo por día
  basis: Basis; why: string;
  intervals: Interval[];
  bought: number; lastBuy: { qty: number; date: string } | null; purchases: number;
  daysLeft: number | null;
  trend: 'sube' | 'baja' | null; irregular: boolean; ranOut: boolean;
  expires: string | null;
  check: { expected: number; found: number } | null; // qué tan cerca estuvo la estimación anterior
  missingPurchases: boolean;
}

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const round = (n: number) => Math.round(n * 100) / 100;
const order = (a: StockEvent, b: StockEvent) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at);
const SIGN: Record<EventType, number> = { compra: 1, consumo: -1, descarte: -1, ajuste: 1, conteo: 0, visto: 0 };

/** Promedio en el que pesan más los intervalos recientes: así se va ajustando. */
function weighted(list: Interval[]): number | null {
  let used = 0, days = 0, w = 1;
  for (let i = list.length - 1; i >= 0; i--, w *= 0.7) { used += list[i].used * w; days += list[i].days * w; }
  return days >= 7 ? used / days : null;
}

export function analyzeProduct(events: StockEvent[], today: string, withCheck = true): Product {
  const list = [...events].sort(order);
  const buys = list.filter(e => e.type === 'compra');
  const counts = list.map((e, i) => ({ e, i })).filter(x => x.e.type === 'conteo');
  const intervals: Interval[] = [];
  let missing = false;
  // Punto de partida: antes de la primera compra registrada se supone que no había (queda como "estimación").
  const marks = [...counts];
  const firstBuy = list.findIndex(e => e.type === 'compra');
  if (firstBuy >= 0 && counts.length && firstBuy < counts[0].i) marks.unshift({ e: { ...list[firstBuy], type: 'conteo', qty: 0 }, i: firstBuy - 0.5 });
  for (let k = 1; k < marks.length; k++) {
    const a = marks[k - 1], b = marks[k];
    const moves = list.filter((_, i) => i > a.i && i < b.i);
    const inflow = moves.reduce((n, e) => n + (e.type === 'compra' || e.type === 'ajuste' ? e.qty : e.type === 'descarte' ? -e.qty : 0), 0);
    const used = a.e.qty + inflow - b.e.qty, days = daysBetween(a.e.date, b.e.date);
    if (used < -1e-9) { missing = true; continue; }      // apareció más de lo registrado
    if (days < 1) continue;
    intervals.push({ from: a.e.date, to: b.e.date, days, used: round(used), estimated: !Number.isInteger(a.i), ranOut: b.e.qty === 0 });
  }

  const lastCount = counts.length ? counts[counts.length - 1] : null;
  const after = lastCount ? list.filter((_, i) => i > lastCount.i) : list;
  const base = lastCount?.e.qty ?? 0;
  const delta = (types: EventType[]) => after.filter(e => types.includes(e.type)).reduce((n, e) => n + SIGN[e.type] * e.qty, 0);
  const registered = Math.max(0, base + delta(['compra', 'consumo', 'descarte', 'ajuste']));
  const bought = buys.reduce((n, e) => n + e.qty, 0);

  let rate = weighted(intervals), basis: Basis = 'insuficiente', why = '';
  const real = intervals.filter(i => !i.estimated);
  if (rate !== null) {
    basis = real.length || intervals.length > 1 ? 'datos' : 'estimacion';
    why = real.length || intervals.length > 1 ? `${intervals.length} intervalo(s) entre relevamientos.`
      : `Desde la primera compra hasta el relevamiento (${intervals[0].days} días), suponiendo que antes no había.`;
  } else {
    const eaten = list.filter(e => e.type === 'consumo').reduce((n, e) => n + e.qty, 0);
    const span = list.length ? daysBetween(list[0].date, today) : 0;
    if (eaten > 0 && span >= 7) { rate = eaten / span; basis = 'estimacion'; why = `Consumos anotados en ${span} días.`; }
    else if (buys.length >= 3 && daysBetween(buys[0].date, buys[buys.length - 1].date) >= 30) {
      const days = daysBetween(buys[0].date, buys[buys.length - 1].date);
      rate = (bought - buys[buys.length - 1].qty) / days; basis = 'estimacion';
      why = `Según cada cuánto lo compraste (${buys.length} compras en ${days} días).`;
    } else why = 'Hace falta relevar cuánto queda (con al menos una semana de diferencia).';
  }

  const since = lastCount?.e.date ?? buys[0]?.date ?? list[0]?.date ?? today;
  let stock: number | null = list.some(e => e.type !== 'visto') ? registered : null;
  if (stock !== null && rate !== null) {
    const noted = -delta(['consumo']);
    const passed = Math.max(0, daysBetween(since, today));
    stock = Math.max(0, Math.min(registered, base + delta(['compra', 'descarte', 'ajuste']) - Math.max(noted, rate * passed)));
    stock = round(stock);
  }

  let trend: Product['trend'] = null;
  if (intervals.length >= 2) {
    const last = intervals[intervals.length - 1], before = weighted(intervals.slice(0, -1));
    const now = last.used / last.days;
    if (before && now > before * 1.25) trend = 'sube';
    else if (before && now < before * 0.75) trend = 'baja';
  }
  const rates = intervals.map(i => i.used / i.days);
  const mean = rates.reduce((a, b) => a + b, 0) / (rates.length || 1);
  const irregular = rates.length >= 3 && mean > 0 && Math.sqrt(rates.reduce((a, r) => a + (r - mean) ** 2, 0) / rates.length) / mean > 0.5;

  // Aprendizaje: cuánto se esperaba encontrar en el último relevamiento, con lo que se sabía antes.
  let check: Product['check'] = null;
  if (withCheck && lastCount && counts.length > 1) {
    const prior = analyzeProduct(list.slice(0, lastCount.i), lastCount.e.date, false);
    if (prior.rate !== null && prior.stock !== null) check = { expected: prior.stock, found: lastCount.e.qty };
  }

  const name = [...list].reverse().find(e => e.type === 'compra')?.name ?? list[list.length - 1]?.name ?? '';
  const expires = buys.map(e => e.expires).filter((x): x is string => !!x).sort().reverse()[0] ?? null;
  return {
    key: list[0]?.key ?? '', name, measure: list.find(e => e.measure === 'kg') ? 'kg' : 'un', category: guessCategory(name),
    verified: lastCount ? { qty: lastCount.e.qty, date: lastCount.e.date } : null,
    registered: round(registered), stock, rate, basis, why, intervals, bought: round(bought),
    lastBuy: buys.length ? { qty: buys[buys.length - 1].qty, date: buys[buys.length - 1].date } : null, purchases: buys.length,
    daysLeft: rate && stock !== null ? Math.round(stock / rate) : null,
    trend, irregular, ranOut: lastCount?.e.qty === 0 && !list.slice(lastCount.i + 1).some(e => e.type === 'compra'),
    expires: stock ? expires : null, check, missingPurchases: missing,
  };
}

export function analyze(events: StockEvent[], today: string, aliases: Record<string, string> = {}): Product[] {
  const groups = new Map<string, StockEvent[]>();
  for (const e of events) {
    const key = productKey(e.key, aliases);
    (groups.get(key) ?? groups.set(key, []).get(key)!).push({ ...e, key });
  }
  return [...groups.values()].map(g => analyzeProduct(g, today)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export interface Advice { product: Product; buy: number | null; need: number | null; text: string; basis: Basis }
export const fmtQty = (n: number, m: Measure = 'un') => `${String(round(n)).replace('.', ',')}${m === 'kg' ? ' kg' : ''}`;

/** Cuánto comprar para cubrir `days` días, descontando lo que queda. */
export function recommend(p: Product, days: number): Advice {
  const q = (n: number) => fmtQty(n, p.measure);
  if (p.rate === null) {
    return { product: p, buy: null, need: null, basis: 'insuficiente',
      text: `${p.name}: todavía no sé cuánto consumen. ${p.stock !== null ? `Anotado: ${q(p.registered)}. ` : ''}${p.why}` };
  }
  const need = p.rate * days, have = p.stock ?? 0;
  const raw = Math.max(0, need - have - 1e-6);
  const buy = p.measure === 'kg' ? Math.ceil(raw * 2) / 2 : Math.ceil(raw);
  const facts = `Consumen ${q(p.rate * 30)} por mes; quedan ${p.verified && daysBetween(p.verified.date, addDays(p.verified.date, 0)) === 0 && have === p.verified.qty ? '' : 'aprox. '}${q(have)}.`;
  let text: string;
  if (p.rate === 0) text = `${p.name}: no se consumió nada en el período medido. No hace falta comprar.`;
  else if (p.ranOut) text = `${p.name} se agotó. Comprá ${q(buy)} para ${days} días. Como se terminó, quizás consumen un poco más.`;
  else if (buy === 0) text = `${p.name}: no hace falta comprar, alcanza con lo que queda (${q(have)}).`;
  else text = `${p.name}: comprá ${q(buy)} para cubrir ${days} días.`;
  if (p.lastBuy && buy < p.lastBuy.qty && have > 0) text += ` La última vez compraste ${q(p.lastBuy.qty)} y todavía quedan ${q(have)}: no necesitás repetir esa cantidad.`;
  if (p.purchases > 1 && buy > 0) text += ` En total registraste ${p.purchases} compras (${q(p.bought)}).`;
  if (p.trend === 'sube') text += ' El consumo aumentó respecto del período anterior.';
  if (p.trend === 'baja') text += ' El consumo bajó respecto del período anterior.';
  if (p.irregular) text += ' Es de consumo irregular: tomalo como referencia.';
  if (p.daysLeft !== null && p.daysLeft > 180) text += ' Este producto permanece demasiado tiempo almacenado.';
  return { product: p, buy, need: round(need), basis: p.basis, text: `${text} ${facts}` };
}

/** Avisos cortos: lo que se termina, lo que vence, lo que se acumula y lo que hay que relevar. */
export function shopAlerts(products: Product[], today: string): string[] {
  const out: string[] = [];
  for (const p of products) {
    if (p.expires && daysBetween(today, p.expires) <= 15) out.push(`${p.name} vence el ${p.expires.slice(8)}/${p.expires.slice(5, 7)}${p.expires < today ? ' (ya venció)' : ''}.`);
    if (p.rate && p.stock !== null && p.daysLeft !== null && p.daysLeft <= 7) out.push(p.stock === 0 ? `${p.name}: según lo registrado no queda.` : `${p.name}: queda para unos ${p.daysLeft} días.`);
    else if (p.daysLeft !== null && p.daysLeft > 180) out.push(`${p.name}: hay para ${p.daysLeft} días, no compren más por ahora.`);
    if (p.verified && daysBetween(p.verified.date, today) > 60) out.push(`${p.name}: hace más de 60 días que no se revisa cuánto queda.`);
  }
  return out;
}

// ---------- precios ----------
export interface PriceRecord { key: string; name: string; store: string; date: string; measure: 'un' | 'kg' | 'l'; perMinor: number; unitPriceMinor: number; size: string }
export function priceRecords(purchases: Purchase[], aliases: Record<string, string> = {}): PriceRecord[] {
  return purchases.filter(p => !p.deletedAt).flatMap(p => p.items.filter(i => i.unitPriceMinor).map(i => {
    const measure = i.measure === 'kg' ? 'kg' : i.size && i.sizeUnit ? (i.sizeUnit === 'g' ? 'kg' : 'l') : 'un';
    const per = i.measure === 'kg' || !i.size ? i.unitPriceMinor! : Math.round((i.unitPriceMinor! * 1000) / i.size);
    const size = i.measure === 'un' && i.size ? (i.size >= 1000 ? `${fmtQty(i.size / 1000)} ${i.sizeUnit === 'g' ? 'kg' : 'l'}` : `${i.size} ${i.sizeUnit}`) : '';
    return { key: productKey(i.name, aliases), name: i.name, store: p.store, date: p.date, measure, perMinor: per, unitPriceMinor: i.unitPriceMinor!, size } as PriceRecord;
  })).sort((a, b) => a.date.localeCompare(b.date));
}

export interface StorePrice { store: string; last: PriceRecord; previous: PriceRecord | null; change: number | null }
export interface Comparison { key: string; name: string; measure: PriceRecord['measure']; stores: StorePrice[]; cheapest: StorePrice; best: PriceRecord; saving: number; history: PriceRecord[] }
/** Compara solo precios de la misma medida (por unidad, por kilo o por litro). */
export function comparePrices(records: PriceRecord[]): Comparison[] {
  const groups = new Map<string, PriceRecord[]>();
  for (const r of records) { const k = `${r.key}|${r.measure}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); }
  return [...groups.values()].map(history => {
    const stores = [...new Set(history.map(r => r.store))].map(store => {
      const own = history.filter(r => r.store === store), last = own[own.length - 1], previous = own.length > 1 ? own[own.length - 2] : null;
      return { store, last, previous, change: previous ? ((last.perMinor - previous.perMinor) / previous.perMinor) * 100 : null };
    }).sort((a, b) => a.last.perMinor - b.last.perMinor);
    const last = history[history.length - 1];
    return { key: last.key, name: last.name, measure: last.measure, stores, cheapest: stores[0],
      best: history.reduce((a, r) => (r.perMinor < a.perMinor ? r : a)), saving: stores[stores.length - 1].last.perMinor - stores[0].last.perMinor, history };
  }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

// ---------- frases ("compré 3 paquetes de yerba en el almacén", "quedan 2 yerbas") ----------
export interface StockPhrase { type: 'compra' | 'consumo' | 'descarte' | 'conteo'; qty: number; name: string; store: string | null }
const N = '(\\d{1,3}(?:[.,]\\d+)?|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce)';
const UNIT = '(?:paquetes?|rollos?|unidades|unidad|botellas?|latas?|cajas?|sobres?|bolsas?|frascos?|potes?|sachets?|kilos?|kg|litros?|docenas?)';

export function parseStockPhrase(text: string, stores: string[] = STORES): StockPhrase | null {
  let s = strip(text).replace(/[¿?!.]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(cuanto|cuantos|cuantas|que|como|donde|cuando)\b/.test(s)) return null;
  let store: string | null = null;
  for (const name of [...stores].sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`\\s+(?:en|de|del) (?:el |la |lo de )?${strip(name)}\\b`);
    if (re.test(s)) { store = name; s = s.replace(re, ''); break; }
  }
  const make = (type: StockPhrase['type'], qty: number | null, raw: string): StockPhrase | null => {
    const name = raw.replace(new RegExp(`^(?:de )?(?:${UNIT} de |el |la |los |las )?`), '').replace(/ (hoy|ayer)$/, '').trim();
    if (qty === null || !/[a-zñ]/.test(name) || /\d{2,}/.test(name) || name.split(' ').length > 5) return null;
    return { type, qty, name: name[0].toUpperCase() + name.slice(1), store };
  };
  let m: RegExpExecArray | null;
  if ((m = new RegExp(`^(?:compre|compramos) ${N} (${UNIT} de .+)$`).exec(s)) && !/\b(a|por|total|\$)\s*\d|\d{3,}/.test(m[2])) return make('compra', toNum(m[1]), m[2]);
  if ((m = new RegExp(`^(?:ya )?(?:consumimos|consumi|usamos|use|terminamos|termine|abrimos) ${N} (.+)$`).exec(s)) && !/\b(en|de \$)\b|\$|\d{3,}|pesos|mil\b/.test(m[2])) return make('consumo', toNum(m[1]), m[2]);
  if ((m = new RegExp(`^(?:se (?:me |nos )?(?:vencio|vencieron|echo a perder|pudrio)|tire|tiramos|descarte|descartamos) (?:${N} )?(.+)$`).exec(s)) && !/\$|\d{3,}|plata/.test(m[2])) return make('descarte', m[1] ? toNum(m[1]) : 1, m[2]);
  if ((m = new RegExp(`^(?:me |nos )?(?:quedan?|hay|tenemos|tengo) (?:solo )?${N} (.+?)(?: en (?:casa|la despensa|stock))?$`).exec(s)) && !/\$|\d{3,}|pesos|mil\b|dias|cuotas/.test(m[2]) && !/^(en|para|que|de) /.test(m[2])) return make('conteo', toNum(m[1]), m[2]);
  if ((m = /^(?:se (?:me |nos )?(?:termino|acabo|agoto|terminaron|acabaron)|no (?:me |nos )?quedan?(?: mas)?|ya no hay|no hay mas) (?:el |la |los |las |de )?(.+)$/.exec(s)) && !/plata|dinero|saldo|\d/.test(m[1])) return make('conteo', 0, m[1]);
  return null;
}
