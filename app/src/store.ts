import { useSyncExternalStore } from 'react';
import { defaultCategories } from '../../core/categories';
import { tokens, type Draft, type Result } from '../../core/parser';
import { findCard, isCredit, needsPayment, planFromDraft, typedPayment } from '../../core/payment';
import type { Card, Due, Plan, Recurring } from '../../core/agenda';
import type { AiSettings } from '../../core/assistant';
import type { SyncState } from '../../core/sync';
import type { ItemMeta } from '../../core/items';
import type { Doc } from '../../core/shop-sync';
import { PET_DEFAULTS, type PetPrefs } from '../../core/pet';
import { purchaseTotal } from '../../core/shop';
import type { Budget, Category, Currency, Goal, Tx } from '../../core/types';

export type Reply =
  | { type: 'tx'; txId: string; notes: string[] }
  | { type: 'ask'; id: string; question: string; options: { label: string; draft: Draft }[] }
  | { type: 'pay'; id: string; drafts: Draft[]; notes: string[][]; only?: 'card' }   // falta saber cómo se pagó
  | { type: 'plan'; planId: string; notes: string[] }                               // compra anotada en una tarjeta
  | { type: 'stock'; text: string };                                                // movimiento de la despensa                              // compra anotada en una tarjeta
export interface Message { id: string; at: string; text: string; replies: Reply[] }
export interface Rate { value: number; at: string; source: 'auto' | 'manual'; from?: string; buy?: number }
export interface State {
  txs: Tx[]; categories: Category[]; learned: Record<string, string>; budgets: Budget[]; goals: Goal[];
  messages: Message[]; rates: Partial<Record<Currency, Rate>>; theme: 'auto' | 'light' | 'dark';
  money: Record<string, number>;          // AAAA-MM -> plata con la que se cuenta ese mes
  alerted: Record<string, number>;        // AAAA-MM -> último nivel de aviso mostrado
  ai: AiSettings;
  cards: Card[]; plans: Plan[]; recurring: Recurring[];
  sync: SyncState | null;
  shared: Tx[];                           // movimientos de otras personas que los candados permiten ver
  itemMeta: ItemMeta;                     // versión sincronizada de objetivos, tarjetas, etc.
  groupSpent: { month: string; cats: Record<string, number> } | null;   // total del grupo por rubro
  pet: PetPrefs & { name?: string };                                    // la mascota y lo que aprendió de ella
  shop: Doc[]; shopMeta: ItemMeta;                                      // compras inteligentes y stock
  shopPrefs: { shareDetail: boolean; shareTotals: boolean };
}

const fresh = (): State => ({
  txs: [], categories: defaultCategories(), learned: {}, budgets: [], goals: [], messages: [], rates: {}, theme: 'auto',
  money: {}, alerted: {}, ai: { mode: 'auto', online: 'gemini', manual: 'rules', localModel: 'qwen' }, sync: null, shared: [], itemMeta: {}, groupSpent: null, cards: [], plans: [], recurring: [],
  pet: PET_DEFAULTS, shop: [], shopMeta: {}, shopPrefs: { shareDetail: false, shareTotals: true },
});

export const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const uid = () => crypto.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));

// ---------- persistencia (IndexedDB; si el navegador la bloquea, queda en memoria y se avisa) ----------
let db: IDBDatabase | null = null;
let state: State = fresh();
type Status = 'loading' | 'ok' | 'memory';
let status = 'loading' as Status;
const subs = new Set<() => void>();
let snapshot = { state, status };
const emit = () => { snapshot = { state, status }; subs.forEach(f => f()); };

export async function load() {
  try {
    db = await new Promise<IDBDatabase>((ok, ko) => {
      const r = indexedDB.open('finanzas', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    });
    const saved = await new Promise<State | undefined>((ok, ko) => {
      const r = db!.transaction('kv').objectStore('kv').get('state');
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    });
    if (saved) state = { ...fresh(), ...saved };
    status = 'ok';
  } catch { status = 'memory'; }
  emit();
}

export function update(fn: (s: State) => Partial<State>) {
  state = { ...state, ...fn(state) };
  if (db) {
    try {
      const t = db.transaction('kv', 'readwrite');
      t.objectStore('kv').put(state, 'state');
      t.onerror = t.onabort = () => { status = 'memory'; emit(); };
    } catch { status = 'memory'; }
  }
  emit();
}

export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => snapshot);

// ---------- acciones ----------
export function txFromDraft(d: Draft, s: State): Tx {
  const now = new Date().toISOString();
  return {
    id: uid(), kind: d.kind, amountMinor: d.amountMinor, currency: d.currency,
    fxRate: d.currency === 'ARS' ? null : s.rates[d.currency]?.value ?? null,
    categoryId: d.categoryId, subcategoryId: d.subcategoryId, description: d.description, date: d.date,
    payment: d.payment, status: d.status, installments: d.installments, goalId: null,
    createdAt: now, updatedAt: now, version: 1, deletedAt: null,
  };
}

const catLabel = (s: State, d: Draft) => s.categories.find(c => c.id === d.subcategoryId)?.name ?? 'Compra';

/** Ubica movimientos ya entendidos: cuenta de una tarjeta, registro normal o pregunta de cómo se pagó. */
function place(items: { draft: Draft; notes: string[] }[], s: State) {
  const txs: Tx[] = [], plans: Plan[] = [], replies: Reply[] = [];
  const noPay: typeof items = [], noCard: typeof items = [];
  const add = (d: Draft, notes: string[]) => {
    const tx = txFromDraft(d, s);
    // Evita duplicar una compra que ya se cargó desde Compras inteligentes.
    const same = d.kind === 'expense' && s.shop.find(x => x.kind === 'purchase' && !x.data.deletedAt && purchaseTotal(x.data) === d.amountMinor
      && (!x.owner || x.owner === s.sync?.userId) && Math.abs(Date.parse(x.data.date) - Date.parse(d.date)) <= 864e5);
    if (same) notes = [...notes, `Ojo: ya cargaste una compra de ese importe en ${same.data.store}. Si es la misma, borrá este registro.`];
    txs.push(tx);
    replies.push({ type: 'tx', txId: tx.id, notes });
  };
  for (const item of items) {
    let { draft, notes } = item;
    const named = draft.kind === 'expense' && draft.status === 'done' ? findCard(draft.source, s.cards) : null;
    // Con una sola compra en el mensaje, el nombre de la tarjeta alcanza para saber que fue con tarjeta.
    if (named && !draft.payment && items.length === 1) draft = { ...draft, payment: 'Crédito' };
    if (needsPayment(draft)) { noPay.push({ draft, notes }); continue; }
    if (isCredit(draft)) {
      const card = (items.length === 1 ? named : null) ?? (s.cards.length === 1 ? s.cards[0] : null);
      if (!card && s.cards.length) { noCard.push({ draft, notes }); continue; }
      const plan = card && planFromDraft(draft, card, uid(), s.rates[draft.currency]?.value ?? null, catLabel(s, draft));
      if (plan) { plans.push(plan); replies.push({ type: 'plan', planId: plan.id, notes }); continue; }
      add(draft, [...notes, card ? 'Sin cotización no puedo cargarlo en la tarjeta: quedó como gasto.'
        : 'Todavía no hay tarjetas cargadas. Creala en Objetivos > Tarjetas y ahí pasás esta compra.']);
      continue;
    }
    add(draft, draft.kind === 'card_payment' && s.cards.length
      ? [...notes, 'Para descontarlo de la tarjeta usá "Pagar resumen" en Objetivos > Tarjetas (y borrá este renglón).'] : notes);
  }
  for (const [list, only] of [[noPay, undefined], [noCard, 'card']] as const) {
    if (list.length) replies.push({ type: 'pay', id: uid(), drafts: list.map(x => x.draft), notes: list.map(x => x.notes), only });
  }
  return { txs, plans, replies };
}

/** Devuelve cuántas preguntas sobre el medio de pago quedaron abiertas. */
export function send(text: string, results: Result[]) {
  let open = 0;
  update(s => {
    const placed = place(results.flatMap(r => (r.type === 'draft' ? [{ draft: r.draft, notes: r.notes }] : [])), s);
    const asks: Reply[] = results.flatMap(r => (r.type === 'ask' ? [{ type: 'ask' as const, id: uid(), question: r.question, options: r.options }] : []));
    open = placed.replies.filter(r => r.type === 'pay').length;
    return { txs: [...s.txs, ...placed.txs], plans: placed.plans.length ? [...s.plans, ...placed.plans] : s.plans,
      messages: [...s.messages, { id: uid(), at: new Date().toISOString(), text, replies: [...placed.replies, ...asks] }] };
  });
  return open;
}

const replace = (s: State, messageId: string, match: (r: Reply) => boolean, next: Reply[]) =>
  s.messages.map(m => (m.id !== messageId ? m : { ...m, replies: m.replies.flatMap(r => (match(r) ? next : [r])) }));

export function answer(messageId: string, askId: string, draft: Draft | null) {
  update(s => {
    const placed = draft ? place([{ draft, notes: [] }], s) : { txs: [], plans: [], replies: [] };
    return {
      txs: placed.txs.length ? [...s.txs, ...placed.txs] : s.txs,
      plans: placed.plans.length ? [...s.plans, ...placed.plans] : s.plans,
      messages: replace(s, messageId, r => r.type === 'ask' && r.id === askId, placed.replies),
    };
  });
}

/** Respuesta a "¿Cómo lo pagaste?". null = cancelar. */
export function choosePay(messageId: string, payId: string, choice: { payment: string; cardId: string | null } | null) {
  update(s => {
    const reply = s.messages.find(m => m.id === messageId)?.replies.find(r => r.type === 'pay' && r.id === payId);
    if (reply?.type !== 'pay') return {};
    const txs: Tx[] = [], plans: Plan[] = [], replies: Reply[] = [];
    const card = s.cards.find(c => c.id === choice?.cardId) ?? (choice?.payment === 'Crédito' && s.cards.length === 1 ? s.cards[0] : null);
    if (choice?.payment === 'Crédito' && !card && s.cards.length) {
      replies.push({ ...reply, drafts: reply.drafts.map(d => ({ ...d, payment: 'Crédito' })), only: 'card' });
    } else if (choice) reply.drafts.forEach((d, i) => {
      const draft = { ...d, payment: choice.payment };
      const notes = reply.notes[i] ?? [];
      const plan = card && choice.payment === 'Crédito'
        ? planFromDraft(draft, card, uid(), s.rates[draft.currency]?.value ?? null, catLabel(s, draft)) : null;
      if (plan) { plans.push(plan); replies.push({ type: 'plan', planId: plan.id, notes }); return; }
      const tx = txFromDraft(draft, s);
      txs.push(tx);
      replies.push({ type: 'tx', txId: tx.id, notes: choice.payment === 'Crédito'
        ? [...notes, card ? 'Sin cotización no puedo cargarlo en la tarjeta: quedó como gasto.' : 'Todavía no hay tarjetas cargadas. Creala en Objetivos > Tarjetas y ahí pasás esta compra.'] : notes });
    });
    return {
      txs: txs.length ? [...s.txs, ...txs] : s.txs, plans: plans.length ? [...s.plans, ...plans] : s.plans,
      messages: replace(s, messageId, r => r.type === 'pay' && r.id === payId, replies),
    };
  });
}

/** Si hay una pregunta de pago abierta y se escribe "efectivo", "débito"… la contesta. */
export function answerTypedPayment(text: string): boolean {
  const s = getState();
  const choice = typedPayment(text, s.cards);
  if (!choice) return false;
  for (const m of [...s.messages].reverse()) {
    const reply = m.replies.find(r => r.type === 'pay');
    if (reply?.type === 'pay') {
      if (reply.only === 'card' && choice.payment !== 'Crédito') return false;
      choosePay(m.id, reply.id, choice);
      return true;
    }
  }
  return false;
}

/** Un mensaje que movió la despensa (no es un gasto). */
export function logStock(text: string, result: string) {
  update(s => ({ messages: [...s.messages, { id: uid(), at: new Date().toISOString(), text, replies: [{ type: 'stock', text: result }] }] }));
}

export const removePlan = (id: string) => update(s => ({ plans: s.plans.filter(p => p.id !== id) }));

/** Guarda una edición y aprende el rubro que la persona confirmó. */
export function saveTx(next: Tx) {
  update(s => {
    const prev = s.txs.find(t => t.id === next.id);
    const learned = { ...s.learned };
    if (next.subcategoryId && prev && prev.subcategoryId !== next.subcategoryId) {
      for (const w of tokens(next.description)) learned[w] = next.subcategoryId;
    }
    const tx = { ...next, version: (prev?.version ?? 0) + 1, updatedAt: new Date().toISOString() };
    return { learned, txs: prev ? s.txs.map(t => (t.id === tx.id ? tx : t)) : [...s.txs, tx] };
  });
}
export const removeTx = (t: Tx) => saveTx({ ...t, deletedAt: new Date().toISOString() });
export const restoreTx = (t: Tx) => saveTx({ ...t, deletedAt: null });

/** Anota el pago de un vencimiento como un gasto de hoy. Borrar ese gasto vuelve a dejarlo pendiente. */
export function payDue(d: Due) {
  update(s => {
    const sub = s.categories.find(c => c.id === d.categoryId && c.parentId) ?? s.categories.find(c => c.id === 'varios')!;
    const tx = txFromDraft({
      kind: 'expense', amountMinor: d.amountMinor, currency: 'ARS', categoryId: sub.parentId, subcategoryId: sub.id,
      description: d.name, date: today(), payment: d.source === 'card' ? 'Resumen de tarjeta' : null, status: 'done', installments: null, source: d.name,
    }, s);
    return {
      txs: [...s.txs, tx],
      plans: s.plans.map(p => (p.id === d.id ? { ...p, paid: { ...p.paid, [d.index]: tx.id } } : p)),
      recurring: s.recurring.map(r => (r.id === d.id ? { ...r, paid: { ...r.paid, [d.index]: tx.id } } : r)),
    };
  });
}

// Dólar: Banco Nación (vía CriptoYa); si falla, el oficial de DolarAPI, y queda dicho cuál fue.
const SOURCES: Record<'USD' | 'EUR', [string, string, (j: any) => unknown, (j: any) => unknown][]> = {
  USD: [['https://criptoya.com/api/bancostodos', 'Banco Nación', j => j.bna?.ask, j => j.bna?.bid],
    ['https://dolarapi.com/v1/dolares/oficial', 'oficial DolarAPI', j => j.venta, j => j.compra]],
  EUR: [['https://dolarapi.com/v1/cotizaciones/eur', 'DolarAPI', j => j.venta, j => j.compra]],
};
export async function refreshRates() {
  let got = 0;
  for (const cur of ['USD', 'EUR'] as const) {
    for (const [url, from, pick, pickBuy] of SOURCES[cur]) {
      try {
        const json = await (await fetch(url, { signal: AbortSignal.timeout(6000) })).json();
        const value = pick(json), bid = pickBuy(json);
        if (typeof value !== 'number' || !(value > 0)) continue;
        got++;
        update(s => ({ rates: { ...s.rates, [cur]: { value, buy: typeof bid === 'number' ? bid : undefined, from, at: new Date().toISOString(), source: 'auto' } } }));
        break;
      } catch { /* sin conexión o bloqueado: se prueba la siguiente; si no, queda la última */ }
    }
  }
  return got;
}

export function parseBackup(text: string): State {
  const j = JSON.parse(text);
  const okTx = (t: Tx) => typeof t.id === 'string' && Number.isInteger(t.amountMinor) && t.amountMinor > 0 && /^\d{4}-\d\d-\d\d$/.test(t.date);
  if (!j || !Array.isArray(j.txs) || !Array.isArray(j.categories) || !j.txs.every(okTx)) throw new Error('El archivo no es una copia válida.');
  return { ...fresh(), ...j, sync: null, shared: [], itemMeta: {}, shopMeta: {}, groupSpent: null };
}
export const replaceAll = (s: State) => update(() => s);
// La copia no incluye claves de IA (se guardan aparte), ni datos de la cuenta, ni nada de la otra persona.
export const exportState = () => JSON.stringify({ ...state, sync: null, shared: [], itemMeta: {}, shopMeta: {}, groupSpent: null,
  shop: state.shop.filter(d => !d.owner || d.owner === state.sync?.userId) }, null, 1);
export const getState = () => state;
export const onChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export interface Keys { gemini: string; zai: string }
export function getKeys(): Keys {
  try { return { gemini: '', zai: '', ...JSON.parse(localStorage.getItem('finanzas-keys') ?? '{}') }; } catch { return { gemini: '', zai: '' }; }
}
export function setKeys(k: Keys) { try { localStorage.setItem('finanzas-keys', JSON.stringify(k)); } catch { /* sin almacenamiento */ } }
