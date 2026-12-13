// Sección "Compras del súper" dentro de Estadísticas.
import { byCategory, fmtQty, productKey, purchaseTotal, type Purchase } from '../../core/shop';
import { pctChange } from '../../core/finance';
import * as ss from './shop-store';
import { useStore } from './store';
import { money } from './ui';

const group = (list: [string, number][]) => {
  const out = new Map<string, number>();
  for (const [k, v] of list) out.set(k, (out.get(k) ?? 0) + v);
  return [...out].sort((a, b) => b[1] - a[1]);
};
function Rows({ title, list }: { title: string; list: [string, number][] }) {
  list = list.filter(x => x[1]);
  const top = Math.max(1, ...list.map(x => x[1]));
  if (!list.length) return null;
  return <><h3>{title}</h3>{list.map(([name, v]) => <div key={name} className="hbar">
    <div className="row between"><span>{name}</span><b>{money(v)}</b></div><div className="meter"><i style={{ width: `${(v / top) * 100}%` }} /></div></div>)}</>;
}

/** Lo que gastaron los dos, por comercio y rubro, sin detalle de productos. */
export function ShopGroup({ from, to }: { from: string; to: string }) {
  const { state } = useStore();
  const list = ss.summaries(state).filter(s => s.date >= from && s.date <= to);
  if (!list.length) return null;
  return <section><h3>Compras de los dos: {money(list.reduce((a, s) => a + s.totalMinor, 0))}</h3>
    <Rows title="Por comercio" list={group(list.map(s => [s.store, s.totalMinor]))} />
    <Rows title="Por rubro" list={group(list.flatMap(s => Object.entries(s.cats)))} />
    <p className="muted">Suma lo que cada uno comparte. No muestra productos ni precios del otro.</p>
  </section>;
}

export function ShopStats({ from, to, prevFrom, prevTo, onPrices }: { from: string; to: string; prevFrom?: string; prevTo?: string; onPrices: () => void }) {
  const { state } = useStore();
  const mine = ss.myPurchases(state).map(d => d.data as Purchase).filter(p => !p.deletedAt);
  if (!mine.length && !ss.events(state).length) return null;
  const inside = (a: string, b: string) => mine.filter(p => p.date >= a && p.date <= b);
  const list = inside(from, to);
  const total = list.reduce((a, p) => a + purchaseTotal(p), 0);
  const before = prevFrom && prevTo ? inside(prevFrom, prevTo).reduce((a, p) => a + purchaseTotal(p), 0) : 0;
  const change = prevFrom ? pctChange(total, before) : null;
  const linked = new Set(mine.flatMap(p => [...p.txIds, p.linkedTxId ?? '']));
  const other = state.txs.filter(t => !t.deletedAt && t.kind === 'expense' && t.categoryId === 'alim' && t.date >= from && t.date <= to && !linked.has(t.id))
    .reduce((a, t) => a + (t.currency === 'ARS' ? t.amountMinor : Math.round(t.amountMinor * (t.fxRate ?? 0))), 0);
  const items = list.flatMap(p => p.items);
  const aliases = ss.aliases(state);
  const names = new Map(items.map(i => [productKey(i.name, aliases), i.name]));
  const byProduct = group(items.map(i => [productKey(i.name, aliases), i.totalMinor ?? 0] as [string, number])).filter(x => x[1]).slice(0, 8).map(([k, v]) => [names.get(k)!, v] as [string, number]);
  const quantities = group(items.map(i => [productKey(i.name, aliases), i.qty] as [string, number])).slice(0, 8);
  const consumed = ss.products(state).filter(p => p.rate).sort((a, b) => b.rate! - a.rate!).slice(0, 8);
  const every = (key: string) => {
    const dates = [...new Set(mine.filter(p => p.items.some(i => productKey(i.name, aliases) === key)).map(p => p.date))].sort();
    return dates.length < 2 ? null : Math.round((Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / 864e5 / (dates.length - 1));
  };
  return <section><h3>Compras del súper</h3>
    <p>En el período: <b>{money(total)}</b>{change !== null && <small className="muted"> · {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(0)}% vs. anterior</small>}</p>
    <p className="muted">Otros gastos de alimentación y hogar (fuera de estas compras): {money(other)}</p>
    <Rows title="Por comercio" list={group(list.map(p => [p.store, purchaseTotal(p)]))} />
    <Rows title="Por categoría de producto" list={group(list.flatMap(p => Object.entries(byCategory(p.items))))} />
    <Rows title="En qué productos" list={byProduct} />
    {quantities.length > 0 && <><h3>Cantidades compradas</h3>{quantities.map(([k, q]) => <div key={k} className="row between">
      <span>{names.get(k)}</span><span className="muted">{fmtQty(q)}{every(k) ? ` · se repone cada ${every(k)} días` : ''}</span></div>)}</>}
    {consumed.length > 0 && <><h3>Lo que más se consume en casa</h3>{consumed.map(p => <div key={p.key} className="row between">
      <span>{p.name}</span><span className="muted">{fmtQty(p.rate! * 30, p.measure)} por mes{p.basis === 'estimacion' ? ' (estimado)' : ''}</span></div>)}</>}
    <button className="chip" onClick={onPrices}>Ver evolución de precios →</button>
  </section>;
}
