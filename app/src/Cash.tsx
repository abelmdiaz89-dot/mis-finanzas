import { useState } from 'react';
import { committed } from '../../core/agenda';
import { cashStatus } from '../../core/finance';
import { askPermission } from './notify';
import { PREVIEW } from './env';
import { today, update, useStore } from './store';
import { money, toMinor } from './ui';

export function Cash() {
  const { state } = useStore();
  const [v, setV] = useState('');
  const [msg, setMsg] = useState('');
  const c = cashStatus(state.money, state.txs, today(), committed(state, state.txs, today()));
  return <div className="card">
    <b>Plata de este mes</b>
    {c && <>
      <div className="meter"><i className={c.level >= 3 ? 'a100' : c.level === 2 ? 'a90' : c.level === 1 ? 'a70' : ''} style={{ width: `${Math.max(0, Math.min(100, c.pct))}%` }} /></div>
      <p><strong className="big">{money(Math.abs(c.left))}</strong> {c.left < 0 ? 'de más sobre' : 'quedan de'} {money(c.amount)}</p>
      <p>{money(c.perDayLeft)} por día hasta fin de mes{c.pending ? ` (descontando ${money(c.pending)} pendientes)` : ''}</p>
      {c.runsOutDay && <p className="error">A este ritmo se termina cerca del día {c.runsOutDay}.</p>}
      {c.level === 4 && <p className="error">⚠ Ya no queda plata del mes.</p>}
      {c.carried && <small className="muted">Uso el monto del último mes cargado. Cambialo si este mes es distinto.</small>}
    </>}
    <form className="row" onSubmit={e => {
      e.preventDefault();
      const a = toMinor(v);
      if (!a) return;
      const month = today().slice(0, 7);
      update(s => ({ money: { ...s.money, [month]: a }, alerted: { ...s.alerted, [month]: 0 } }));
      setV('');
    }}>
      <input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} placeholder="Con cuánto contás" aria-label="Plata del mes" />
      <button>Guardar</button>
    </form>
    {!PREVIEW && <button onClick={async () => setMsg((await askPermission()) ? 'Notificaciones activadas.' : 'El teléfono no permitió las notificaciones.')}>Activar notificaciones</button>}
    <small className="muted">Aviso al quedar 50%, 25%, 10% y 0.{PREVIEW ? ' En esta vista de prueba el aviso aparece en pantalla, no como notificación.' : ''}</small>
    <p role="status">{msg}</p>
  </div>;
}
