import { useCallback, useEffect, useState } from 'react';
import { account, supabase, syncNow, type Account } from './cloud';
import { PREVIEW } from './env';
import { ShopPrivacy } from './ShopPrivacy';
import { today, useStore } from './store';
import { catName, money, shortDate } from './ui';
import { uuidFor } from '../../core/sync';

interface Total { dimension: 'category' | 'user'; key: string; kind: string; total_base: number; missing_fx: number }
interface Data { acc: Account; totals: Total[]; consents: { category_id: string; user_id: string }[]; names: Map<string, string> }

export function Group({ period }: { period: 'week' | 'month' }) {
  const { state } = useStore();
  const [data, setData] = useState<Data | null>(null);
  const [msg, setMsg] = useState('Cargando…');
  const tops = state.categories.filter(c => !c.parentId);

  const load = useCallback(async () => {
    if (PREVIEW) return setMsg('Los totales compartidos y los candados necesitan la versión publicada o instalada, con las dos cuentas conectadas. La vista de prueba no puede conectarse.');
    try {
      const db = supabase(), acc = await account();
      if (!db || !acc?.groupId) return setMsg('Para ver lo compartido, creá la cuenta y el grupo en Configuración.');
      await syncNow();
      const t = await db.rpc('group_totals', { p_group: acc.groupId, p_period: period, p_anchor: today() });
      const u = await db.from('unlock_consents').select('category_id, user_id').eq('group_id', acc.groupId);
      if (t.error || u.error) throw new Error((t.error ?? u.error)!.message);
      const names = new Map<string, string>();
      for (const c of tops) names.set(await uuidFor(acc.groupId, c.id), c.name);
      setData({ acc, totals: t.data as Total[], consents: u.data, names });
      setMsg('');
    } catch (e) { setMsg(`No pude actualizar: ${(e as Error).message}`); }
  }, [period, state.categories.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);

  if (!data) return <><p className="muted">{msg}</p><ShopPrivacy /></>;
  const { acc, totals, consents, names } = data;
  const net = (dim: 'category' | 'user', key: string) => totals.filter(t => t.dimension === dim && t.key === key)
    .reduce((a, t) => a + (t.kind === 'expense' ? Number(t.total_base) : t.kind === 'refund' ? -Number(t.total_base) : 0), 0);
  const income = totals.filter(t => t.dimension === 'user' && t.kind === 'income').reduce((a, t) => a + Number(t.total_base), 0);
  const missing = totals.filter(t => t.dimension === 'user').reduce((a, t) => a + Number(t.missing_fx), 0);

  const toggle = async (category: string, mine: boolean) => {
    const db = supabase()!;
    const q = mine
      ? db.from('unlock_consents').delete().eq('group_id', acc.groupId).eq('category_id', category).eq('user_id', acc.userId)
      : db.from('unlock_consents').insert({ group_id: acc.groupId, category_id: category, user_id: acc.userId });
    const { error } = await q;
    if (error) return setMsg(error.message);
    await syncNow().catch(() => {});
    await load();
  };

  return <>
    {msg && <p className="error">{msg}</p>}
    <section><h3>Gastos del grupo {period === 'week' ? 'esta semana' : 'este mes'}</h3>
      {acc.members.map(m => <p key={m.id} className="row between"><span>{m.name}</span><b>{money(net('user', m.id))}</b></p>)}
      <p className="row between"><span>Total</span><b>{money(acc.members.reduce((a, m) => a + net('user', m.id), 0))}</b></p>
      <p className="muted">Ingresos compartidos: {money(income)}</p>
      {missing > 0 && <p className="error">{missing} movimiento(s) sin cotización no están sumados.</p>}
    </section>
    <section><h3>Rubros y candados</h3>
      <p className="muted">El detalle se abre solo si todos aceptan. Cualquiera puede volver a cerrarlo.</p>
      {[...names].map(([id, name]) => {
        const who = consents.filter(c => c.category_id === id).map(c => c.user_id);
        const mine = who.includes(acc.userId);
        const open = acc.members.length >= 2 && acc.members.every(m => who.includes(m.id));
        const label = open ? 'Abierto' : mine ? 'Esperando al otro' : who.length ? 'Te piden abrirlo' : 'Cerrado';
        return <div key={id} className="lockline">
          <span aria-hidden>{open ? '🔓' : '🔒'}</span>
          <span><b>{name}</b><small>{label}</small></span>
          <em>{money(net('category', id))}</em>
          <button className="chip" disabled={acc.members.length < 2} onClick={() => void toggle(id, mine)}>
            {open ? 'Cerrar' : mine ? 'Cancelar' : who.length ? 'Aceptar' : 'Pedir'}</button>
        </div>;
      })}
      {acc.members.length < 2 && <p className="muted">Invitá a la otra persona para usar los candados.</p>}
    </section>
    <ShopPrivacy />
    {state.shared.length > 0 && <section><h3>Detalle abierto del otro</h3>
      <ul className="list">{[...state.shared].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 100).map(t => <li key={t.id} className="row between">
        <span>{t.description || catName(state.categories, t.subcategoryId)}<br /><small className="muted">{shortDate(t.date)} · {acc.members.length === 2 ? acc.members.find(m => m.id !== acc.userId)?.name : 'otra persona'} · {catName(state.categories, t.categoryId)}</small></span>
        <b>{money(t.amountMinor, t.currency)}</b></li>)}</ul>
    </section>}
  </>;
}
