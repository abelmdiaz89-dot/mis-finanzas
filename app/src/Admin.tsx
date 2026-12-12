// Panel de administración del grupo. No muestra movimientos ajenos: eso lo deciden los candados.
import { useCallback, useEffect, useState } from 'react';
import { account, supabase, type Account } from './cloud';
import { Group } from './Group';
import { PREVIEW } from './env';
import { Confirm, Field } from './ui';

export function Admin({ onBack, categories }: { onBack: () => void; categories: React.ReactNode }) {
  const [acc, setAcc] = useState<Account | null>(null);
  const [msg, setMsg] = useState('');
  const [name, setName] = useState('');
  const load = useCallback(async () => {
    try { const a = await account(); setAcc(a); setName(a?.groupName ?? ''); } catch (e) { setMsg((e as Error).message); }
  }, []);
  useEffect(() => { if (!PREVIEW) void load(); }, [load]);
  const owner = acc?.members.find(m => m.id === acc.userId)?.role === 'owner';
  const act = async (job: () => PromiseLike<{ error: { message: string } | null; data?: unknown }>, done: (data: unknown) => string) => {
    const r = await job();
    setMsg(r.error ? r.error.message : done(r.data));
    await load();
  };

  return <div className="page">
    <div className="row"><button className="icon-btn" onClick={onBack} aria-label="Volver">‹ Volver</button></div>
    <h3>Panel de administración</h3>
    {!acc?.groupId && <p className="muted">{PREVIEW ? 'Los usuarios y el grupo se administran en la versión publicada o instalada; la vista de prueba no se conecta.'
      : 'Primero creá la cuenta y el grupo en Configuración > Cuenta y sincronización.'}</p>}
    {acc?.groupId && <>
      <section><h3>Grupo</h3>
        <Field label="Nombre"><input value={name} disabled={!owner} onChange={e => setName(e.target.value)} /></Field>
        {owner && <button onClick={() => void act(() => supabase()!.from('groups').update({ name: name.trim() }).eq('id', acc.groupId!), () => 'Nombre guardado.')}>Guardar nombre</button>}
        {!owner && <p className="muted">Solo quien creó el grupo puede cambiarlo.</p>}
      </section>
      <section><h3>Usuarios</h3>
        {acc.members.map(m => <div key={m.id} className="lockline">
          <span><b>{m.name}</b><small>{m.role === 'owner' ? 'Administrador' : 'Integrante'}{m.shareIncome ? ' · comparte ingresos' : ''}</small></span>
          {owner && m.id !== acc.userId && <Confirm label="Quitar" onYes={() => void act(
            () => supabase()!.from('group_members').delete().eq('group_id', acc.groupId!).eq('user_id', m.id), () => 'Usuario quitado. Los candados volvieron a cerrarse.')} />}
        </div>)}
        {owner && <button onClick={() => void act(() => supabase()!.rpc('create_invite', { p_group: acc.groupId }), code => `Código de invitación: ${code} (48 horas, un solo uso)`)}>Invitar usuario</button>}
      </section>
      <h3>Estadísticas del mes</h3>
      <Group period="month" />
    </>}
    <p role="status">{msg}</p>
    <h3>Categorías</h3>
    {categories}
  </div>;
}
