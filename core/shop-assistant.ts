// El robot para las compras: responde con los registros del teléfono (no hace falta un modelo).
import { comparePrices, fmtQty, guessCategory, parseStockPhrase, productKey, recommend, shopAlerts, STORES, type Comparison, type PriceRecord, type Product, type StockPhrase } from './shop';
import { strip } from './parser';

export interface ShopData { products: Product[]; records: PriceRecord[]; today: string; stores?: string[] }
export interface ShopReply { text: string; view: string; add?: { name: string; qty: number }[] }

const money = (v: number) => '$ ' + new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(v / 100);
const UNIT = { un: 'c/u', kg: 'el kilo', l: 'el litro' };
const COUNTS: Record<string, number> = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, doce: 12 };

export function daysAsked(q: string): number {
  const m = /(\d{1,3}|un|uno|una|dos|tres|cuatro|cinco|seis|doce)\s*(dias?|semanas?|mes(?:es)?)/.exec(q);
  if (m) return (COUNTS[m[1]] ?? Number(m[1])) * (m[2].startsWith('d') ? 1 : m[2].startsWith('s') ? 7 : 30);
  return /quincena/.test(q) ? 15 : /\bsemana\b/.test(q) ? 7 : /\bano\b/.test(q) ? 365 : 30;
}

/** La frase mueve la despensa (y no es un gasto ni otra cosa). */
export function stockCommand(text: string, d: Pick<ShopData, 'products' | 'stores'>): StockPhrase | null {
  if (text.includes('?')) return null;
  const f = parseStockPhrase(text, d.stores ?? STORES);
  if (!f) return null;
  const known = d.products.some(p => p.key === productKey(f.name));
  return f.type === 'compra' || known || guessCategory(f.name) !== 'Otros' ? f : null;
}

function mentioned(q: string, products: Product[]): Product | undefined {
  const words = ` ${q.replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).map(w => productKey(w)).join(' ')} `;
  return [...products].sort((a, b) => b.key.length - a.key.length).find(p => words.includes(` ${p.key} `));
}

const priceLine = (c: Comparison) => c.stores.length > 1
  ? `${c.name}: más barato en ${c.cheapest.store} (${money(c.cheapest.last.perMinor)} ${UNIT[c.measure]}); en ${c.stores[c.stores.length - 1].store} ${money(c.stores[c.stores.length - 1].last.perMinor)}.`
  : `${c.name}: solo tengo precio de ${c.cheapest.store}, ${money(c.cheapest.last.perMinor)} ${UNIT[c.measure]}.`;

export function shopTips(d: ShopData): string[] {
  const tips = shopAlerts(d.products, d.today).slice(0, 5);
  for (const p of d.products) if (p.trend === 'sube') tips.push(`El consumo de ${p.name} aumentó: revisen antes de la próxima compra.`);
  const save = comparePrices(d.records).filter(c => c.stores.length > 1 && c.saving > 0)
    .sort((a, b) => b.saving / b.stores[b.stores.length - 1].last.perMinor - a.saving / a.stores[a.stores.length - 1].last.perMinor).slice(0, 3);
  for (const c of save) tips.push(`Comprando ${c.name} en ${c.cheapest.store} ahorran ${money(c.saving)} ${UNIT[c.measure]} (posible, según el último precio visto).`);
  for (const c of comparePrices(d.records)) {
    const up = c.stores.find(s => s.change !== null && s.change >= 15);
    if (up) tips.push(`${c.name} subió ${up.change!.toFixed(0)}% en ${up.store}.`);
  }
  const unknown = d.products.filter(p => p.basis === 'insuficiente');
  if (unknown.length) tips.push(`Para aprender el consumo de ${unknown.slice(0, 4).map(p => p.name).join(', ')}, releven cuánto queda (Despensa) cada tanto.`);
  return tips;
}

export function shopReply(question: string, d: ShopData): ShopReply | null {
  const q = strip(question).replace(/[¿?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\b(gaste|pague|gastado|cobre|gastamos)\b/.test(q)) return null;
  const p = mentioned(q, d.products);
  const none = !d.products.length;
  const empty = { text: 'Todavía no hay compras ni stock cargados. Tocá el carrito arriba a la izquierda en Inicio.', view: 'shop:compra' };

  if (/\bque (aprendiste|sabes) (de|sobre) (las compras|nuestro consumo|el consumo|la casa)\b|\bque aprendiste\b/.test(q)) {
    const lines = d.products.filter(x => x.rate).map(x => `• ${x.name}: ${fmtQty(x.rate! * 30, x.measure)} por mes${x.basis === 'estimacion' ? ' (estimado)' : ''}` +
      (x.check ? `; había estimado ${fmtQty(x.check.expected, x.measure)} y había ${fmtQty(x.check.found, x.measure)}` : ''));
    return { view: 'shop:despensa', text: lines.length ? `Esto es lo que aprendí:\n${lines.join('\n')}\nCon cada compra y relevamiento lo ajusto.` : 'Todavía no alcanza para aprender su consumo: hacen falta compras y un relevamiento una semana después o más.' };
  }
  const price = /\b(barato|barata|baratos|conviene comprar|mejor precio|precios?|comparar?)\b/.test(q) && !/\b(dolar|euro|blue)\b/.test(q);
  if (price && (p || /\b(super|compras|productos?|supermercado)\b|\bdonde conviene comprar\b/.test(q))) {
    const list = comparePrices(d.records).filter(c => !p || c.key === p.key);
    if (!list.length) return { view: 'shop:precios', text: p ? `No tengo precios de ${p.name} todavía.` : 'Cargá compras con precio y te comparo comercios.' };
    return { view: 'shop:precios', text: list.slice(0, 8).map(priceLine).join('\n') };
  }
  const buying = /\b(que|cuanto|cuanta|cuantos|cuantas)\b.*\bcompr(ar|o|amos|emos)\b|\b(tengo|tenemos|hay) que comprar\b|\bque (me |nos )?falta\b|\b(arm[aá]|arma(me)?|hace(me)?) (la |una )?lista\b|\blista (de compras|del super)\b|\bnecesito comprar\b/.test(q);
  if (buying) {
    if (none) return empty;
    const days = daysAsked(q);
    if (p) return { view: 'shop:sugerencias', text: `${recommend(p, days).text} (${recommend(p, days).basis === 'datos' ? 'Con datos' : recommend(p, days).basis === 'estimacion' ? 'Estimación' : 'Información insuficiente'})` };
    const all = d.products.map(x => recommend(x, days));
    const buy = all.filter(a => a.buy);
    const skip = all.filter(a => a.buy === 0);
    const unknown = all.filter(a => a.buy === null);
    const text = [
      buy.length ? `Para ${days} días:\n${buy.map(a => `• ${a.product.name}: ${fmtQty(a.buy!, a.product.measure)}${a.basis === 'estimacion' ? ' (estimado)' : ''}`).join('\n')}` : `Para ${days} días no veo nada que haga falta comprar.`,
      skip.length ? `No hace falta: ${skip.map(a => a.product.name).join(', ')}.` : '',
      unknown.length ? `Sin datos suficientes: ${unknown.map(a => a.product.name).join(', ')}.` : '',
    ].filter(Boolean).join('\n');
    const add = /\b(arm|hace)\w* (la |una )?lista\b/.test(q) ? buy.map(a => ({ name: a.product.name, qty: a.buy! })) : undefined;
    return { view: 'shop:sugerencias', text: add?.length ? `Armé la lista.\n${text}` : text, add };
  }
  if (p && /\b(queda|quedan|hay|tengo|tenemos|stock)\b/.test(q) && !/\bplata\b/.test(q)) {
    const left = p.stock === null ? 'no tengo el dato' : `${fmtQty(p.stock, p.measure)}${p.rate ? ' (estimado)' : ' (según lo anotado)'}`;
    return { view: 'shop:despensa', text: `${p.name}: ${left}.${p.verified ? ` Último relevamiento: ${fmtQty(p.verified.qty, p.measure)} el ${p.verified.date.slice(8)}/${p.verified.date.slice(5, 7)}.` : ''}${p.daysLeft !== null && p.stock ? ` Alcanza para unos ${p.daysLeft} días.` : ''}` };
  }
  if (p && /\b(dura|duran|alcanza|consum\w+|usamos|gastamos de)\b/.test(q)) {
    return { view: 'shop:despensa', text: p.rate ? `${p.name}: consumen ${fmtQty(p.rate, p.measure)} por día (${fmtQty(p.rate * 7, p.measure)} por semana, ${fmtQty(p.rate * 30, p.measure)} por mes)${p.stock !== null ? `. Lo que queda alcanza para ${p.daysLeft} días` : ''}. ${p.why}`
      : `${p.name}: información insuficiente. ${p.why}` };
  }
  if (/\b(consejos?|recomend\w+|ayuda\w*)\b.*\b(compras?|super|supermercado|despensa|stock|casa)\b|\b(compras?|super|despensa)\b.*\b(consejos?|recomend\w+)\b/.test(q)) {
    if (none) return empty;
    const tips = shopTips(d);
    return { view: 'shop:sugerencias', text: tips.length ? tips.map(t => `• ${t}`).join('\n') : 'Por ahora todo en orden. Con más compras y relevamientos voy a poder aconsejarte mejor.' };
  }
  return null;
}
