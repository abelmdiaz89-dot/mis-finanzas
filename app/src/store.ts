import { useSyncExternalStore } from 'react';
import { defaultCategories } from '../../core/categories';
import { tokens, type Draft, type Result } from '../../core/parser';
import type { Card, Due, Plan, Recurring } from '../../core/agenda';
import type { AiSettings } from '../../core/assistant';
import type { SyncState } from '../../core/sync';
import type { ItemMeta } from '../../core/items';
import type { Budget, Category, Currency, Goal, Tx } from '../../core/types';

export type Reply =
  | { type: 'tx'; txId: string; notes: string[] }
  | { type: 'ask'; id: string; question: string; options: { label: string; draft: Draft }[] };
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
}

const fresh = (): State => ({
  txs: [], categories: defaultCategories(), learned: {}, budgets: [], goals: [], messages: [], rates: {}, theme: 'auto',
  money: {}, alerted: {}, ai: { mode: 'auto', online: 'gemini', manual: 'rules', localModel: 'qwen' }, sync: null, shared: [], itemMeta: {}, groupSpent: null, cards: [], plans: [], recurring: [],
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

export function send(text: string, results: Result[]) {
  update(s => {
    const added: Tx[] = [];
    const replies: Reply[] = results.map(r => {
      if (r.type === 'ask') return { type: 'ask', id: uid(), question: r.question, options: r.options };
      const tx = txFromDraft(r.draft, s);
      added.push(tx);
      return { type: 'tx', txId: tx.id, notes: r.notes };
    });
    return { txs: [...s.txs, ...added], messages: [...s.messages, { id: uid(), at: new Date().toISOString(), text, replies }] };
  });
}

export function answer(messageId: string, askId: string, draft: Draft | null) {
  update(s => {
    const tx = draft ? txFromDraft(draft, s) : null;
    return {
      txs: tx ? [...s.txs, tx] : s.txs,
      messages: s.messages.map(m => m.id !== messageId ? m : {
        ...m, replies: m.replies.flatMap<Reply>(r =>
          r.type === 'ask' && r.id === askId ? (tx ? [{ type: 'tx', txId: tx.id, notes: [] }] : []) : [r]),
      }),
    };
  });
}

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
      description: d.name, date: today(), payment: d.source === 'card' ? 'Crédito' : null, status: 'done', installments: null, source: d.name,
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
  return { ...fresh(), ...j, sync: null, shared: [], itemMeta: {}, groupSpent: null };
}
export const replaceAll = (s: State) => update(() => s);
// La copia no incluye claves de IA (se guardan aparte), ni datos de la cuenta, ni nada de la otra persona.
export const exportState = () => JSON.stringify({ ...state, sync: null, shared: [], itemMeta: {}, groupSpent: null }, null, 1);
export const getState = () => state;
export const onChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export interface Keys { gemini: string; zai: string }
export function getKeys(): Keys {
  try { return { gemini: '', zai: '', ...JSON.parse(localStorage.getItem('finanzas-keys') ?? '{}') }; } catch { return { gemini: '', zai: '' }; }
}
export function setKeys(k: Keys) { try { localStorage.setItem('finanzas-keys', JSON.stringify(k)); } catch { /* sin almacenamiento */ } }
