// Sincronización de compras, stock y listas (tabla shop_items). Quién ve cada fila lo decide la base.
import type { ItemMeta } from './items';

export type DocKind = 'draft' | 'purchase' | 'summary' | 'event' | 'list' | 'store' | 'alias';
export interface Doc { id: string; kind: DocKind; data: any; owner?: string; private?: boolean }
export interface ShopRow { id: string; group_id: string; kind: DocKind; owner_id: string; shared: boolean; data: any; version: number; deleted: boolean }
export interface ShopBackend {
  rows(groupId: string): Promise<ShopRow[]>;
  insert(row: ShopRow): Promise<void>;
  update(row: ShopRow, expectedVersion: number): Promise<boolean>;
}

const stable = (v: any): string => Array.isArray(v) ? `[${v.map(stable)}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${stable(v[k])}`)}}`
    : JSON.stringify(v ?? null);
const hash = (d: Doc) => stable([!d.private, d.data]);

export async function syncShop(backend: ShopBackend, local: Doc[], meta0: ItemMeta, me: string, groupId: string) {
  const drafts = local.filter(d => d.kind === 'draft');                  // los borradores no salen del teléfono
  const docs = new Map(local.filter(d => d.kind !== 'draft').map(d => [d.id, d]));
  const remote = new Map((await backend.rows(groupId)).map(r => [r.id, r]));
  const meta: ItemMeta = { ...meta0 };
  const out: Doc[] = [];
  let skipped = 0;
  const fromRow = (r: ShopRow): Doc => ({ id: r.id, kind: r.kind, data: r.data, owner: r.owner_id, private: !r.shared });
  const row = (d: Doc, version: number, deleted = false): ShopRow => ({ id: d.id, group_id: groupId, kind: d.kind, owner_id: d.owner ?? me,
    shared: !d.private, data: deleted ? {} : d.data, version, deleted });
  const keep = (d: Doc, v: number) => { const x = { ...d, owner: d.owner ?? me, private: !!d.private }; meta[d.id] = { v, h: hash(x) }; out.push(x); };

  for (const id of new Set([...docs.keys(), ...remote.keys(), ...Object.keys(meta)])) {
    const l = docs.get(id), r = remote.get(id), m = meta[id];
    try {
      if (l && !r) {
        if (m && l.owner && l.owner !== me) { delete meta[id]; continue; }   // la otra persona dejó de compartirlo
        await backend.insert(row(l, 1)); keep(l, 1);
      } else if (l && r) {
        if (r.deleted) {
          if (!m && await backend.update(row(l, r.version + 1), r.version)) keep(l, r.version + 1);
          else delete meta[id];
        } else if (m && hash(l) === m.h) keep(fromRow(r), r.version);
        else if (hash(l) === hash(fromRow(r))) keep(l, r.version);
        else if (await backend.update(row({ ...l, owner: r.owner_id, private: r.owner_id === me ? l.private : !r.shared }, r.version + 1), r.version)) keep(l, r.version + 1);
        else { out.push(l); skipped++; }
      } else if (r) {
        if (r.deleted) delete meta[id];
        else if (m) {                                                        // lo borré en este teléfono
          if (await backend.update(row(fromRow(r), r.version + 1, true), r.version)) delete meta[id];
          else skipped++;
        } else keep(fromRow(r), r.version);
      } else delete meta[id];
    } catch { if (l) out.push(l); skipped++; }
  }
  return { docs: [...drafts, ...out], meta, skipped };
}
