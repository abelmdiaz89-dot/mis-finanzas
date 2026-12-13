import { cardStatement, cardUsage } from '../../core/agenda';
import { useState } from 'react';
import { addMonths, chartBuckets, monthBucket, monthEnd, monthStart, pctChange, periods, recommendations, summarize, type Bucket } from '../../core/finance';
import { excelReport, pdfReport } from './reports';
import { peekView } from './nav';
import { Group } from './Group';
import { ShopGroup, ShopStats } from './ShopStats';
import { today, useStore } from './store';
import { catName, money } from './ui';
import type { Filter } from './Moves';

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

/** Barras de ingresos y gastos; se toca una para ver sus números. */
function Bars({ title, list }: { title: string; list: Bucket[] }) {
  const { state } = useStore();
  const [pick, setPick] = useState<number | null>(null);
  const data = list.map(b => ({ ...b, ...summarize(state.txs, b.from, b.to) }));
  const top = Math.max(1, ...data.map(m => Math.max(m.income, m.expense)));
  const current = data.findIndex(b => b.from <= today() && today() <= b.to);
  const on = pick !== null && pick < data.length ? pick : current >= 0 ? current : data.length - 1;
  const sel = data[on];
  return <section><h3>{title}</h3>
    <div className="keys"><span><i style={{ background: 'var(--s1)' }} />Ingresos</span><span><i style={{ background: 'var(--s2)' }} />Gastos</span></div>
    <div className="bars">{data.map((m, i) => <button key={m.from} className={on === i ? 'on' : ''} onClick={() => setPick(i)} aria-label={`${m.full}: ingresos ${money(m.income)}, gastos ${money(m.expense)}`}>
      <div><i style={{ height: `${(m.income / top) * 100}%`, background: 'var(--s1)' }} /><i style={{ height: `${(Math.max(0, m.expense) / top) * 100}%`, background: 'var(--s2)' }} /></div>
      <span>{m.label}</span></button>)}</div>
    {sel && <p className="muted">{sel.full}: ingresos {money(sel.income)} · gastos {money(sel.expense)}</p>}
  </section>;
}

export function Stats({ openMoves, openPrices }: { openMoves: (f: Filter) => void; openPrices: () => void }) {
  const { state } = useStore();
  const now = today();
  const [who, setWho] = useState<'me' | 'group'>(() => (peekView() === 'group' ? 'group' : 'me'));
  const [mode, setMode] = useState<'week' | 'month' | 'custom'>('month');
  const [custom, setCustom] = useState({ from: monthStart(now), to: now });
  const [saved, setSaved] = useState('');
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

  const chart = chartBuckets(mode, range.from, range.to);
  const months = [5, 4, 3, 2, 1, 0].map(i => monthBucket(addMonths(now, -i)));
  // La línea llega hasta hoy: los días que faltan no se dibujan.
  let run = 0;
  const line = chart.list.filter(b => b.from <= now).map(b => (run += summarize(state.txs, b.from, b.to).balance));
  const lo = Math.min(0, ...line), hi = Math.max(1, ...line);
  const y = (v: number) => 90 - ((v - lo) / (hi - lo)) * 80;
  const x = (i: number) => (i + 0.5) * (300 / chart.list.length);
  const span = mode === 'week' ? 'la semana' : mode === 'month' ? 'el mes' : 'el período';
  const date = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

  const delta = (a: number, b?: number) => {
    if (b === undefined) return null;
    const c = pctChange(a, b);
    return <small>{c === null ? 'sin período anterior' : `${c >= 0 ? '▲' : '▼'} ${Math.abs(c).toFixed(0)}% vs. anterior`}</small>;
  };
  const tips = recommendations(state.txs, now, id => catName(state.categories, id) || 'Otros');

  const tabs = <div className="segmented">{([['me', 'Míos'], ['group', 'Nosotros']] as const).map(([k, l]) =>
    <button key={k} className={who === k ? 'on' : ''} onClick={() => setWho(k)}>{l}</button>)}</div>;
  if (who === 'group') return <div className="page">{tabs}
    <div className="segmented">{([['week', 'Semana'], ['month', 'Mes']] as const).map(([k, l]) =>
      <button key={k} className={(mode === 'week') === (k === 'week') ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>
    <Group period={mode === 'week' ? 'week' : 'month'} />
    <ShopGroup from={periods(now, mode === 'week' ? 'week' : 'month').from} to={periods(now, mode === 'week' ? 'week' : 'month').to} />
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
    {mode !== 'custom' && <p className="muted">{mode === 'week' ? 'Esta semana' : 'Este mes'}: del {date(range.from)} al {date(range.to)}</p>}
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

    {chart.list.length > 0 && <Bars key={`${mode}${range.from}${range.to}`} title={`Ingresos y gastos, ${chart.unit} por ${chart.unit}`} list={chart.list} />}
    {mode === 'month' && <Bars title="Comparación: últimos 6 meses" list={months} />}

    {line.length > 0 && <section><h3>Resultado acumulado en {span}</h3>
      <svg viewBox="0 0 300 100" className="line" role="img" aria-label={`Resultado acumulado en ${span}`}>
        <line x1="0" x2="300" y1={y(0)} y2={y(0)} stroke="var(--line)" />
        <polyline fill="none" stroke="var(--s1)" strokeWidth="2" points={line.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
        {line.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill="var(--s1)"><title>{money(v)}</title></circle>)}
      </svg>
      <div className="axis">{chart.list.map((b, i) => <span key={b.from}>{b.label}{chart.list.length <= 7 && i < line.length && <><br />{compact(line[i])}</>}</span>)}</div>
      <p className="muted">Ingresos menos gastos anotados, sumados: {money(run)}. No es el saldo de tus cuentas.</p>
    </section>}

    <ShopStats from={range.from} to={range.to} prevFrom={mode === 'custom' ? undefined : p.prevFrom} prevTo={mode === 'custom' ? undefined : p.prevTo} onPrices={openPrices} />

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
