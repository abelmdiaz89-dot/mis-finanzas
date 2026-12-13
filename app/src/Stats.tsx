import { cardStatement, cardUsage } from '../../core/agenda';
import { useState } from 'react';
import { active, addMonths, monthEnd, monthStart, pctChange, periods, recommendations, summarize } from '../../core/finance';
import { excelReport, pdfReport } from './reports';
import { peekView } from './nav';
import { Group } from './Group';
import { today, useStore } from './store';
import { catName, money } from './ui';
import type { Filter } from './Moves';

const MONTH = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const compact = (v: number) => new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 }).format(v / 100);

function Donut({ data, total }: { data: { value: number; color: string }[]; total: number }) {
  let acc = 0;
  return <svg viewBox="0 0 42 42" className="donut" role="img" aria-label="Gastos por categoría">
    {data.map((d, i) => {
      const len = (d.value / total) * 100, off = 25 - acc; acc += len;
      return <circle key={i} cx="21" cy="21" r="15.915" fill="none" stroke={d.color} strokeWidth="6"
        strokeDasharray={`${Math.max(len - 0.6, 0.2)} ${100 - Math.max(len - 0.6, 0.2)}`} strokeDashoffset={off} />;
    })}
  </svg>;
}

/** Lo que queda de los ingresos del mes una vez pagadas las tarjetas. */
function CardBalance({ balance }: { balance: number }) {
  const { state } = useStore();
  if (!state.cards.length) return null;
  const debt = state.cards.reduce((a, c) => a + cardUsage(c, state.plans, state.txs).pending, 0);
  const next = state.cards.reduce((a, c) => a + (cardStatement(c, state.plans, state.txs)?.amountMinor ?? 0), 0);
  return <div className="card">
    <b>Tarjetas (este mes)</b>
    <p>Ingresos menos lo ya pagado: <b>{money(balance)}</b></p>
    <p>Próximo resumen: {money(next)} · deuda total: {money(debt)}</p>
    <p>Te quedaría después del resumen: <b>{money(balance - next)}</b></p>
  </div>;
}

export function Stats({ openMoves }: { openMoves: (f: Filter) => void }) {
  const { state } = useStore();
  const now = today();
  const [who, setWho] = useState<'me' | 'group'>(() => (peekView() === 'group' ? 'group' : 'me'));
  const [mode, setMode] = useState<'week' | 'month' | 'custom'>('month');
  const [custom, setCustom] = useState({ from: monthStart(now), to: now });
  const [saved, setSaved] = useState('');
  const [pick, setPick] = useState<number | null>(null);
  const p = periods(now, mode === 'week' ? 'week' : 'month');
  const range = mode === 'custom' ? custom : { from: p.from, to: p.to };
  const s = summarize(state.txs, range.from, range.to);
  const prev = mode === 'custom' ? null : summarize(state.txs, p.prevFrom, p.prevTo);
  const current = mode === 'custom' ? s : summarize(state.txs, p.from, now);

  const cats = [...s.byCategory].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const shown = cats.slice(0, 7).map(([id, v], i) => ({ id: id as string | null, name: catName(state.categories, id) || 'Otros', value: v, color: `var(--s${i + 1})` }));
  const rest = cats.slice(7).reduce((a, [, v]) => a + v, 0);
  if (rest) shown.push({ id: null, name: 'Resto', value: rest, color: 'var(--muted)' });
  const total = shown.reduce((a, c) => a + c.value, 0);

  const months = [5, 4, 3, 2, 1, 0].map(i => {
    const m = addMonths(now, -i);
    return { label: MONTH[+m.slice(5, 7) - 1], full: `${MONTH[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`, ...summarize(state.txs, m, monthEnd(m)) };
  });
  const top = Math.max(1, ...months.map(m => Math.max(m.income, m.expense)));
  const first = active(state.txs).map(t => t.date).sort()[0];
  const before = first ? summarize(state.txs, first, monthEnd(addMonths(now, -6))).balance : 0;
  let run = before;
  const cumulative = months.map(m => (run += m.balance));
  const lo = Math.min(0, ...cumulative), hi = Math.max(1, ...cumulative);
  const y = (v: number) => 90 - ((v - lo) / (hi - lo)) * 80;

  const delta = (a: number, b?: number) => {
    if (b === undefined) return null;
    const c = pctChange(a, b);
    return <small>{c === null ? 'sin período anterior' : `${c >= 0 ? '▲' : '▼'} ${Math.abs(c).toFixed(0)}% vs. anterior`}</small>;
  };
  const tips = recommendations(state.txs, now, id => catName(state.categories, id) || 'Otros');
  const sel = months[pick ?? 5];

  const tabs = <div className="segmented">{([['me', 'Míos'], ['group', 'Nosotros']] as const).map(([k, l]) =>
    <button key={k} className={who === k ? 'on' : ''} onClick={() => setWho(k)}>{l}</button>)}</div>;
  if (who === 'group') return <div className="page">{tabs}
    <div className="segmented">{([['week', 'Semana'], ['month', 'Mes']] as const).map(([k, l]) =>
      <button key={k} className={(mode === 'week') === (k === 'week') ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>
    <Group period={mode === 'week' ? 'week' : 'month'} />
  </div>;

  return <div className="page">
    {tabs}
    <div className="segmented">
      {([['week', 'Semana'], ['month', 'Mes'], ['custom', 'Período']] as const).map(([k, l]) =>
        <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}
    </div>
    {mode === 'custom' && <div className="row">
      <input type="date" aria-label="Desde" value={custom.from} onChange={e => setCustom({ ...custom, from: e.target.value })} />
      <input type="date" aria-label="Hasta" value={custom.to} onChange={e => setCustom({ ...custom, to: e.target.value })} />
    </div>}
    <div className="tiles">
      <div><span>Ingresos</span><strong>{money(s.income)}</strong>{delta(current.income, prev?.income)}</div>
      <div><span>Gastos</span><strong>{money(s.expense)}</strong>{delta(current.expense, prev?.expense)}</div>
      <div><span>Resultado</span><strong>{money(s.balance)}</strong></div>
      <div><span>Apartado como ahorro</span><strong>{money(s.saved)}</strong></div>
    </div>
    <CardBalance balance={summarize(state.txs, monthStart(today()), today()).balance} />
    {s.missingFx > 0 && <p className="error">{s.missingFx} movimiento(s) en moneda extranjera sin cotización no están sumados.</p>}

    <section><h3>Gastos por categoría</h3>
      {!total ? <p className="muted">Todavía no hay gastos en este período.</p> : <>
        <Donut data={shown} total={total} />
        <ul className="legend">{shown.map(c => <li key={c.name}>
          <button disabled={!c.id} onClick={() => openMoves({ category: c.id!, from: range.from, to: range.to })}>
            <i style={{ background: c.color }} /><span>{c.name}</span><em>{((c.value / total) * 100).toFixed(0)}%</em><b>{money(c.value)}</b>
          </button></li>)}</ul>
      </>}
    </section>

    <section><h3>Ingresos y gastos, últimos 6 meses</h3>
      <div className="keys"><span><i style={{ background: 'var(--s1)' }} />Ingresos</span><span><i style={{ background: 'var(--s2)' }} />Gastos</span></div>
      <div className="bars">{months.map((m, i) => <button key={m.full} className={(pick ?? 5) === i ? 'on' : ''} onClick={() => setPick(i)} aria-label={`${m.full}: ingresos ${money(m.income)}, gastos ${money(m.expense)}`}>
        <div><i style={{ height: `${(m.income / top) * 100}%`, background: 'var(--s1)' }} /><i style={{ height: `${(Math.max(0, m.expense) / top) * 100}%`, background: 'var(--s2)' }} /></div>
        <span>{m.label}</span></button>)}</div>
      <p className="muted">{sel.full}: ingresos {money(sel.income)} · gastos {money(sel.expense)}</p>
    </section>

    <section><h3>Resultado acumulado</h3>
      <svg viewBox="0 0 300 100" className="line" role="img" aria-label="Resultado acumulado por mes">
        <line x1="0" x2="300" y1={y(0)} y2={y(0)} stroke="var(--line)" />
        <polyline fill="none" stroke="var(--s1)" strokeWidth="2" points={cumulative.map((v, i) => `${25 + i * 50},${y(v)}`).join(' ')} />
        {cumulative.map((v, i) => <circle key={i} cx={25 + i * 50} cy={y(v)} r="3.5" fill="var(--s1)"><title>{money(v)}</title></circle>)}
      </svg>
      <div className="axis">{months.map((m, i) => <span key={m.full}>{m.label}<br />{compact(cumulative[i])}</span>)}</div>
      <p className="muted">Suma de ingresos menos gastos registrados. No es el saldo de tus cuentas.</p>
    </section>

    <section><h3>Recomendaciones</h3>
      {!tips.length && <p className="muted">Hacen falta más registros para comparar.</p>}
      {tips.map(t => <div key={t.text} className="tip"><p>{t.text}</p><small>Datos: {t.data}</small></div>)}
    </section>
    <section><h3>Informe del período elegido</h3>
      <div className="row wrap">
        <button onClick={() => { setSaved('Armando el PDF…'); void pdfReport({ from: range.from, to: range.to }).then(setSaved, () => setSaved('No se pudo armar el PDF.')); }}>PDF</button>
        <button onClick={() => { setSaved('Armando el Excel…'); void excelReport({ from: range.from, to: range.to }).then(setSaved, () => setSaved('No se pudo armar el Excel.')); }}>Excel</button>
      </div><p role="status">{saved}</p></section>
  </div>;
}
