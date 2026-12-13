// Dos dispositivos contra PostgreSQL real con las políticas activas. Lo ejecuta supabase/tests/run.sh.
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { defaultCategories } from '../../core/categories';
import { syncItems, type ItemBackend, type Items } from '../../core/items';
import { planDues } from '../../core/agenda';
import { syncShop, type Doc, type ShopBackend } from '../../core/shop-sync';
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

    // ---- objetivos, tarjetas y gastos fijos ----
    const items = (c: pg.Client): ItemBackend => ({
      items: async id => (await c.query('select group_id,id,kind,owner_id,shared,data,version,deleted from public.shared_items where group_id = $1', [id])).rows,
      insertItem: async row => { await insert(c, 'shared_items', row); },
      updateItem: async (row, version) => {
        const { id, group_id, owner_id: _o, kind: _k, ...change } = row;
        return set(c, 'shared_items', change, { group_id, id, version });
      },
    });
    const none: Items = { goals: [], budgets: [], cards: [], plans: [], recurring: [] };
    const ids = cats.map(c => c.id);
    const runner = (c: pg.Client, userId: string) => {
      let meta = {};
      return async (local: Items, txs: Tx[] = []) => {
        const r = await syncItems(items(c), local, txs, ids, { userId, groupId: g, meta });
        meta = r.meta; expect(r.skipped).toBe(0); return r.items;
      };
    };
    const sa = runner(ca, A), sb = runner(cb, B);
    const goal = { id: 'meta', name: 'Viaje', targetMinor: 1000, initialMinor: 0, monthlyMinor: null, targetDate: null, priority: 2 };
    const fixed = { id: 'alq1', name: 'Alquiler', amountMinor: 500, categoryId: 'alq', day: 5, since: '2026-12', paid: {} };
    const secret = { id: 'card1', name: 'Regalo', limitMinor: 100, closeDay: 1, dueDay: 10, private: true };
    let ia = await sa({ ...none, goals: [goal], recurring: [fixed], cards: [secret], budgets: [{ categoryId: 'alim', monthlyMinor: 900 }] });
    let ib = await sb(none);
    expect([ib.goals.length, ib.recurring[0].categoryId, ib.budgets[0].categoryId, ib.cards.length]).toEqual([1, 'alq', 'alim', 0]);

    // B paga el alquiler y aporta; A lo ve sin ver el movimiento
    const pay = tx('bbbbbbbb-0000-4000-8000-000000000002', {});
    const save = tx('bbbbbbbb-0000-4000-8000-000000000003', { kind: 'saving', goalId: 'meta', amountMinor: 300 });
    ib = await sb({ ...ib, recurring: [{ ...ib.recurring[0], paid: { '2026-12': pay.id } }] }, [pay, save]);
    ia = await sa(ia);
    expect(ia.recurring[0].paid['2026-12']).toBe(pay.id);
    expect(ia.goals[0].othersMinor).toBe(300);
    // los dos aportan: no se pisan
    const mineSave = tx('aaaaaaaa-0000-4000-8000-000000000009', { kind: 'saving', goalId: 'meta', amountMinor: 50 });
    ia = await sa(ia, [mineSave]);
    ib = await sb(ib, [pay, save]);
    expect([ib.goals[0].othersMinor, ia.goals[0].othersMinor]).toEqual([50, 300]);
    // B borra su pago: vuelve a pendiente en el teléfono de A
    const gone = { ...pay, deletedAt: '2026-12-11T00:00:00.000Z' };
    ib = await sb(ib, [gone, save]);
    ia = await sa(ia, [mineSave]);
    expect(ia.recurring[0].paid['2026-12']).toBe(`!${pay.id}`);
    expect(planDues({ id: 'x', type: 'loan', cardId: null, name: 'x', categoryId: 'x', installmentMinor: 1, count: 1, firstDue: '2026-12-01', principalMinor: 1, paid: { 0: `!${pay.id}` }, skipped: 0 }, [])[0].paid).toBe(false);

    // dejar de compartir y borrar
    ia = await sa({ ...ia, goals: [{ ...ia.goals[0], private: true }], recurring: [] }, [mineSave]);
    ib = await sb(ib, [gone, save]);
    expect([ib.goals.length, ib.recurring.length]).toEqual([0, 0]);
    expect(ia.goals).toHaveLength(1);
    // la otra persona no puede leer lo "solo mío" ni hacerlo compartido
    expect((await cb.query("select count(*)::int n from public.shared_items where not shared")).rows[0].n).toBe(0);
    expect((await cb.query("update public.shared_items set shared = true, version = version + 1 where id = 'card1'")).rowCount).toBe(0);
  });

  it('borrado definitivo: solo lo propio ya eliminado, y otro equipo no lo vuelve a subir', async () => {
    const root = await admin();
    const ca = await as(A), cb = await as(B);
    const g: string = (await ca.query("select public.create_group('Purga') g")).rows[0].g;
    const code = (await ca.query('select public.create_invite($1) c', [g])).rows[0].c;
    await cb.query('select public.join_group($1)', [code]);
    const cats = defaultCategories(), dead = 'aaaaaaaa-0000-4000-8000-000000000009', alive = 'aaaaaaaa-0000-4000-8000-00000000000a';
    const backendP = (c: pg.Client): Backend => ({ ...backend(c), purged: async () => (await c.query('select id from public.purged_txs')).rows.map(r => r.id) });
    const local = [tx(dead, { deletedAt: '2026-12-11T10:00:00.000Z', description: 'secreto' }), tx(alive, {})];
    const first = await sync(backendP(ca), { categories: cats, txs: local }, { userId: A, groupId: g, meta: {}, names: {}, last: null });
    await sync(backendP(cb), { categories: cats, txs: [tx('bbbbbbbb-0000-4000-8000-000000000009', { deletedAt: '2026-12-11T10:00:00.000Z' })] }, { userId: B, groupId: g, meta: {}, names: {}, last: null });

    expect((await ca.query('select public.purge_deleted() n')).rows[0].n).toBeGreaterThanOrEqual(1);
    const left = (await root.query('select id from public.transactions where group_id = $1 order by id', [g])).rows.map(r => r.id);
    expect(left).toEqual([alive, 'bbbbbbbb-0000-4000-8000-000000000009']);        // lo de la otra persona no se toca
    expect((await root.query('select 1 from public.audit_log where tx_id = $1', [dead])).rowCount).toBe(0);
    expect((await cb.query('select 1 from public.purged_txs where id = $1', [dead])).rowCount).toBe(0);
    await expect(insert(ca, 'purged_txs', { id: alive, user_id: A })).rejects.toThrow();
    // otro equipo que todavía lo tenía
    const second = await sync(backendP(ca), { categories: first.categories, txs: local }, first.state);
    expect(second.txs.map(t => t.id)).toEqual([alive]);
    expect((await root.query('select 1 from public.transactions where id = $1', [dead])).rowCount).toBe(0);
  });

  it('compras: el detalle es privado, el total y la despensa se comparten, sin duplicados', async () => {
    const ca = await as(A), cb = await as(B);
    const g: string = (await ca.query("select public.create_group('Compras') g")).rows[0].g;
    const code = (await ca.query('select public.create_invite($1) c', [g])).rows[0].c;
    await cb.query('select public.join_group($1)', [code]);
    const shop = (c: pg.Client): ShopBackend => ({
      rows: async id => (await c.query('select group_id,id,kind,owner_id,shared,data,version,deleted from public.shop_items where group_id = $1', [id])).rows,
      insert: async row => { await insert(c, 'shop_items', row); },
      update: async (row, version) => {
        const { id, group_id, owner_id: _o, kind: _k, ...change } = row;
        return set(c, 'shop_items', change, { group_id, id, version });
      },
    });
    const runner = (c: pg.Client, me: string) => {
      let meta = {};
      return async (local: Doc[]) => { const r = await syncShop(shop(c), local, meta, me, g); meta = r.meta; expect(r.skipped).toBe(0); return r.docs; };
    };
    const sa = runner(ca, A), sb = runner(cb, B);
    const mine: Doc[] = [
      { id: 'p1', kind: 'purchase', private: true, data: { store: 'Makro', items: [{ name: 'Regalo', totalMinor: 100 }] } },
      { id: 'sum:p1', kind: 'summary', private: false, data: { store: 'Makro', totalMinor: 100 } },
      { id: 'ev:p1:a', kind: 'event', private: false, data: { key: 'yerba', qty: 4 } },
      { id: 'd1', kind: 'draft', private: true, data: {} },
    ];
    let a = await sa(mine), b = await sb([]);
    expect(b.map(d => d.id).sort()).toEqual(['ev:p1:a', 'sum:p1']);                      // ni el detalle ni el borrador
    expect((await cb.query("select count(*)::int n from public.shop_items where kind = 'purchase'")).rows[0].n).toBe(0);
    expect((await cb.query("update public.shop_items set shared = true, version = version + 1 where id = 'p1'")).rowCount).toBe(0);
    expect((await cb.query('delete from public.shop_items').then(() => 'borró', () => 'sin permiso'))).toBe('sin permiso');
    await expect(insert(cb, 'shop_items', { group_id: g, id: 'falso', kind: 'summary', owner_id: A, shared: true, data: {} })).rejects.toThrow();
    // sincronizar de nuevo no duplica nada
    a = await sa(a); b = await sb(b); a = await sa(a);
    expect((await ca.query('select count(*)::int n from public.shop_items where group_id = $1', [g])).rows[0].n).toBe(3);
    // B consume y A lo ve; A comparte el detalle y luego lo vuelve a ocultar
    b = await sb([...b, { id: 'ev:b1', kind: 'event', private: false, data: { key: 'yerba', qty: 1, type: 'consumo' } }]);
    a = await sa(a.map(d => (d.id === 'p1' ? { ...d, private: false } : d)));
    b = await sb(b);
    expect([a.some(d => d.id === 'ev:b1'), b.some(d => d.id === 'p1')]).toEqual([true, true]);
    // aunque la vea, B no puede cambiar la compra ni el total de A
    expect((await cb.query("update public.shop_items set data = '{}', version = version + 1 where id in ('p1','sum:p1')")).rowCount).toBe(0);
    a = await sa(a.map(d => (d.id === 'p1' ? { ...d, private: true } : d)));
    b = await sb(b);
    expect(b.some(d => d.id === 'p1')).toBe(false);
    // A borra la compra: su total y sus productos desaparecen en el otro teléfono y no quedan datos en la base
    a = await sa(a.filter(d => d.id !== 'sum:p1' && d.id !== 'ev:p1:a'));
    b = await sb(b);
    expect(b.map(d => d.id)).toEqual(['ev:b1']);
    expect((await ca.query("select data from public.shop_items where group_id = $1 and id = 'sum:p1'", [g])).rows[0].data).toEqual({});
    expect(a.some(d => d.kind === 'draft')).toBe(true);
  });
});
