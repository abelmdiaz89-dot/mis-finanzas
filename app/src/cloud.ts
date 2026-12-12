// Cuentas y sincronización con Supabase. La privacidad la aplica la base, no este archivo.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { sync, type Backend, type CategoryRow, type Row, type SyncState } from '../../core/sync';
import { getState, onChange, update } from './store';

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
    insertTx: async row => { check(await db.from('transactions').insert(row)); },
    updateTx: async (row, version) => {
      const { id, group_id: _g, user_id: _u, created_at: _c, ...change } = row;
      return (check(await db.from('transactions').update(change).eq('id', id).eq('version', version).select('id')) ?? []).length > 0;
    },
  };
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
      shared: result.shared, sync: result.state,
    };
  });
  applying = false;
  return `Sincronizado${result.conflicts ? ` · ${result.conflicts} cambio(s) cruzado(s): quedó el más reciente` : ''}${result.skipped ? ` · ${result.skipped} pendiente(s) de reintento` : ''}.`;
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
    if (!applying && (s.txs !== last.txs || s.categories !== last.categories)) soon();
    last = s;
  });
  window.addEventListener('online', soon);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
  soon();
}

export async function signOut() {
  await supabase()?.auth.signOut();
  update(() => ({ shared: [] }));
}
