// Sincronización. Habla con cualquier "Backend"; la app usa Supabase y las pruebas usan PostgreSQL directo.
import type { Category, Tx } from './types';

export interface Row {
  id: string; group_id: string; user_id: string; kind: Tx['kind']; amount_minor: number; currency: Tx['currency'];
  fx_rate: number | null; category_id: string | null; subcategory_id: string | null; description: string;
  occurred_on: string; payment_method: string | null; status: Tx['status']; installments: number | null;
  goal_ref: string | null; version: number; deleted_at: string | null; created_at: string; updated_at: string;
}
export interface CategoryRow { id: string; group_id: string; parent_id: string | null; name: string; sort: number; archived: boolean }

export interface Backend {
  categories(groupId: string): Promise<CategoryRow[]>;
  insertCategories(rows: CategoryRow[]): Promise<void>;           // ignora los que ya existen
  updateCategory(id: string, change: Partial<CategoryRow>): Promise<void>;
  transactions(groupId: string): Promise<Row[]>;                  // lo propio y lo que los candados permitan
  insertTx(row: Row): Promise<void>;
  updateTx(row: Row, expectedVersion: number): Promise<boolean>;  // false si otro cambió la fila
  purged?(): Promise<string[]>;                                   // lo que borré para siempre
}

export interface SyncState {
  userId: string; groupId: string;
  meta: Record<string, { v: number; u: string }>;   // versión del servidor y marca local ya sincronizada
  names: Record<string, string>;                    // nombre de categoría ya sincronizado, por id local
  last: string | null;
}
export interface SyncResult { txs: Tx[]; categories: Category[]; shared: Tx[]; state: SyncState; conflicts: number; skipped: number }

/** Mismo grupo + mismo id local = mismo UUID en todos los dispositivos. */
export async function uuidFor(groupId: string, localId: string): Promise<string> {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(localId)) return localId;
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${groupId}:${localId}`)));
  h[6] = (h[6] & 0x0f) | 0x50; h[8] = (h[8] & 0x3f) | 0x80;
  const x = [...h.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export async function sync(backend: Backend, local: { txs: Tx[]; categories: Category[] }, state: SyncState): Promise<SyncResult> {
  const { groupId, userId } = state;
  const names = { ...state.names }, meta = { ...state.meta };

  // ---- categorías ----
  const toUuid = new Map<string, string>(), toLocal = new Map<string, string>();
  const map = async (id: string) => { const u = await uuidFor(groupId, id); toUuid.set(id, u); toLocal.set(u, id); return u; };
  for (const c of local.categories) await map(c.id);
  for (const id of Object.keys(names)) await map(id);
  let remoteCats = await backend.categories(groupId);
  const known = new Set(remoteCats.map(r => r.id));
  const missing = local.categories.filter(c => !known.has(toUuid.get(c.id)!) && !names[c.id])
    .map(c => ({ id: toUuid.get(c.id)!, group_id: groupId, parent_id: c.parentId ? toUuid.get(c.parentId)! : null,
      name: c.name, sort: local.categories.indexOf(c), archived: false }))
    .sort((a, b) => Number(!!a.parent_id) - Number(!!b.parent_id));      // primero los rubros principales
  if (missing.length) await backend.insertCategories(missing);
  for (const c of local.categories) {
    if (names[c.id] && names[c.id] !== c.name) await backend.updateCategory(toUuid.get(c.id)!, { name: c.name });
  }
  const here = new Set(local.categories.map(c => c.id));
  for (const id of Object.keys(names)) if (!here.has(id)) { await backend.updateCategory(toUuid.get(id)!, { archived: true }); delete names[id]; }
  remoteCats = await backend.categories(groupId);

  const categories: Category[] = [];
  const order = new Map(local.categories.map((c, i) => [c.id, i]));
  for (const r of [...remoteCats].sort((a, b) => a.sort - b.sort)) {
    const id = toLocal.get(r.id) ?? r.id;
    toUuid.set(id, r.id); toLocal.set(r.id, id);
  }
  for (const r of remoteCats) {
    if (r.archived) continue;
    const id = toLocal.get(r.id)!;
    const mine = local.categories.find(c => c.id === id);
    categories.push({ id, name: r.name, parentId: r.parent_id ? toLocal.get(r.parent_id) ?? r.parent_id : null, keywords: mine?.keywords });
    names[id] = r.name;
  }
  categories.sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9));

  // ---- movimientos ----
  const toRow = (t: Tx, version: number): Row => ({
    id: t.id, group_id: groupId, user_id: userId, kind: t.kind, amount_minor: t.amountMinor, currency: t.currency, fx_rate: t.fxRate,
    category_id: t.categoryId ? toUuid.get(t.categoryId) ?? null : null,
    subcategory_id: t.subcategoryId ? toUuid.get(t.subcategoryId) ?? null : null,
    description: t.description, occurred_on: t.date, payment_method: t.payment, status: t.status, installments: t.installments,
    goal_ref: t.goalId, version, deleted_at: t.deletedAt, created_at: t.createdAt, updated_at: t.updatedAt,
  });
  const fromRow = (r: Row): Tx => ({
    id: r.id, kind: r.kind, amountMinor: Number(r.amount_minor), currency: r.currency, fxRate: r.fx_rate === null ? null : Number(r.fx_rate),
    categoryId: r.category_id ? toLocal.get(r.category_id) ?? null : null,
    subcategoryId: r.subcategory_id ? toLocal.get(r.subcategory_id) ?? null : null,
    description: r.description, date: r.occurred_on, payment: r.payment_method, status: r.status, installments: r.installments,
    goalId: r.goal_ref, createdAt: r.created_at, updatedAt: r.updated_at, version: r.version, deletedAt: r.deleted_at,
  });

  const rows = await backend.transactions(groupId);
  const mine = new Map(rows.filter(r => r.user_id === userId).map(r => [r.id, r]));
  const txs: Tx[] = [];
  let conflicts = 0, skipped = 0;
  const done = (t: Tx) => { meta[t.id] = { v: t.version, u: t.updatedAt }; txs.push(t); };

  const gone = new Set((await backend.purged?.()) ?? []);
  for (const id of gone) delete meta[id];
  for (const t of local.txs) {
    if (gone.has(t.id)) continue;                                  // no vuelve a subir desde otro equipo
    const r = mine.get(t.id);
    mine.delete(t.id);
    try {
      if (!r) { await backend.insertTx(toRow(t, t.version)); done(t); continue; }
      const m = meta[t.id];
      const localChanged = !m || t.updatedAt !== m.u, remoteChanged = !m || r.version !== m.v;
      if (!localChanged && !remoteChanged) { txs.push(t); continue; }
      let push = localChanged;
      if (localChanged && remoteChanged) {
        const a = toRow(t, 0), b = toRow(fromRow(r), 0);
        const same = (['kind', 'amount_minor', 'description', 'occurred_on', 'category_id', 'subcategory_id', 'status', 'currency'] as const)
          .every(k => a[k] === b[k]) && !a.deleted_at === !b.deleted_at;
        if (same) { done(fromRow(r)); continue; }
        if (m) conflicts++;
        push = Date.parse(t.updatedAt) > Date.parse(r.updated_at);  // gana el cambio más reciente
      }
      if (!push) { done(fromRow(r)); continue; }
      if (await backend.updateTx(toRow(t, r.version + 1), r.version)) done({ ...t, version: r.version + 1 });
      else { txs.push(t); skipped++; }                               // se reintenta en la próxima pasada
    } catch { txs.push(t); skipped++; }
  }
  for (const r of mine.values()) done(fromRow(r));
  const shared = rows.filter(r => r.user_id !== userId && !r.deleted_at).map(fromRow);
  return { txs, categories, shared, conflicts, skipped, state: { ...state, meta, names, last: new Date().toISOString() } };
}
