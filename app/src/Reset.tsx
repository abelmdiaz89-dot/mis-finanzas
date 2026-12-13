// Restablecer todo: pide contraseña y una segunda confirmación.
import { useEffect, useState } from 'react';
import { resetAll, supabase } from './cloud';
import { PREVIEW } from './env';
import { Confirm, Field, Sheet } from './ui';

export function Reset() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open && !PREVIEW) void supabase()?.auth.getSession().then(r => setEmail(r.data.session?.user.email ?? '')); }, [open]);
  const run = async () => {
    setBusy(true); setMsg('Borrando…');
    try { setMsg(await resetAll(password)); setPassword(''); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  return <>
    <button className="danger" onClick={() => { setOpen(true); setMsg(''); setPassword(''); }}>Restablecer todo</button>
    {open && <Sheet title="Restablecer todo" onClose={() => setOpen(false)}>
      <p>Deja en cero tus movimientos, chat, plata del mes, objetivos, presupuestos, tarjetas, préstamos y gastos fijos{email ? ', en este teléfono y en tu cuenta' : ''}.</p>
      <p className="muted">No toca lo de la otra persona, las categorías, tu cuenta ni las claves. Lo tuyo que era compartido desaparece también en su teléfono. Antes conviene guardar una copia de seguridad.</p>
      {email && <p className="muted">Los movimientos se pueden recuperar uno por uno en Movimientos &gt; Ver eliminados. Lo demás no.</p>}
      <form onSubmit={e => e.preventDefault()}>
        <Field label={email ? `Contraseña de tu cuenta (${email})` : 'Escribí BORRAR para confirmar'}>
          <input type={email ? 'password' : 'text'} autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        {!busy && password && <Confirm label="Borrar todo lo mío" onYes={() => void run()} />}
      </form>
      <p role="status">{msg}</p>
    </Sheet>}
  </>;
}
