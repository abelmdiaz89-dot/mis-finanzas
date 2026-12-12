import { useCallback, useEffect, useState } from 'react';
import { account, getConfig, isSecretKey, recovering, saveConfig, signOut, supabase, syncNow, type Account } from './cloud';
import { PREVIEW } from './env';
import { Confirm, Field } from './ui';

export function AccountSettings() {
  const [cfg, setCfg] = useState(() => getConfig());
  const [acc, setAcc] = useState<Account | null>(null);
  const [f, setF] = useState({ name: '', email: '', password: '', code: '', group: 'Casa' });
  const [msg, setMsg] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const refresh = useCallback(async () => { try { setAcc(await account()); } catch (e) { setMsg((e as Error).message); } }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const run = (job: () => Promise<string | void>) => async () => {
    setMsg('Un momento…');
    try { const out = await job(); await refresh(); setMsg(out || ''); } catch (e) { setMsg((e as Error).message); }
  };
  const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

  if (PREVIEW) return <details><summary>Cuenta y sincronización</summary>
    <p className="muted">La vista de prueba no puede conectarse a un servidor. Las cuentas, la sincronización y los candados funcionan en la versión publicada o instalada.</p></details>;
  const db = supabase();

  return <details open={!acc?.groupId}><summary>Cuenta y sincronización</summary>
    {!acc && <details><summary>Servidor (ya configurado)</summary>
      <Field label="URL del proyecto Supabase"><input value={cfg.url} onChange={e => setCfg({ ...cfg, url: e.target.value.trim() })} placeholder="https://xxxx.supabase.co" /></Field>
      <Field label="Clave pública (anon / publishable)"><input value={cfg.key} onChange={e => setCfg({ ...cfg, key: e.target.value.trim() })} /></Field>
      <button onClick={run(async () => {
        if (!/^https:\/\//.test(cfg.url) || !cfg.key) throw new Error('Completá la URL (https) y la clave.');
        if (isSecretKey(cfg.key)) throw new Error('Esa es la clave SECRETA. No la uses en la app: con ella se saltean los candados. Usá la anon.');
        saveConfig(cfg); return 'Servidor guardado.';
      })}>Guardar servidor</button>
    </details>}
    {db && !acc && <div className="card">
      <Field label="Tu nombre (solo para crear cuenta)"><input value={f.name} onChange={set('name')} /></Field>
      <Field label="Correo"><input type="email" value={f.email} onChange={set('email')} /></Field>
      <Field label="Contraseña"><input type="password" value={f.password} onChange={set('password')} /></Field>
      <button className="primary" onClick={run(async () => { fail((await db.auth.signInWithPassword({ email: f.email, password: f.password })).error); await syncNow(); })}>Entrar</button>
      <button onClick={run(async () => {
        if (f.password.length < 8) throw new Error('La contraseña necesita al menos 8 caracteres.');
        const r = await db.auth.signUp({ email: f.email, password: f.password, options: { data: { name: f.name }, emailRedirectTo: location.href } });
        fail(r.error); return r.data.session ? 'Cuenta creada.' : 'Te mandé un correo para confirmar la cuenta. Después tocá Entrar.';
      })}>Crear cuenta</button>
      <button onClick={run(async () => { fail((await db.auth.resetPasswordForEmail(f.email, { redirectTo: location.href })).error); return 'Revisá tu correo para cambiar la contraseña.'; })}>Olvidé la contraseña</button>
    </div>}
    {db && acc && <>
      <p>Entraste como <b>{acc.email}</b></p>
      {recovering && <><Field label="Contraseña nueva"><input type="password" value={f.password} onChange={set('password')} /></Field>
        <button onClick={run(async () => { fail((await db.auth.updateUser({ password: f.password })).error); return 'Contraseña cambiada.'; })}>Guardar contraseña</button></>}
      {!acc.groupId && <div className="card">
        <p>Uno crea el grupo y le pasa un código al otro.</p>
        <Field label="Nombre del grupo"><input value={f.group} onChange={set('group')} /></Field>
        <button onClick={run(async () => { fail((await db.rpc('create_group', { p_name: f.group })).error); await syncNow(); return 'Grupo creado.'; })}>Crear grupo</button>
        <Field label="Código de invitación"><input value={f.code} onChange={set('code')} /></Field>
        <button onClick={run(async () => {
          const r = await db.rpc('join_group', { p_code: f.code }); fail(r.error);
          localStorage.setItem('finanzas-group', r.data as string); await syncNow(); return 'Ya estás en el grupo.';
        })}>Unirme</button>
      </div>}
      {acc.groupId && <>
        <p>Grupo: {acc.members.map(m => m.name).join(', ')}</p>
        <label className="row"><input type="checkbox" className="check-box" checked={acc.members.find(m => m.id === acc.userId)?.shareIncome ?? false}
          onChange={e => void run(async () => { fail((await db.from('group_members').update({ share_income: e.target.checked }).eq('group_id', acc.groupId).eq('user_id', acc.userId)).error); })()} />
          Compartir el total de mis ingresos</label>
        <div className="row wrap">
          <button onClick={run(syncNow)}>Sincronizar ahora</button>
          <button onClick={run(async () => { const r = await db.rpc('create_invite', { p_group: acc.groupId }); fail(r.error); return `Código: ${r.data} (vale 48 horas, un solo uso)`; })}>Invitar</button>
          <Confirm label="Cerrar sesión" onYes={() => void run(signOut)()} />
        </div>
      </>}
    </>}
    <p role="status">{msg}</p>
  </details>;
}
