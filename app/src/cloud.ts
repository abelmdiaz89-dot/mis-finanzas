// Cuentas y sincronización con Supabase. La privacidad la aplica la base, no este archivo.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { syncItems, type ItemBackend, type ItemRow, type Items } from '../../core/items';
import { syncShop, type ShopBackend, type ShopRow } from '../../core/shop-sync';
import { sync, type Backend, type CategoryRow, type Row, type SyncState } from '../../core/sync';
import { uuidFor } from '../../core/sync';
import { getState, onChange, today, update } from './store';

export interface CloudConfig { url: string; key: string }
// Proyecto de esta instalación. La clave "publishable" es pública: la protección la dan las políticas de la base.
const DEFAULT: CloudConfig = { url: 'https://lvddajgmkbeiemhwtcht.supabase.co', key: 'sb_publishable_C0oW_7hb_ZH-TYQRr6u9NQ_dBkBomeM' };
export function getConfig(): CloudConfig {
  try { return JSON.parse(localStorage.getItem('finanzas-cloud') ?? 'null') ?? DEFAULT; } catch { return DEFAULT; }
}
/** Rechaza la clave secreta: con ella se saltearían todos los candados. */
export function isSecretKey(key: string) {
  if (key.startsWith('sb_secret_')) return true;
  try { return JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch { return false; }
}
let client: SupabaseClient | null = null;
export let recovering = false;
export function saveConfig(c: CloudConfig) { localStorage.setItem('finanzas-cloud', JSON.stringify(c)); client = null; }
export function supabase(): SupabaseClient | null {
  const c = getConfig();
  if (!c) return null;
  if (!client) {
    client = createClient(c.url, c.key);
    client.auth.onAuthStateChange(e => { if (e === 'PASSWORD_RECOVERY') recovering = true; });
  }
  return client;
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

function backend(db: SupabaseClient): Backend {
  return {
    categories: async g => check(await db.from('categories').select('*').eq('group_id', g)) as CategoryRow[],
    insertCategories: async rows => { check(await db.from('categories').upsert(rows, { onConflict: 'id', ignoreDuplicates: true })); },
    updateCategory: async (id, change) => { check(await db.from('categories').update(change).eq('id', id)); },
    transactions: async g => {
      const all: Row[] = [];
      for (let from = 0; ; from += 1000) {   // la API devuelve de a 1000 filas
        const page = check(await db.from('transactions').select('*').eq('group_id', g).order('id').range(from, from + 999)) as Row[];
        all.push(...page);
        if (page.length < 1000) return all;
      }
    },
    purged: async () => {
      const r = await db.from('purged_txs').select('id').limit(10000);
      if (r.error?.code === 'PGRST205' || r.error?.code === '42P01') return [];   // servidor todavía sin el borrado definitivo
      return (check(r) as { id: string }[]).map(x => x.id);
    },
    insertTx: async row => { check(await db.from('transactions').insert(row)); },
    updateTx: async (row, version) => {
      const { id, group_id: _g, user_id: _u, created_at: _c, ...change } = row;
      return (check(await db.from('transactions').update(change).eq('id', id).eq('version', version).select('id')) ?? []).length > 0;
    },
  };
}

const itemBackend = (db: SupabaseClient): ItemBackend => ({
  items: async g => check(await db.from('shared_items').select('group_id,id,kind,owner_id,shared,data,version,deleted').eq('group_id', g).limit(1000)) as ItemRow[],
  insertItem: async row => { check(await db.from('shared_items').insert(row)); },
  updateItem: async (row, version) => {
    const { id, group_id, owner_id: _o, kind: _k, ...change } = row;
    return (check(await db.from('shared_items').update(change).eq('group_id', group_id).eq('id', id).eq('version', version).select('id')) ?? []).length > 0;
  },
});
const SHOP_COLS = 'group_id,id,kind,owner_id,shared,data,version,deleted';
const shopBackend = (db: SupabaseClient): ShopBackend => ({
  rows: async g => {
    const all: ShopRow[] = [];
    for (let from = 0; ; from += 1000) {
      const page = check(await db.from('shop_items').select(SHOP_COLS).eq('group_id', g).order('id').range(from, from + 999)) as ShopRow[];
      all.push(...page);
      if (page.length < 1000) return all;
    }
  },
  insert: async row => { check(await db.from('shop_items').insert(row)); },
  update: async (row, version) => {
    const { id, group_id, owner_id: _o, kind: _k, ...change } = row;
    return (check(await db.from('shop_items').update(change).eq('group_id', group_id).eq('id', id).eq('version', version).select('id')) ?? []).length > 0;
  },
});
const KEYS = ['goals', 'budgets', 'cards', 'plans', 'recurring'] as const;
const itemId = (x: any) => x.id ?? x.categoryId;
/** Respeta lo que se tocó mientras se sincronizaba (sube en la próxima pasada). */
function reconcile(now: any[], before: any[], result: any[]) {
  if (now === before) return result;
  const old = new Map(before.map(x => [itemId(x), x])), cur = new Map(now.map(x => [itemId(x), x]));
  const out = result.filter(x => !(old.has(itemId(x)) && !cur.has(itemId(x))))
    .map(x => (cur.has(itemId(x)) && cur.get(itemId(x)) !== old.get(itemId(x)) ? cur.get(itemId(x)) : x));
  const have = new Set(out.map(itemId));
  return [...out, ...now.filter(x => !have.has(itemId(x)) && old.get(itemId(x)) !== x)];
}

/** Total del mes por rubro principal (de los dos juntos), para los presupuestos compartidos. */
async function groupSpent(db: SupabaseClient, groupId: string) {
  const day = today();
  const rows = check(await db.rpc('group_totals', { p_group: groupId, p_period: 'month', p_anchor: day })) as { dimension: string; key: string; kind: string; total_base: number }[];
  const local = new Map<string, string>();
  for (const c of getState().categories) local.set(await uuidFor(groupId, c.id), c.id);
  const cats: Record<string, number> = {};
  for (const r of rows) if (r.dimension === 'category' && r.key) {
    const id = local.get(r.key) ?? r.key;
    cats[id] = (cats[id] ?? 0) + (r.kind === 'refund' ? -1 : 1) * Number(r.total_base);
  }
  return { month: day.slice(0, 7), cats };
}

export interface Account { userId: string; email: string; groupId: string | null; groupName: string; members: { id: string; name: string; shareIncome: boolean; role: string }[] }

export async function account(): Promise<Account | null> {
  const db = supabase();
  const user = db && (await db.auth.getSession()).data.session?.user;
  if (!db || !user) return null;
  const meta = user.user_metadata as { name?: string };
  check(await db.from('profiles').upsert({ id: user.id, display_name: meta.name || user.email!.split('@')[0] }, { onConflict: 'id', ignoreDuplicates: true }));
  const mine = check(await db.from('group_members').select('group_id').eq('user_id', user.id)) as { group_id: string }[];
  const saved = getState().sync?.groupId ?? localStorage.getItem('finanzas-group');
  const groupId = mine.find(m => m.group_id === saved)?.group_id ?? mine[0]?.group_id ?? null;
  let members: Account['members'] = [];
  let groupName = '';
  if (groupId) {
    groupName = (check(await db.from('groups').select('name').eq('id', groupId)) as { name: string }[])[0]?.name ?? '';
    const m = check(await db.from('group_members').select('user_id, share_income, role, profiles(display_name)').eq('group_id', groupId)) as unknown as
      { user_id: string; share_income: boolean; role: string; profiles: { display_name: string } | null }[];
    members = m.map(x => ({ id: x.user_id, name: x.profiles?.display_name ?? '—', shareIncome: x.share_income, role: x.role }));
  }
  return { userId: user.id, email: user.email!, groupId, groupName, members };
}

let running: Promise<string> | null = null;
let applying = false;
export function syncNow(): Promise<string> {
  return (running ??= run().finally(() => { running = null; }));
}
async function run(): Promise<string> {
  const db = supabase();
  if (!db) return '';
  const acc = await account();
  if (!acc?.groupId) return '';
  const before = getState();
  if (before.sync && before.sync.userId !== acc.userId) {
    throw new Error('Los datos de este teléfono pertenecen a otra cuenta. No los subo para no mezclar movimientos.');
  }
  const state: SyncState = before.sync?.groupId === acc.groupId ? before.sync
    : { userId: acc.userId, groupId: acc.groupId, meta: {}, names: {}, last: null };
  const result = await sync(backend(db), before, state);
  // Si esta parte falla (sin red a mitad de camino), los movimientos igual quedan sincronizados.
  let items: Items | null = null, itemMeta = before.itemMeta, spent = before.groupSpent, pending = 0, itemsError = '';
  try {
    const ids = [...new Set([...before.categories, ...result.categories].map(c => c.id))];
    const r = await syncItems(itemBackend(db), before, result.txs, ids, { userId: acc.userId, groupId: acc.groupId, meta: before.sync?.groupId === acc.groupId ? before.itemMeta : {} });
    items = r.items; itemMeta = r.meta; pending = r.skipped;
    spent = await groupSpent(db, acc.groupId);
  } catch (e) { itemsError = e instanceof Error ? e.message : 'error'; }
  // Compras y stock. Si el servidor todavía no tiene la tabla, quedan en el teléfono.
  let shop: Awaited<ReturnType<typeof syncShop>> | null = null, shopOff = false;
  try {
    const same = before.sync?.groupId === acc.groupId;
    shop = await syncShop(shopBackend(db), before.shop, same ? before.shopMeta : {}, acc.userId, acc.groupId);
    pending += shop.skipped;
  } catch { shopOff = true; }
  applying = true;
  update(now => {
    // Lo que se anotó o editó mientras se sincronizaba no se pisa: sube en la próxima pasada.
    const old = new Map(before.txs.map(t => [t.id, t]));
    const changed = new Map(now.txs.filter(t => old.get(t.id) !== t).map(t => [t.id, t]));
    const txs = result.txs.map(t => changed.get(t.id) ?? t);
    const have = new Set(txs.map(t => t.id));
    return {
      txs: [...txs, ...[...changed.values()].filter(t => !have.has(t.id))],
      categories: now.categories === before.categories ? result.categories : now.categories,
      shared: result.shared, sync: result.state, itemMeta, groupSpent: spent,
      ...(shop ? { shop: reconcile(now.shop, before.shop, shop.docs), shopMeta: shop.meta } : {}),
      ...(items ? Object.fromEntries(KEYS.map(k => [k, reconcile(now[k], before[k], items![k])])) : {}),
    };
  });
  applying = false;
  return `${shopOff && before.shop.length ? 'Las compras todavía no se comparten. ' : ''}${itemsError ? 'Movimientos sincronizados; falló lo demás (' + itemsError + ')' : 'Sincronizado'}${result.conflicts ? ` · ${result.conflicts} cambio(s) cruzado(s): quedó el más reciente` : ''}${result.skipped + pending ? ` · ${result.skipped + pending} pendiente(s) de reintento` : ''}.`;
}

/** Sincroniza al abrir, al volver la conexión, al volver a la app y poco después de cada cambio. */
let started = false;
export function autoSync() {
  if (started) return;
  started = true;
  let timer = 0;
  let last = getState();
  const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { if (getConfig() && navigator.onLine) syncNow().catch(() => {}); }, 2500); };
  onChange(() => {
    const s = getState();
    if (!applying && (s.txs !== last.txs || s.categories !== last.categories || s.shop !== last.shop || KEYS.some(k => s[k] !== last[k]))) soon();
    last = s;
  });
  window.addEventListener('online', soon);
  window.setInterval(() => { if (!document.hidden) soon(); }, 60000);   // trae lo que cargó la otra persona
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
  soon();
}

export async function signOut() {
  await supabase()?.auth.signOut();
  update(s => ({ shared: [], groupSpent: null, shop: s.shop.filter(d => !d.owner || d.owner === s.sync?.userId), shopMeta: {} }));
}

export async function checkPassword(password: string): Promise<boolean> {
  const db = supabase();
  const session = db && (await db.auth.getSession()).data.session;
  if (!db || !session) return false;
  if (!navigator.onLine) throw new Error('Necesitás internet para confirmar la contraseña.');
  await verify(db, session.user.email!, password);
  return true;
}

async function verify(db: SupabaseClient, email: string, password: string) {
  const r = await db.auth.signInWithPassword({ email, password });
  if (r.error) throw new Error(/invalid/i.test(r.error.message) ? 'Contraseña incorrecta. No borré nada.' : r.error.message);
}

/** Borra PARA SIEMPRE mis movimientos eliminados (en la cuenta y en este teléfono). */
export async function purgeDeleted(password: string): Promise<string> {
  const db = supabase();
  const session = db && (await db.auth.getSession()).data.session;
  if (!db || !session) throw new Error('Iniciá sesión para borrar los eliminados.');
  if (!navigator.onLine) throw new Error('Necesitás internet para borrar los eliminados.');
  await verify(db, session.user.email!, password);
  await running?.catch(() => {});
  if (/pendiente/.test(await syncNow())) throw new Error('Quedan cambios sin subir. Probá de nuevo en un momento.');
  const done = await db.rpc('purge_deleted');
  if (done.error?.code === 'PGRST202') throw new Error('Falta activar esta función en el servidor. No borré nada.');
  check(done);
  update(s => ({ txs: s.txs.filter(t => !t.deletedAt) }));
  await syncNow();
  return 'Listo: los eliminados se borraron para siempre.';
}

/**
 * Restablecer: borra todo lo mío (en este teléfono y en la cuenta). No toca lo de la otra persona.
 * Con sesión iniciada pide la contraseña de la cuenta. Los movimientos quedan en "Ver eliminados".
 */
export async function resetAll(password: string): Promise<string> {
  const db = supabase();
  const session = db && (await db.auth.getSession()).data.session;
  const wiped = { messages: [], money: {}, alerted: {}, learned: {} };
  if (!db || !session) {
    if (password.trim().toUpperCase() !== 'BORRAR') throw new Error('Escribí BORRAR para confirmar.');
    update(() => ({ ...wiped, txs: [], goals: [], budgets: [], cards: [], plans: [], recurring: [], shared: [], itemMeta: {}, sync: null, groupSpent: null, shop: [], shopMeta: {} }));
    return 'Listo: este teléfono quedó en cero.';
  }
  if (!navigator.onLine) throw new Error('Necesitás internet para restablecer la cuenta.');
  await verify(db, session.user.email!, password);
  await running?.catch(() => {});
  await syncNow();   // primero trae todo, para borrar también lo cargado en otro equipo
  const me = session.user.id, at = new Date().toISOString();
  const others = <T extends { owner?: string }>(list: T[]) => list.filter(x => x.owner && x.owner !== me);
  update(s => ({
    ...wiped,
    txs: s.txs.map(t => (t.deletedAt ? t : { ...t, deletedAt: at, updatedAt: at, version: t.version + 1 })),
    shop: s.shop.filter(d => d.owner && d.owner !== me), 
    goals: others(s.goals), budgets: others(s.budgets), cards: others(s.cards), plans: others(s.plans), recurring: others(s.recurring),
  }));
  await running?.catch(() => {});
  const result = await syncNow();
  const group = getState().sync?.groupId;
  if (group) check(await db.from('unlock_consents').delete().eq('group_id', group).eq('user_id', me));   // candados cerrados
  return /pendiente|falló/.test(result) ? `Borrado en este teléfono. ${result} Se completa solo con conexión.` : 'Listo: todo lo tuyo quedó en cero.';
}
