// Dos dispositivos contra PostgreSQL real con las políticas activas. Lo ejecuta supabase/tests/run.sh.
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { defaultCategories } from '../../core/categories';
import { sync, type Backend, type SyncState } from '../../core/sync';
import type { Tx } from '../../core/types';

const host = process.env.SYNC_PGHOST;
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222';

describe.skipIf(!host)('sincronización entre dos personas', () => {
  pg.types.setTypeParser(1082, v => v);
  const open: pg.Client[] = [];
  const admin = async () => { const c = new pg.Client({ host, port: 54329, user: 'postgres', database: 'sinc' }); await c.connect(); open.push(c); return c; };
  afterAll(async () => { for (const c of open) await c.end(); });
  const as = async (user: string) => {
    const c = await admin();
    await c.query(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false)`);
    return c;
  };
  const insert = (c: pg.Client, table: string, row: object, tail = '') => c.query(
    `insert into public.${table} (${Object.keys(row)}) values (${Object.keys(row).map((_, i) => `$${i + 1}`)}) ${tail}`, Object.values(row));
  const set = async (c: pg.Client, table: string, change: object, where: object) => {
    const keys = Object.keys(change), w = Object.keys(where);
    const r = await c.query(`update public.${table} set ${keys.map((k, i) => `${k} = $${i + 1}`)} where ${w.map((k, i) => `${k} = $${keys.length + i + 1}`).join(' and ')}`,
      [...Object.values(change), ...Object.values(where)]);
    return (r.rowCount ?? 0) > 0;
  };
  const backend = (c: pg.Client): Backend => ({
    categories: async g => (await c.query('select * from public.categories where group_id = $1', [g])).rows,
    insertCategories: async rows => { for (const r of rows) await insert(c, 'categories', r, 'on conflict (id) do nothing'); },
    updateCategory: async (id, change) => { await set(c, 'categories', change, { id }); },
    transactions: async g => (await c.query('select * from public.transactions where group_id = $1', [g])).rows
      .map(r => ({ ...r, created_at: r.created_at.toISOString(), updated_at: r.updated_at.toISOString(), deleted_at: r.deleted_at?.toISOString() ?? null })),
    insertTx: async row => { await insert(c, 'transactions', row); },
    updateTx: async (row, version) => {
      const { id, group_id: _g, user_id: _u, created_at: _c, ...change } = row;
      return set(c, 'transactions', change, { id, version });
    },
  });
  const tx = (id: string, p: Partial<Tx>): Tx => ({
    id, kind: 'expense', amountMinor: 100, currency: 'ARS', fxRate: null, categoryId: 'alim', subcategoryId: 'super', description: 'x',
    date: '2026-12-10', payment: null, status: 'done', installments: null, goalId: null,
    createdAt: '2026-12-10T10:00:00.000Z', updatedAt: '2026-12-10T10:00:00.000Z', version: 1, deletedAt: null, ...p,
  });

  it('cada uno sube lo suyo, el candado decide qué se baja y los cambios viajan', async () => {
    const root = await admin();
    await root.query(`insert into auth.users values ('${A}'), ('${B}'); insert into public.profiles values ('${A}','Ana'), ('${B}','Beto')`);
    const ca = await as(A), cb = await as(B);
    const g: string = (await ca.query("select public.create_group('Casa') g")).rows[0].g;
    const code = (await ca.query('select public.create_invite($1) c', [g])).rows[0].c;
    await cb.query('select public.join_group($1)', [code]);
    const fresh = (userId: string): SyncState => ({ userId, groupId: g, meta: {}, names: {}, last: null });
    const cats = defaultCategories();

    let a = await sync(backend(ca), { categories: cats, txs: [tx('aaaaaaaa-0000-4000-8000-000000000001', {})] }, fresh(A));
    let b = await sync(backend(cb), { categories: cats, txs: [tx('bbbbbbbb-0000-4000-8000-000000000001', { amountMinor: 700 })] }, fresh(B));
    expect([a.skipped, b.skipped, b.shared.length, b.categories.length]).toEqual([0, 0, 0, cats.length]);

    // ambos abren Alimentación
    const food = (await ca.query("select id from public.categories where name = 'Alimentación'")).rows[0].id;
    await ca.query('insert into public.unlock_consents values ($1,$2,$3)', [g, food, A]);
    await cb.query('insert into public.unlock_consents values ($1,$2,$3)', [g, food, B]);
    b = await sync(backend(cb), b, b.state);
    expect(b.shared.map(t => [t.amountMinor, t.categoryId])).toEqual([[100, 'alim']]);

    // A cierra: el detalle desaparece del otro dispositivo
    await ca.query('delete from public.unlock_consents where user_id = $1', [A]);
    b = await sync(backend(cb), b, b.state);
    expect(b.shared).toEqual([]);

    // edición en el teléfono, llega a la computadora de la misma persona
    let pc = await sync(backend(ca), { categories: cats, txs: [] }, fresh(A));
    expect(pc.txs).toHaveLength(1);
    a = await sync(backend(ca), { ...a, txs: a.txs.map(t => ({ ...t, amountMinor: 999, version: t.version + 1, updatedAt: new Date().toISOString() })) }, a.state);
    pc = await sync(backend(ca), pc, pc.state);
    expect(pc.txs.map(t => t.amountMinor)).toEqual([999]);
    // sincronizar dos veces no duplica
    pc = await sync(backend(ca), pc, pc.state);
    expect((await ca.query('select count(*)::int n from public.transactions where user_id = $1', [A])).rows[0].n).toBe(1);

    // renombrar y borrar una categoría se propaga
    a = await sync(backend(ca), { ...a, categories: a.categories.filter(c => c.id !== 'peaje').map(c => (c.id === 'super' ? { ...c, name: 'Súper' } : c)) }, a.state);
    b = await sync(backend(cb), b, b.state);
    expect([b.categories.find(c => c.id === 'super')?.name, b.categories.some(c => c.id === 'peaje')]).toEqual(['Súper', false]);
  });
});
