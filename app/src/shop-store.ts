// Acciones de compras inteligentes: borradores, confirmación (con su gasto), stock, listas e historial.
import { firstDueDate, type Plan } from '../../core/agenda';
import { guessCategory, linkList, productKey, purchaseTotal, STORES, type Item, type Line, type ListEntry, type Payment, type Purchase, type StockEvent, type StockPhrase, type Summary } from '../../core/shop';
import { analyze, byCategory, priceRecords } from '../../core/shop';
import type { Doc, DocKind } from '../../core/shop-sync';
import { strip } from '../../core/parser';
import type { Tx } from '../../core/types';
import { getState, today, txFromDraft, uid, update, type State } from './store';

const mine = (s: State, d: Doc) => !d.owner || d.owner === s.sync?.userId;
const of = <T>(s: State, kind: DocKind) => s.shop.filter(d => d.kind === kind) as unknown as (Omit<Doc, 'data'> & { data: T })[];

export const aliases = (s: State) => Object.fromEntries(of<{ from: string; to: string }>(s, 'alias').map(d => [d.data.from, d.data.to]));
export const drafts = (s: State) => of<Purchase>(s, 'draft');
export const myPurchases = (s: State) => of<Purchase>(s, 'purchase').filter(d => mine(s, d)).sort((a, b) => b.data.date.localeCompare(a.data.date) || b.data.at.localeCompare(a.data.at));
/** Las propias y las que la otra persona eligió compartir con detalle. */
export const visiblePurchases = (s: State) => of<Purchase>(s, 'purchase').map(d => d.data).filter(p => !p.deletedAt);
export const summaries = (s: State) => of<Summary>(s, 'summary').map(d => ({ ...d.data, mine: mine(s, d) }));
export const events = (s: State) => of<StockEvent>(s, 'event').map(d => d.data);
export const products = (s: State) => analyze(events(s), today(), aliases(s));
export const listEntries = (s: State) => of<ListEntry>(s, 'list');
export const stores = (s: State) => {
  const extra = of<{ name: string }>(s, 'store').map(d => d.data.name);
  return [...STORES.slice(0, -1), ...extra.filter(n => !STORES.includes(n)), 'Otros'];
};

const put = (shop: Doc[], doc: Doc) => (shop.some(d => d.id === doc.id) ? shop.map(d => (d.id === doc.id ? { ...d, ...doc } : d)) : [...shop, doc]);
const setShop = (fn: (shop: Doc[], s: State) => Doc[]) => update(s => ({ shop: fn(s.shop, s) }));
const now = () => new Date().toISOString();

/** Los comercios que escribieron: quedan guardados para la próxima. */
export const savedStores = (s: State) => of<{ name: string }>(s, 'store').map(d => ({ id: d.id, name: d.data.name })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
export const removeStore = (id: string) => setShop(shop => shop.filter(d => d.id !== id));

/** Guarda el comercio (si es nuevo) y devuelve su nombre bien escrito. */
export function addStore(name: string): string {
  const typed = name.trim().slice(0, 40);
  if (!typed) return '';
  const same = (x: string) => strip(x) === strip(typed);
  const old = savedStores(getState()).find(x => same(x.name));
  if (old) return old.name;
  const n = STORES.find(same) ?? typed[0].toUpperCase() + typed.slice(1);
  setShop(shop => [...shop, { id: `store:${uid()}`, kind: 'store', private: false, data: { name: n } }]);
  return n;
}

export function newDraft(store: string): string {
  const id = uid();
  const data: Purchase = { store, date: today(), items: [], payments: [], note: '', at: now(), txIds: [], planIds: [], linkedTxId: null, shareStock: true, deletedAt: null };
  setShop(shop => [...shop, { id, kind: 'draft', data, private: true }]);
  return id;
}
const link = (shop: Doc[], id: string, items: Item[]) => linkList(shop, id, items, n => productKey(n, aliases(getState())), () => `list:${uid()}`, getState().shopPrefs.shareDetail);
export const editDraft = (id: string, fn: (p: Purchase) => Purchase) => setShop(shop => {
  const next = shop.map(d => (d.id === id && d.kind === 'draft' ? { ...d, data: fn(d.data) } : d));
  const draft = next.find(d => d.id === id && d.kind === 'draft');
  return draft ? link(next, id, (draft.data as Purchase).items) : next;   // la lista de "Qué comprar" acompaña lo que se va cargando
});
export const discardDraft = (id: string) => setShop(shop => link(shop, id, []).filter(d => d.id !== id));

/** Si ya corregiste la categoría o el envase de un producto, se recuerda para la próxima. */
export function itemFromLine(l: Line): Item {
  const s = getState(), key = productKey(l.name, aliases(s));
  const last = visiblePurchases(s).sort((a, b) => b.at.localeCompare(a.at)).flatMap(p => p.items).find(i => productKey(i.name, aliases(s)) === key);
  return { id: uid().slice(0, 8), ...l, category: last?.category ?? guessCategory(l.name),
    size: l.size ?? last?.size ?? null, sizeUnit: l.size ? l.sizeUnit : last?.sizeUnit ?? null };
}
export function addItems(draftId: string, lines: Line[]) {
  editDraft(draftId, p => ({ ...p, items: [...p.items, ...lines.map(itemFromLine)] }));
}

const subFor = (store: string) => (/farmacia/i.test(store) ? 'medi' : /verduler/i.test(store) ? 'verdu' : /carnicer/i.test(store) ? 'carne' : 'super');

/** Gastos ya anotados que podrían ser esta misma compra. */
export function linkCandidates(s: State, p: Purchase): { id: string; label: string; amountMinor: number; isPlan: boolean }[] {
  const used = new Set(of<Purchase>(s, 'purchase').flatMap(d => (d.data.deletedAt ? [] : [...d.data.txIds, ...d.data.planIds, d.data.linkedTxId ?? ''])));
  const total = purchaseTotal(p), near = (d: string) => Math.abs(Date.parse(d) - Date.parse(p.date)) <= 2 * 864e5;
  const txs = s.txs.filter(t => !t.deletedAt && t.kind === 'expense' && !used.has(t.id) && near(t.date)
    && (t.amountMinor === total || t.categoryId === 'alim' || t.categoryId === 'salud'))
    .map(t => ({ id: t.id, label: `${t.date.slice(8)}/${t.date.slice(5, 7)} ${t.description || 'Gasto'}`, amountMinor: t.amountMinor, isPlan: false }));
  const plans = s.plans.filter(x => x.type === 'card' && !used.has(x.id) && x.principalMinor === total)
    .map(x => ({ id: x.id, label: `Tarjeta: ${x.name}`, amountMinor: x.principalMinor, isPlan: true }));
  return [...txs, ...plans].sort((a, b) => Number(b.amountMinor === total) - Number(a.amountMinor === total)).slice(0, 8);
}

/** Documentos que acompañan a una compra confirmada: stock y total por comercio. */
function derived(id: string, p: Purchase, s: State): Doc[] {
  const owner = s.sync?.userId;
  const total = purchaseTotal(p);
  const list: Doc[] = p.items.map(i => ({
    id: `ev:${id}:${i.id}`, kind: 'event', owner, private: !p.shareStock,
    data: { key: productKey(i.name), name: i.name, type: 'compra', qty: i.qty, date: p.date, at: p.at, measure: i.measure, purchaseId: id, expires: i.expires } satisfies StockEvent,
  }));
  if (total) list.push({ id: `sum:${id}`, kind: 'summary', owner, private: !s.shopPrefs.shareTotals,
    data: { purchaseId: id, store: p.store, date: p.date, totalMinor: total, cats: byCategory(p.items) } satisfies Summary });
  return list;
}

export interface Closing { store: string; date: string; note: string; payments: Payment[]; linkedId: string | null; fixAmount: boolean; shareStock: boolean }

/** Confirma la compra: guarda cada producto, suma al stock y anota el gasto una sola vez. Devuelve un error o ''. */
export function confirmPurchase(draftId: string, c: Closing): string {
  const s = getState();
  const draft = s.shop.find(d => d.id === draftId && d.kind === 'draft');
  if (!draft) return 'No encuentro el borrador.';
  const p: Purchase = { ...(draft.data as Purchase), store: c.store, date: c.date, note: c.note, shareStock: c.shareStock };
  if (!p.items.length) return 'La compra no tiene productos.';
  if (!c.date) return 'Falta la fecha.';
  const total = purchaseTotal(p);
  const link = c.linkedId ? linkCandidates(s, p).find(x => x.id === c.linkedId) : null;
  if (total && !link) {
    const paid = c.payments.reduce((a, x) => a + x.amountMinor, 0);
    if (!c.payments.length || c.payments.some(x => !(x.amountMinor > 0))) return 'Completá cómo se pagó.';
    if (paid !== total) return 'Los pagos tienen que sumar el total de la compra.';
    if (c.payments.some(x => x.method === 'Crédito' && s.cards.length && !s.cards.some(k => k.id === x.cardId))) return 'Elegí la tarjeta.';
  }
  const sub = s.categories.find(x => x.id === subFor(c.store)) ?? s.categories.find(x => x.id === 'super') ?? s.categories.find(x => x.id === 'varios')!;
  const txs: Tx[] = [], plans: Plan[] = [];
  const description = `Compra en ${c.store}`;
  if (total && !link) for (const pay of c.payments) {
    const card = pay.method === 'Crédito' ? s.cards.find(k => k.id === pay.cardId) : undefined;
    if (card) {
      const count = Math.min(Math.max(1, pay.installments), 360);
      plans.push({ id: uid(), type: 'card', cardId: card.id, name: description, categoryId: sub.id, installmentMinor: Math.round(pay.amountMinor / count), count,
        firstDue: firstDueDate(c.date, card.closeDay, card.dueDay), principalMinor: pay.amountMinor, paid: {}, skipped: 0 });
    } else {
      txs.push(txFromDraft({ kind: 'expense', amountMinor: pay.amountMinor, currency: 'ARS', categoryId: sub.parentId, subcategoryId: sub.id,
        description, date: c.date, payment: pay.method, status: 'done', installments: pay.method === 'Crédito' && pay.installments > 1 ? pay.installments : null, source: description }, s));
    }
  }
  const done: Purchase = { ...p, payments: link ? [] : total ? c.payments : [], txIds: txs.map(t => t.id), planIds: plans.map(x => x.id),
    planData: plans, linkedTxId: link?.id ?? null, deletedAt: null,
    planned: p.planned ?? listEntries(s).filter(d => !d.data.fromCart && (!d.data.done || d.data.via === draftId)).map(({ data }) => ({ key: data.key, name: data.name, qty: data.via === draftId ? data.wasQty ?? data.qty : data.qty })) };
  const keys = new Set(done.items.map(i => productKey(i.name, aliases(s))));
  const fix = link && !link.isPlan && c.fixAmount && link.amountMinor !== total;
  update(st => ({
    txs: [...(fix ? st.txs.map(t => (t.id === link.id ? { ...t, amountMinor: total, version: t.version + 1, updatedAt: now() } : t)) : st.txs), ...txs],
    plans: plans.length ? [...st.plans, ...plans] : st.plans,
    shop: [...st.shop.filter(d => d.id !== draftId).map(d => { if (d.kind !== 'list') return d; const { via, wasQty: _q, wasDone: _w, ...rest } = d.data as ListEntry; return via === draftId || keys.has(rest.key) ? { ...d, data: { ...rest, done: true } } : d; }),
      { id: draftId, kind: 'purchase' as const, owner: st.sync?.userId, private: !st.shopPrefs.shareDetail, data: done }, ...derived(draftId, done, st)],
  }));
  return '';
}

/** Deshace el gasto, el stock y el total de una compra (sin borrar su detalle). */
function undo(s: State, id: string, p: Purchase) {
  const at = now();
  return {
    txs: s.txs.map(t => (p.txIds.includes(t.id) && !t.deletedAt ? { ...t, deletedAt: at, updatedAt: at, version: t.version + 1 } : t)),
    plans: p.planIds.length ? s.plans.filter(x => !p.planIds.includes(x.id)) : s.plans,
    shop: s.shop.filter(d => d.id !== `sum:${id}` && !d.id.startsWith(`ev:${id}:`)),
  };
}

export function deletePurchase(id: string) {
  update(s => {
    const d = s.shop.find(x => x.id === id && x.kind === 'purchase');
    if (!d) return {};
    const next = undo(s, id, d.data);
    return { ...next, shop: next.shop.map(x => (x.id === id ? { ...x, data: { ...x.data, deletedAt: now() } } : x)) };
  });
}

export function restorePurchase(id: string) {
  update(s => {
    const d = s.shop.find(x => x.id === id && x.kind === 'purchase');
    if (!d) return {};
    const p: Purchase = { ...d.data, deletedAt: null }, at = now();
    return {
      txs: s.txs.map(t => (p.txIds.includes(t.id) && t.deletedAt ? { ...t, deletedAt: null, updatedAt: at, version: t.version + 1 } : t)),
      plans: [...s.plans, ...((p.planData ?? []) as Plan[]).filter(x => !s.plans.some(y => y.id === x.id))],
      shop: [...put(s.shop, { ...d, data: p }), ...derived(id, p, s)],
    };
  });
}

/** Para corregir una compra ya confirmada: vuelve a ser borrador. */
export function reopenPurchase(id: string): string {
  const fresh = uid();
  update(s => {
    const d = s.shop.find(x => x.id === id && x.kind === 'purchase');
    if (!d) return {};
    const next = undo(s, id, d.data);
    const data: Purchase = { ...d.data, txIds: [], planIds: [], planData: [], linkedTxId: null, deletedAt: null };
    return { ...next, shop: [...next.shop.filter(x => x.id !== id), { id: fresh, kind: 'draft' as const, private: true, data }] };
  });
  return fresh;
}

export const purgePurchases = (ids: string[]) => setShop(shop => shop.filter(d => !(d.kind === 'purchase' && d.data.deletedAt && ids.includes(d.id))));

export function addEvent(e: Omit<StockEvent, 'key' | 'at' | 'date'> & { date?: string }) {
  const data: StockEvent = { ...e, key: productKey(e.name), date: e.date ?? today(), at: now() };
  setShop((shop, s) => [...shop, { id: `ev:${uid()}`, kind: 'event', owner: s.sync?.userId, private: false, data }]);
}

/** Aplica una frase ("compré 3 paquetes de yerba en el almacén", "quedan 2 yerbas") y cuenta qué hizo. */
export function applyPhrase(f: StockPhrase): string {
  const s = getState();
  const known = products(s).find(p => p.key === productKey(f.name, aliases(s)));
  const name = known?.name ?? f.name;
  if (f.type === 'compra') {
    const id = uid(), store = f.store ?? 'Otros';
    const data: Purchase = { store, date: today(), payments: [], note: '', at: now(), txIds: [], planIds: [], linkedTxId: null, shareStock: true, deletedAt: null,
      items: [{ id: uid().slice(0, 8), name, qty: f.qty, measure: known?.measure ?? 'un', size: null, sizeUnit: null, unitPriceMinor: null, totalMinor: null, note: '', category: guessCategory(name), expires: null }] };
    update(st => ({ shop: [...st.shop, { id, kind: 'purchase' as const, owner: st.sync?.userId, private: !st.shopPrefs.shareDetail, data }, ...derived(id, data, st)] }));
    return `Sumé ${f.qty} de ${name} (${store}) al stock y al historial. Sin precio no anoto el gasto.`;
  }
  addEvent({ name, type: f.type, qty: f.qty });
  const after = products(getState()).find(p => p.key === productKey(name, aliases(getState())));
  const left = after?.stock ?? 0;
  return f.type === 'conteo' ? `Anotado: quedan ${f.qty} de ${name}.`
    : `Anotado: ${f.type === 'consumo' ? 'consumieron' : 'se descartó'} ${f.qty} de ${name}. Quedan aprox. ${left}.`;
}

export function addToList(name: string, qty: number) {
  const key = productKey(name, aliases(getState()));
  setShop(shop => {
    const old = shop.find(d => d.kind === 'list' && d.data.key === key);
    const data: ListEntry = { key, name, qty, done: false };
    return old ? put(shop, { ...old, data }) : [...shop, { id: `list:${uid()}`, kind: 'list', private: false, data }];
  });
}
export const toggleList = (id: string) => setShop(shop => shop.map(d => (d.id === id ? { ...d, data: { ...d.data, done: !d.data.done } } : d)));
export const removeFromList = (id: string) => setShop(shop => shop.filter(d => d.id !== id));

/** Une dos nombres del mismo producto ("Yerba Playadito" es "Yerba"). */
export const shopData = (s: State) => ({ products: products(s), records: priceRecords(visiblePurchases(s), aliases(s)), today: today(), stores: stores(s) });

export function mergeProducts(from: string, to: string) {
  if (from && to && from !== to) setShop(shop => [...shop.filter(d => !(d.kind === 'alias' && d.data.from === from)),
    { id: `alias:${uid()}`, kind: 'alias', private: false, data: { from, to } }]);
}
export const setPrefs = (p: Partial<State['shopPrefs']>) => update(s => {
  const shopPrefs = { ...s.shopPrefs, ...p };
  // El cambio vale también para lo ya cargado por mí.
  return { shopPrefs, shop: s.shop.map(d => (!mine(s, d) ? d : d.kind === 'purchase' ? { ...d, private: !shopPrefs.shareDetail }
    : d.kind === 'summary' ? { ...d, private: !shopPrefs.shareTotals } : d)) };
});
