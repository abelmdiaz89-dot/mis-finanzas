// Restablecer todo: pide contraseña y una segunda confirmación.
import { useEffect, useState } from 'react';
import { purgeDeleted, resetAll, supabase } from './cloud';
import { PREVIEW } from './env';
import { Confirm, Field, Sheet } from './ui';

export function Reset() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open && !PREVIEW) void supabase()?.auth.getSession().then(r => setEmail(r.data.session?.user.email ?? '')); }, [open]);
  const [done, setDone] = useState(false);      // ya se restableció: se ofrece borrar los eliminados
  const [purge, setPurge] = useState(false);
  const [again, setAgain] = useState('');
  const [msg2, setMsg2] = useState('');
  const run = async () => {
    setBusy(true); setMsg('Borrando…');
    try { setMsg(await resetAll(password)); setPassword(''); setDone(true); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  const runPurge = async () => {
    setBusy(true); setMsg2('Borrando…');
    try { setMsg2(await purgeDeleted(again)); setAgain(''); setPurge(false); } catch (e) { setMsg2((e as Error).message); }
    setBusy(false);
  };
  return <>
    <button className="danger" onClick={() => { setOpen(true); setMsg(''); setPassword(''); setDone(false); setPurge(false); setAgain(''); setMsg2(''); }}>Restablecer todo</button>
    {open && <Sheet title="Restablecer todo" onClose={() => setOpen(false)}>
      <p>Deja en cero tus movimientos, chat, plata del mes, objetivos, presupuestos, tarjetas, préstamos y gastos fijos, compras y stock{email ? ', en este teléfono y en tu cuenta' : ''}.</p>
      <p className="muted">No toca lo de la otra persona, las categorías, tu cuenta ni las claves. Lo tuyo que era compartido desaparece también en su teléfono. Antes conviene guardar una copia de seguridad.</p>
      {email && <p className="muted">Los movimientos se pueden recuperar uno por uno en Movimientos &gt; Ver eliminados. Lo demás no.</p>}
      {!done && <form onSubmit={e => e.preventDefault()}>
        <Field label={email ? `Contraseña de tu cuenta (${email})` : 'Escribí BORRAR para confirmar'}>
          <input type={email ? 'password' : 'text'} autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        {!busy && password && <Confirm label="Borrar todo lo mío" onYes={() => void run()} />}
      </form>}
      <p role="status">{msg}</p>
      {done && email && <form onSubmit={e => e.preventDefault()}>
        <label className="check-line"><input type="checkbox" checked={purge} disabled={busy} onChange={e => { setPurge(e.target.checked); setAgain(''); }} />
          <span>Borrar también los eliminados (para siempre)</span></label>
        {purge && <>
          <p className="error">No se van a poder recuperar de ninguna forma.</p>
          <Field label="Volvé a escribir tu contraseña"><input type="password" autoComplete="off" value={again} onChange={e => setAgain(e.target.value)} /></Field>
          {!busy && again && <Confirm label="Borrar para siempre" onYes={() => void runPurge()} />}
        </>}
        <p role="status">{msg2}</p>
      </form>}
    </Sheet>}
  </>;
}
