// Sincronización de objetivos, presupuestos, tarjetas, préstamos y gastos fijos.
// Cada elemento viaja como un documento. Los compartidos los ven y editan los dos; los "solo mío", nadie más.
import { toARS } from './finance';
import { uuidFor } from './sync';
import type { Card, Plan, Recurring } from './agenda';
import type { Budget, Goal, Tx } from './types';

export type ItemKind = 'goal' | 'budget' | 'card' | 'plan' | 'fixed';
export interface Items { goals: Goal[]; budgets: Budget[]; cards: Card[]; plans: Plan[]; recurring: Recurring[] }
export interface ItemRow { id: string; group_id: string; kind: ItemKind; owner_id: string; shared: boolean; data: any; version: number; deleted: boolean }
export interface ItemBackend {
  items(groupId: string): Promise<ItemRow[]>;                       // lo compartido y lo propio
  insertItem(row: ItemRow): Promise<void>;
  updateItem(row: ItemRow, expectedVersion: number): Promise<boolean>;
}
export type ItemMeta = Record<string, { v: number; h: string }>;
export interface ItemState { userId: string; groupId: string; meta: ItemMeta }
export interface ItemResult { items: Items; meta: ItemMeta; skipped: number }

interface Doc { id: string; kind: ItemKind; owner: string; shared: boolean; data: any }

const FIELD = { goal: 'goals', budget: 'budgets', card: 'cards', plan: 'plans', fixed: 'recurring' } as const;
/** Texto estable (la base reordena las claves de un JSON). */
const stable = (v: any): string => Array.isArray(v) ? `[${v.map(stable)}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${stable(v[k])}`)}}`
    : JSON.stringify(v ?? null);
const hash = (d: Doc) => stable([d.shared, d.data]);

/** Las marcas de pago propias siguen al gasto: borrarlo la anula ("!id") y restaurarlo la devuelve. */
function marks(paid: Record<string, string>, mine: Map<string, Tx>) {
  return Object.fromEntries(Object.entries(paid).map(([k, v]) => {
    const id = v.replace(/^!/, ''), t = mine.get(id);
    return [k, t ? (t.deletedAt ? `!${id}` : id) : v];
  }));
}

export async function syncItems(backend: ItemBackend, local: Items, txs: Tx[], categoryIds: string[], state: ItemState): Promise<ItemResult> {
  const { userId: me, groupId } = state;
  const toUuid = new Map<string, string>(), toLocal = new Map<string, string>();
  for (const id of categoryIds) { const u = await uuidFor(groupId, id); toUuid.set(id, u); toLocal.set(u, id); }
  const out = (id: string) => toUuid.get(id) ?? id, back = (id: string) => toLocal.get(id) ?? id;
  const mine = new Map(txs.map(t => [t.id, t]));

  const docs = new Map<string, Doc>();
  const add = (kind: ItemKind, id: string, x: any, data: any) => docs.set(id, { id, kind, owner: x.owner ?? me, shared: !x.private, data });
  for (const g of local.goals) {
    const { owner, private: _p, by, othersMinor: _o, ...rest } = g;
    const aporte = txs.filter(t => !t.deletedAt && t.goalId === g.id && (t.kind === 'saving' || t.kind === 'investment')).reduce((s, t) => s + (toARS(t) ?? 0), 0);
    add('goal', g.id, g, { ...rest, by: { ...by, ...(aporte || by?.[me] ? { [me]: aporte } : {}) } });
  }
  for (const b of local.budgets) add('budget', `budget:${out(b.categoryId)}`, b, { categoryId: out(b.categoryId), monthlyMinor: b.monthlyMinor });
  for (const c of local.cards) { const { owner: _o, private: _p, ...rest } = c; add('card', c.id, c, rest); }
  for (const p of local.plans) {
    const { owner: _o, private: _p, ...rest } = p;
    const card = local.cards.find(c => c.id === p.cardId);
    add('plan', p.id, card ?? p, { ...rest, categoryId: out(p.categoryId), paid: marks(p.paid, mine) });
  }
  for (const r of local.recurring) { const { owner: _o, private: _p, ...rest } = r; add('fixed', r.id, r, { ...rest, categoryId: out(r.categoryId), paid: marks(r.paid, mine) }); }

  const remote = new Map((await backend.items(groupId)).map(r => [r.id, r]));
  const meta: ItemMeta = { ...state.meta };
  const result: Doc[] = [];
  let skipped = 0;
  const fromRow = (r: ItemRow): Doc => ({ id: r.id, kind: r.kind, owner: r.owner_id, shared: r.shared, data: r.data });
  const keep = (d: Doc, v: number) => { meta[d.id] = { v, h: hash(d) }; result.push(d); };
  const row = (d: Doc, version: number, deleted = false): ItemRow =>
    ({ id: d.id, group_id: groupId, kind: d.kind, owner_id: d.owner, shared: d.shared, data: d.data, version, deleted });

  for (const id of new Set([...docs.keys(), ...remote.keys(), ...Object.keys(meta)])) {
    const l = docs.get(id), r = remote.get(id), m = meta[id];
    try {
      if (l && !r) {
        if (m && l.owner !== me) { delete meta[id]; continue; }         // la otra persona dejó de compartirlo
        await backend.insertItem(row(l, 1)); keep(l, 1);
      } else if (l && r) {
        if (r.deleted) {
          if (!m && await backend.updateItem(row(l, r.version + 1), r.version)) keep(l, r.version + 1);
          else delete meta[id];
          continue;
        }
        const changed = !m || hash(l) !== m.h, moved = !m || r.version !== m.v;
        if (!changed) { keep(fromRow(r), r.version); continue; }
        const next = moved ? merge(l, fromRow(r), me, mine) : l;
        if (hash(next) === hash(fromRow(r))) { keep(next, r.version); continue; }
        if (await backend.updateItem(row(next, r.version + 1), r.version)) keep(next, r.version + 1);
        else { result.push(l); skipped++; }
      } else if (r) {
        if (r.deleted) delete meta[id];
        else if (m) {                                                   // lo borré en este teléfono
          if (await backend.updateItem(row(fromRow(r), r.version + 1, true), r.version)) delete meta[id];
          else skipped++;
        } else keep(fromRow(r), r.version);
      } else delete meta[id];
    } catch { if (l) result.push(l); skipped++; }
  }

  const items: Items = { goals: [], budgets: [], cards: [], plans: [], recurring: [] };
  const order = [...docs.keys()];
  const at = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  for (const d of result.sort((a, b) => at(a.id) - at(b.id))) {
    const who = { owner: d.owner, private: !d.shared };
    let x: any = { ...d.data, ...who };
    if (d.kind === 'budget') x = { categoryId: back(d.data.categoryId), monthlyMinor: d.data.monthlyMinor };
    if (d.kind === 'plan' || d.kind === 'fixed') x.categoryId = back(d.data.categoryId);
    if (d.kind === 'goal') x.othersMinor = Object.entries<number>(d.data.by ?? {}).reduce((s, [k, v]) => s + (k === me ? 0 : v), 0);
    (items[FIELD[d.kind]] as any[]).push(x);
  }
  return { items, meta, skipped };
}

/** Los dos cambiaron lo mismo: gana lo local, salvo lo que solo la otra persona puede decir (sus aportes y pagos). */
function merge(l: Doc, r: Doc, me: string, mine: Map<string, Tx>): Doc {
  const data = { ...r.data, ...l.data };
  if (l.data.paid) {
    data.paid = { ...l.data.paid };
    for (const [k, v] of Object.entries<string>(r.data.paid ?? {})) if (!mine.has((data.paid[k] ?? '').replace(/^!/, ''))) data.paid[k] = v;
  }
  if (l.data.by || r.data.by) data.by = { ...l.data.by, ...r.data.by, ...(l.data.by?.[me] !== undefined ? { [me]: l.data.by[me] } : {}) };
  return { ...l, owner: r.owner, shared: l.owner === me ? l.shared : r.shared, data };
}
