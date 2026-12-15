// Compras inteligentes: la compra en curso, la despensa, qué comprar, los precios y el historial.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { analyzeProduct, BASIS_LABEL, comparePrices, daysBetween, fmtQty, guessCategory, itemTotal, METHODS, parseLine, PERIODS, priceRecords, productKey,
  purchaseCount, purchaseTotal, byCategory, recommend, shopAlerts, splitLines, type Item, type Payment, type Product, type Purchase } from '../../core/shop';
import { checkPassword, syncNow } from './cloud';
import { PREVIEW } from './env';
import { peekView } from './nav';
import * as ss from './shop-store';
import { today, useStore, type State } from './store';
import { Confirm, Field, Sheet, catName, fromMinor, money, shortDate, toMinor } from './ui';

export type ShopTab = 'compra' | 'despensa' | 'sugerencias' | 'precios' | 'historial';
const TABS: [ShopTab, string][] = [['compra', 'Compra'], ['despensa', 'Despensa'], ['sugerencias', 'Qué comprar'], ['precios', 'Precios'], ['historial', 'Historial']];
const qtyOf = (s: string) => { const n = Number(s.trim().replace(',', '.')); return s.trim() && Number.isFinite(n) && n >= 0 ? n : null; };
const Tag = ({ basis }: { basis: Product['basis'] }) => <span className={`tag ${basis}`}>{BASIS_LABEL[basis]}</span>;

export function Shop({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<ShopTab>(() => (TABS.find(([k]) => peekView() === `shop:${k}`)?.[0] ?? 'compra'));
  const { state } = useStore();
  const list = ss.drafts(state);
  const [active, setActive] = useState<string | null>(list.length === 1 ? list[0].id : null);
  const draft = list.find(d => d.id === active);
  const head = <>
    <div className="row"><button className="plain" aria-label="Volver" onClick={onBack}>←</button><h2>Compras inteligentes</h2></div>
    <div className="segmented tight">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
  </>;
  // Con una compra abierta la pantalla es como un chat: productos arriba, barra para escribir abajo.
  if (tab === 'compra' && draft) return <Draft key={draft.id} head={head} id={draft.id} p={draft.data} onLeave={() => setActive(null)} />;
  if (tab === 'compra') return <Cart head={head} open={setActive} />;
  return <div className="page shop">
    {head}
    {tab === 'despensa' && <Pantry />}
    {tab === 'sugerencias' && <Suggestions />}
    {tab === 'precios' && <Prices />}
    {tab === 'historial' && <History />}
  </div>;
}

// ---------- compra en curso ----------
function known(state: State) {
  const last = new Map<string, Item & { store: string }>();
  for (const p of ss.visiblePurchases(state).sort((a, b) => a.date.localeCompare(b.date))) {
    for (const i of p.items) last.set(productKey(i.name, ss.aliases(state)), { ...i, store: p.store });
  }
  return last;
}

function Cart({ head, open }: { head: ReactNode; open: (id: string) => void }) {
  const { state } = useStore();
  const list = ss.drafts(state);
  const [name, setName] = useState('');
  const saved = ss.savedStores(state);
  const start = (store: string) => { const n = ss.addStore(store); if (n) { setName(''); open(ss.newDraft(n)); } };
  return <div className="chat shop">
    <div className="shop-head">{head}</div>
    <div className="bubbles">
    {list.length > 0 && <section><h3>Compras sin terminar</h3>
      <ul className="list">{list.map(d => <li key={d.id} className="row between">
        <button className="item" onClick={() => open(d.id)}><span><b>{d.data.store}</b><small>{shortDate(d.data.date)} · {d.data.items.length} renglón(es)</small></span><strong>{money(purchaseTotal(d.data))}</strong></button>
        <Confirm label="✕" onYes={() => ss.discardDraft(d.id)} /></li>)}</ul></section>}
    </div>
    {saved.length > 0 && <div className="buybar"><div className="options mini">{saved.map(x => <button key={x.id} className="chip" onClick={() => start(x.name)}>{x.name}</button>)}</div></div>}
    <form className="composer" onSubmit={e => { e.preventDefault(); start(name); }}>
      <input value={name} onChange={e => setName(e.target.value)} placeholder="¿Dónde estás comprando?" aria-label="Nombre del comercio" enterKeyHint="go" />
      <button type="submit" className="send" aria-label="Empezar compra">➤</button></form>
  </div>;
}

/** Una línea de la lista dentro de la compra: se escribe el precio, se tacha y suma al total. */
function ListRow({ entry, item, last, onAdd, onEdit }: { entry: { id: string; data: { name: string; qty: number } }; item?: Item; last: number | null; onAdd: (text: string) => void; onEdit: (i: Item) => void }) {
  const [price, setPrice] = useState('');
  const d = entry.data;
  if (item) return <li className="row between"><button className="item" onClick={() => onEdit(item)} aria-label={`Editar ${d.name}`}>
    <span className="done"><b>✓ {d.name} × {fmtQty(item.qty, item.measure)}</b></span><strong>{money(itemTotal(item))}</strong></button></li>;
  const go = () => { const n = price.trim() || (last ? fromMinor(last) : ''); onAdd(`${d.name} ${fromMinor(Math.round(d.qty * 100))}${n ? ` x ${n}` : ''}`); setPrice(''); };
  return <li className="row between"><span className="grow"><b>{d.name} × {fmtQty(d.qty)}</b></span>
    <input className="small" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }}
      placeholder={last ? fromMinor(last) : 'Precio'} aria-label={`Precio de ${d.name}`} />
    <button type="button" className="send" aria-label={`Comprado: ${d.name}`} onClick={go}>✓</button></li>;
}

function Draft({ head, id, p, onLeave }: { head: ReactNode; id: string; p: Purchase; onLeave: () => void }) {
  const { state } = useStore();
  const [text, setText] = useState('');
  const [edit, setEdit] = useState<Item | null>(null);
  const [closing, setClosing] = useState(false);
  const [info, setInfo] = useState(false);
  const [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [p.items.length]);
  const total = purchaseTotal(p);
  const lines = splitLines(text).map(t => parseLine(t, today()));
  const good = lines.flatMap(l => (l ? [l] : []));
  const names = known(state);
  const typed = productKey(text);
  const inCart = new Set(p.items.map(i => productKey(i.name, ss.aliases(state))));
  const suggestions = [...names].filter(([k, i]) => (typed ? k.includes(typed) && k !== typed : !inCart.has(k) && i.store === p.store)).slice(0, 8);
  const entries = ss.listEntries(state).filter(d => !d.data.done || inCart.has(d.data.key));
  const add = () => {
    if (!text.trim()) return;
    if (!good.length) { setError('No entendí el producto. Probá: yerba 4 x 5000'); return; }
    ss.addItems(id, good);
    setText(lines.length > good.length ? splitLines(text).filter((_, i) => !lines[i]).join(', ') : '');
    setError('');
  };
  const setQty = (i: Item, qty: number) => ss.editDraft(id, d => ({ ...d, items: d.items.map(x => (x.id !== i.id ? x
    : { ...x, qty, totalMinor: x.unitPriceMinor === null ? null : Math.round(x.unitPriceMinor * qty) })) }));
  const cats = Object.entries(byCategory(p.items)).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return <div className="chat shop">
    <div className="shop-head">{head}
      <div className="total">
        <button type="button" className="plain store-icon" aria-label={`Comercio: ${p.store}`} aria-expanded={info} onClick={() => setInfo(!info)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v10h16V10M3 10l2-6h14l2 6M3 10h18M10 20v-5h4v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        {info && <small>{p.store} · {shortDate(p.date)} · {fmtQty(purchaseCount(p))} producto(s)</small>}
        <strong>{money(total)}</strong>
      </div>
    </div>
    <div className="bubbles">
      <ul className="list">{p.items.map(i => <li key={i.id} className="row">
        <button className="item" onClick={() => setEdit(i)}><span><b>{i.name}</b>
          <small>{i.unitPriceMinor === null ? 'sin precio' : `${money(i.unitPriceMinor)} ${i.measure === 'kg' ? 'el kg' : 'c/u'}`}{i.note ? ` · ${i.note}` : ''}</small></span>
          <strong>{money(itemTotal(i))}</strong></button>
        <span className="stepper"><button aria-label={`Menos ${i.name}`} disabled={i.qty <= 1} onClick={() => setQty(i, Math.max(1, i.qty - 1))}>−</button>
          <b>{fmtQty(i.qty, i.measure)}</b><button aria-label={`Más ${i.name}`} onClick={() => setQty(i, i.qty + 1)}>+</button></span></li>)}</ul>
      {entries.length > 0 && <section className="sub"><h3>Lista de compras · falta {entries.filter(d => !inCart.has(d.data.key) && !d.data.done).length}</h3>
        <ul className="list">{entries.map(d => <ListRow key={d.id} entry={d} item={p.items.find(x => productKey(x.name, ss.aliases(state)) === d.data.key)}
          last={names.get(d.data.key)?.unitPriceMinor ?? null} onAdd={t => { const l = parseLine(t, today()); if (l) ss.addItems(id, [l]); }} onEdit={setEdit} />)}</ul></section>}
      {cats.length > 1 && <p className="muted">{cats.map(([c, v]) => `${c} ${Math.round((v / total) * 100)}%`).join(' · ')}</p>}
      <div ref={end} />
    </div>
    <div className="buybar">
      {suggestions.length > 0 && <div className="suggest">{suggestions.map(([k, i]) => <button key={k} className="chip"
        onClick={() => setText(`${i.name} 1${i.unitPriceMinor ? ` x ${fromMinor(i.unitPriceMinor)}` : ''}`)}>
        {i.name}{i.unitPriceMinor ? ` · ${money(i.unitPriceMinor)}` : ''}</button>)}</div>}
      {good.length > 0 && <p className="muted">{good.map(l => `${fmtQty(l.qty, l.measure)} ${l.name}${l.totalMinor === null ? ' (sin precio)' : ` = ${money(l.totalMinor)}`}`).join(' · ')}</p>}
      {error && <p className="error">{error}</p>}
      <div className="actions-mini">
        <Confirm label="Descartar" onYes={() => { ss.discardDraft(id); onLeave(); }} />
        <button aria-label="Guardar borrador" onClick={onLeave}>Guardar</button>
        <button className="primary" aria-label="Finalizar compra" disabled={!p.items.length} onClick={() => setClosing(true)}>Finalizar</button>
      </div>
    </div>
    <form className="composer" onSubmit={e => { e.preventDefault(); add(); }}>
      <input value={text} onChange={e => setText(e.target.value)} placeholder="Ej.: yerba 4 x 5000" aria-label="Agregar producto" enterKeyHint="send" />
      <button type="submit" className="send" aria-label="Agregar">➤</button>
    </form>
    {edit && <ItemSheet item={edit} onClose={() => setEdit(null)}
      onSave={next => ss.editDraft(id, d => ({ ...d, items: d.items.map(x => (x.id === next.id ? next : x)) }))}
      onDelete={() => ss.editDraft(id, d => ({ ...d, items: d.items.filter(x => x.id !== edit.id) }))} />}
    {closing && <Close id={id} p={p} onClose={() => setClosing(false)} onDone={() => { setClosing(false); onLeave(); void syncNow().catch(() => {}); }} />}
  </div>;
}

function ItemSheet({ item, onClose, onSave, onDelete }: { item: Item; onClose: () => void; onSave: (i: Item) => void; onDelete: () => void }) {
  const [name, setName] = useState(item.name);
  const [qty, setQty] = useState(String(item.qty).replace('.', ','));
  const [price, setPrice] = useState(item.unitPriceMinor === null ? '' : fromMinor(item.unitPriceMinor));
  const [totalText, setTotal] = useState(item.totalMinor === null ? '' : fromMinor(item.totalMinor));
  const [byTotal, setByTotal] = useState(false);
  const [size, setSize] = useState(item.size ? String(item.size) : '');
  const [unit, setUnit] = useState<'g' | 'ml'>(item.sizeUnit ?? 'g');
  const [category, setCategory] = useState(item.category);
  const [note, setNote] = useState(item.note);
  const [expires, setExpires] = useState(item.expires ?? '');
  const [error, setError] = useState('');
  const save = () => {
    const q = qtyOf(qty);
    if (!name.trim() || !q) return setError('Revisá el nombre y la cantidad.');
    const unitPrice = byTotal ? (toMinor(totalText) === null ? null : Math.round(toMinor(totalText)! / q)) : toMinor(price);
    const total = byTotal ? toMinor(totalText) : unitPrice === null ? null : Math.round(unitPrice * q);
    const content = item.measure === 'kg' ? 1000 : qtyOf(size) || null;
    onSave({ ...item, name: name.trim(), qty: q, unitPriceMinor: unitPrice, totalMinor: total, category, note: note.trim(), expires: expires || null,
      size: content, sizeUnit: content ? (item.measure === 'kg' ? 'g' : unit) : null });
    onClose();
  };
  const categories = ['Almacén', 'Bebidas', 'Lácteos y huevos', 'Carnes y fiambres', 'Frutas y verduras', 'Limpieza', 'Higiene y perfumería', 'Farmacia', 'Mascotas', 'Otros'];
  return <Sheet title="Producto" onClose={onClose}>
    <Field label="Nombre"><input value={name} onChange={e => setName(e.target.value)} /></Field>
    <Field label={item.measure === 'kg' ? 'Kilos' : 'Cantidad'}><input inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} /></Field>
    <Field label={item.measure === 'kg' ? 'Precio por kilo' : 'Precio de cada uno'}><input inputMode="decimal" value={price} onChange={e => { setPrice(e.target.value); setByTotal(false); const u = toMinor(e.target.value), q = qtyOf(qty); setTotal(u && q ? fromMinor(Math.round(u * q)) : ''); }} /></Field>
    <Field label="Total del renglón"><input inputMode="decimal" value={totalText} onChange={e => { setTotal(e.target.value); setByTotal(true); const t = toMinor(e.target.value), q = qtyOf(qty); setPrice(t && q ? fromMinor(Math.round(t / q)) : ''); }} /></Field>
    {item.measure !== 'kg' && <div className="row"><Field label="Contenido de cada uno (opcional)"><input inputMode="decimal" value={size} onChange={e => setSize(e.target.value)} placeholder="Ej.: 500" /></Field>
      <Field label="Unidad"><select value={unit} onChange={e => setUnit(e.target.value as 'g' | 'ml')}><option value="g">gramos</option><option value="ml">ml</option></select></Field></div>}
    <Field label="Categoría"><select value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option key={c}>{c}</option>)}</select></Field>
    <Field label="Observaciones"><input value={note} onChange={e => setNote(e.target.value)} /></Field>
    <Field label="Vence (opcional)"><input type="date" value={expires} onChange={e => setExpires(e.target.value)} /></Field>
    {error && <p className="error">{error}</p>}
    <div className="row"><Confirm label="Quitar" onYes={() => { onDelete(); onClose(); }} /><button className="primary" onClick={save}>Guardar</button></div>
  </Sheet>;
}

function Close({ id, p, onClose, onDone }: { id: string; p: Purchase; onClose: () => void; onDone: () => void }) {
  const { state } = useStore();
  const total = purchaseTotal(p);
  const blank = (amountMinor: number): Payment & { text: string } => ({ method: 'Efectivo', cardId: state.cards[0]?.id ?? null, installments: 1, amountMinor, text: fromMinor(amountMinor) });
  const [rows, setRows] = useState(() => [blank(total)]);
  const [store, setStore] = useState(p.store);
  const [date, setDate] = useState(p.date);
  const [note, setNote] = useState(p.note);
  const [share, setShare] = useState(p.shareStock);
  const [linked, setLinked] = useState('');
  const [fix, setFix] = useState(false);
  const [error, setError] = useState('');
  const candidates = ss.linkCandidates(state, { ...p, date });
  const link = candidates.find(c => c.id === linked);
  const paid = rows.reduce((a, r) => a + r.amountMinor, 0);
  const change = (i: number, patch: Partial<Payment & { text: string }>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const confirm = () => {
    const single = rows.length === 1 ? [{ ...rows[0], amountMinor: total }] : rows;
    const e = ss.confirmPurchase(id, { store, date, note, shareStock: share, linkedId: linked || null, fixAmount: fix,
      payments: single.map(({ method, cardId, installments, amountMinor }) => ({ method, cardId: method === 'Crédito' ? cardId : null, installments: method === 'Crédito' ? installments : 1, amountMinor })) });
    if (e) setError(e); else onDone();
  };
  return <Sheet title="Confirmar compra" onClose={onClose}>
    <p className="big">Total: <b>{money(total)}</b></p>
    <Field label="Comercio"><select value={store} onChange={e => setStore(e.target.value)}>{[...new Set([store, ...ss.savedStores(state).map(x => x.name), 'Otros'])].map(n => <option key={n}>{n}</option>)}</select></Field>
    <Field label="Fecha"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
    {total > 0 && candidates.length > 0 && <Field label="¿Ya anotaste este gasto en Inicio?"><select value={linked} onChange={e => setLinked(e.target.value)}>
      <option value="">No, anotalo ahora</option>
      {candidates.map(c => <option key={c.id} value={c.id}>Sí: {c.label} · {money(c.amountMinor)}</option>)}</select></Field>}
    {link && link.amountMinor !== total && (link.isPlan ? null : <label className="check-line"><input type="checkbox" checked={fix} onChange={e => setFix(e.target.checked)} />
      <span>Corregir ese gasto a {money(total)}</span></label>)}
    {link ? <p className="muted">No se anota otro gasto: la compra queda unida a ese.</p> : total > 0 && <>
      {rows.map((r, i) => <div key={i} className="payrow">
        <Field label={rows.length > 1 ? `Pago ${i + 1}` : 'Medio de pago'}><select value={r.method} onChange={e => change(i, { method: e.target.value })}>{METHODS.map(m => <option key={m}>{m}</option>)}</select></Field>
        {r.method === 'Crédito' && <div className="row">
          {state.cards.length > 0 && <Field label="Tarjeta"><select value={r.cardId ?? ''} onChange={e => change(i, { cardId: e.target.value })}>{state.cards.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
          <Field label="Cuotas"><input type="number" min={1} max={60} value={r.installments} onChange={e => change(i, { installments: Math.max(1, +e.target.value || 1) })} /></Field></div>}
        {rows.length > 1 && <div className="row"><Field label="Importe"><input inputMode="decimal" value={r.text} onChange={e => change(i, { text: e.target.value, amountMinor: toMinor(e.target.value) ?? 0 })} /></Field>
          <button aria-label="Quitar pago" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button></div>}
      </div>)}
      {rows.length > 1 && paid !== total && <p className="error">{paid < total ? `Falta asignar ${money(total - paid)}.` : `Sobran ${money(paid - total)}.`}</p>}
      <button className="chip" onClick={() => {
        const next = rows.length === 1 ? [{ ...rows[0], amountMinor: total, text: fromMinor(total) }] : rows;
        const left = Math.max(0, total - next.reduce((a, r) => a + r.amountMinor, 0));
        setRows([...next, { ...blank(left), text: left ? fromMinor(left) : '' }]);
      }}>+ Pago combinado</button>
      {rows.some(r => r.method === 'Crédito' && !state.cards.length) && <p className="muted">Sin tarjetas cargadas queda como gasto. Podés crearlas en Objetivos &gt; Tarjetas.</p>}
    </>}
    <Field label="Observaciones"><input value={note} onChange={e => setNote(e.target.value)} /></Field>
    <label className="check-line"><input type="checkbox" checked={share} onChange={e => setShare(e.target.checked)} /><span>Sumar estos productos a la despensa del hogar</span></label>
    {error && <p className="error">{error}</p>}
    <div className="row"><button onClick={onClose}>Seguir cargando</button><button className="primary" onClick={confirm}>Confirmar</button></div>
  </Sheet>;
}

// ---------- despensa ----------
const stockText = (p: Product) => (p.stock === null ? 'sin dato' : fmtQty(p.stock, p.measure));
const stockHint = (p: Product) => (p.verified && daysBetween(p.verified.date, today()) === 0 ? 'verificado hoy'
  : p.rate === null ? 'según lo anotado' : 'estimado');

function Pantry() {
  const { state } = useStore();
  const all = ss.products(state);
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [survey, setSurvey] = useState(false);
  const [have, setHave] = useState('');
  const [msg, setMsg] = useState('');
  const shown = all.filter(p => !find || p.key.includes(productKey(find)));
  const addHave = () => {
    const l = parseLine(have, today());
    if (!l) return setMsg('Escribí cantidad y producto, por ejemplo: 2 yerba');
    ss.addEvent({ name: l.name, type: 'conteo', qty: l.qty, measure: l.measure });
    setHave(''); setMsg(`Anotado: hay ${fmtQty(l.qty, l.measure)} de ${l.name}.`);
  };
  const product = all.find(p => p.key === open);
  return <>
    <button className="primary" disabled={!all.length} onClick={() => setSurvey(true)}>Relevar stock antes de comprar</button>
    <form className="row" onSubmit={e => { e.preventDefault(); addHave(); }}>
      <input value={have} onChange={e => setHave(e.target.value)} placeholder="Ya tengo en casa: 2 yerba" aria-label="Ya tengo en casa" />
      <button>Anotar</button></form>
    <p role="status" className="muted">{msg}</p>
    {all.length > 8 && <input value={find} onChange={e => setFind(e.target.value)} placeholder="Buscar producto" aria-label="Buscar producto" />}
    {!all.length && <p className="muted">La despensa se arma sola con tus compras. También podés anotar lo que ya tenés.</p>}
    <ul className="list">{shown.map(p => <li key={p.key}><button className="item" onClick={() => setOpen(p.key)}>
      <span><b>{p.name}</b><small>{p.rate ? `${fmtQty(p.rate * 30, p.measure)} por mes` : 'consumo sin datos'}{p.daysLeft !== null && p.stock ? ` · para ${p.daysLeft} días` : ''}</small></span>
      <span className="right"><strong>{stockText(p)}</strong><small>{stockHint(p)}</small></span></button></li>)}</ul>
    {product && <ProductSheet p={product} others={all.filter(x => x.key !== product.key)} onClose={() => setOpen(null)} />}
    {survey && <Survey list={all} onClose={() => setSurvey(false)} />}
  </>;
}

function ProductSheet({ p, others, onClose }: { p: Product; others: Product[]; onClose: () => void }) {
  const { state } = useStore();
  const [qty, setQty] = useState('');
  const [same, setSame] = useState('');
  const [msg, setMsg] = useState('');
  const act = (type: 'conteo' | 'consumo' | 'descarte' | 'ajuste', n: number | null, done: string) => {
    if (n === null || (type !== 'conteo' && n === 0)) return setMsg('Escribí la cantidad.');
    ss.addEvent({ name: p.name, type, qty: n }); setQty(''); setMsg(done);
  };
  const n = qtyOf(qty), signed = Number(qty.trim().replace(',', '.'));
  const history = ss.events(state).filter(e => productKey(e.key, ss.aliases(state)) === p.key).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)).slice(0, 15);
  const LABEL = { compra: 'Compra', consumo: 'Consumo', descarte: 'Descartado', conteo: 'Relevado: había', ajuste: 'Ajuste', visto: 'Visto: había' };
  return <Sheet title={p.name} onClose={onClose}>
    <p className="big"><b>{stockText(p)}</b> <small className="muted">{stockHint(p)}</small></p>
    {p.verified && <p className="muted">Último relevamiento: {fmtQty(p.verified.qty, p.measure)} el {shortDate(p.verified.date)}.</p>}
    <p><Tag basis={p.basis} /> {p.why}</p>
    {p.rate !== null && <p>Consumo: {fmtQty(p.rate, p.measure)} por día · {fmtQty(p.rate * 7, p.measure)} por semana · {fmtQty(p.rate * 30, p.measure)} por mes.
      {p.daysLeft !== null && p.stock ? ` Alcanza para unos ${p.daysLeft} días.` : ''}</p>}
    {p.purchases > 1 && <p className="muted">{p.purchases} compras, {fmtQty(p.bought, p.measure)} en total.</p>}
    {p.check && <p className="muted">Aprendizaje: había estimado {fmtQty(p.check.expected, p.measure)} y encontraste {fmtQty(p.check.found, p.measure)}. Ya ajusté el consumo.</p>}
    {p.trend && <p>El consumo {p.trend === 'sube' ? 'aumentó' : 'bajó'} respecto de antes.</p>}
    {p.missingPurchases && <p className="muted">Apareció más de lo registrado: puede faltar cargar alguna compra.</p>}
    <Field label="Cantidad"><input inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} /></Field>
    <div className="options">
      <button className="chip" onClick={() => act('conteo', n, 'Stock relevado.')}>Quedan</button>
      <button className="chip" onClick={() => act('consumo', qty ? n : 1, 'Consumo anotado.')}>Usé</button>
      <button className="chip" onClick={() => act('descarte', qty ? n : 1, 'Anotado como vencido o descartado.')}>Se venció / tiré</button>
      <button className="chip" onClick={() => act('ajuste', qty && Number.isFinite(signed) ? signed : null, 'Stock ajustado.')}>Ajustar ±</button>
      <button className="chip" onClick={() => { ss.addToList(p.name, n || 1); setMsg('Agregado a la lista.'); }}>A la lista</button>
    </div>
    <p role="status">{msg}</p>
    {others.length > 0 && <details className="sub"><summary>Es el mismo producto que otro</summary>
      <Field label={`Unir "${p.name}" con`}><select value={same} onChange={e => setSame(e.target.value)}><option value="">Elegí…</option>{others.map(o => <option key={o.key} value={o.key}>{o.name}</option>)}</select></Field>
      {same && <Confirm label="Unir" onYes={() => { ss.mergeProducts(p.key, same); onClose(); }} />}</details>}
    <h3>Movimientos de stock</h3>
    <ul className="list">{history.map((e, i) => <li key={i} className="row between"><span>{shortDate(e.date)} · {LABEL[e.type]}</span><b>{fmtQty(e.qty, p.measure)}</b></li>)}</ul>
  </Sheet>;
}

type Mark = { kind: 'queda' | 'agotado' | 'hay' | 'nuevo' | 'nose'; qty: string };
function Survey({ list, onClose }: { list: Product[]; onClose: () => void }) {
  const { state } = useStore();
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [days, setDays] = useState(30);
  const mark = (key: string, patch: Partial<Mark>) => setMarks(m => ({ ...m, [key]: { ...(m[key] ?? { qty: '', kind: 'queda' as const }), ...patch } }));
  const counted = (m: Mark | undefined) => (m?.kind === 'agotado' ? 0 : m?.kind === 'queda' ? qtyOf(m.qty) : null);
  const preview = (p: Product) => {
    const m = marks[p.key];
    if (m?.kind === 'nose') return 'No cambio nada: sigo con la estimación.';
    if (m?.kind === 'nuevo') return 'No se registra nada.';
    if (m?.kind === 'hay') return `Anoto que todavía hay, sin contar cuánto.`;
    const n = counted(m);
    if (n === null) return '';
    const events = ss.events(state).filter(e => productKey(e.key, ss.aliases(state)) === p.key).map(e => ({ ...e, key: p.key }));
    const after = analyzeProduct([...events, { key: p.key, name: p.name, type: 'conteo', qty: n, date: today(), at: new Date().toISOString() }], today());
    return recommend(after, days).text;
  };
  const save = () => {
    for (const p of list) {
      const m = marks[p.key], n = counted(m);
      if (n !== null) ss.addEvent({ name: p.name, type: 'conteo', qty: n });
      else if (m?.kind === 'hay') ss.addEvent({ name: p.name, type: 'visto', qty: 0 });
    }
    onClose();
    void syncNow().catch(() => {});
  };
  const done = list.filter(p => counted(marks[p.key]) !== null || marks[p.key]?.kind === 'hay').length;
  return <Sheet title="Relevar stock" onClose={onClose}>
    <p className="muted">Marcá lo que ves en casa. No se borra nada del historial.</p>
    <div className="options">{[15, 30, 60, 90, 120].map(d => <button key={d} className={days === d ? 'chip on' : 'chip'} onClick={() => setDays(d)}>{d} días</button>)}</div>
    {list.map(p => { const m = marks[p.key]; return <div key={p.key} className="survey">
      <div className="row between"><b>{p.name}</b><small className="muted">{p.lastBuy ? `compraste ${fmtQty(p.lastBuy.qty, p.measure)} el ${shortDate(p.lastBuy.date)}` : 'sin compras'}</small></div>
      <div className="options">
        <input className="small" inputMode="decimal" placeholder="Quedan" aria-label={`Cuánto queda de ${p.name}`} value={m?.kind === 'queda' ? m.qty : ''} onChange={e => mark(p.key, { kind: 'queda', qty: e.target.value })} />
        {([['agotado', 'Agotado'], ['hay', 'Disponible'], ['nose', 'No recuerdo'], ['nuevo', 'No lo compré']] as const).map(([k, l]) =>
          <button key={k} className={m?.kind === k ? 'chip on' : 'chip'} onClick={() => mark(p.key, { kind: k })}>{l}</button>)}
      </div>
      {m && preview(p) && <p className="note">{preview(p)}</p>}
    </div>; })}
    <button className="primary wide" disabled={!done} onClick={save}>Guardar relevamiento ({done})</button>
  </Sheet>;
}

// ---------- qué comprar y lista ----------
function Suggestions() {
  const { state } = useStore();
  const [days, setDays] = useState(30);
  const [custom, setCustom] = useState('');
  const [item, setItem] = useState('');
  const [msg, setMsg] = useState('');
  const all = ss.products(state);
  const advice = all.map(p => recommend(p, days)).sort((a, b) => Number(a.buy === null) - Number(b.buy === null) || (b.buy ?? 0) - (a.buy ?? 0));
  const toBuy = advice.filter(a => a.buy);
  const list = ss.listEntries(state);
  const alerts = shopAlerts(all, today());
  return <>
    <div className="options">{PERIODS.map(d => <button key={d} className={days === d && !custom ? 'chip on' : 'chip'} onClick={() => { setDays(d); setCustom(''); }}>{d} días</button>)}
      <input className="small" inputMode="numeric" placeholder="Otro" aria-label="Días" value={custom} onChange={e => { setCustom(e.target.value); const n = Math.round(Number(e.target.value)); if (n > 0 && n <= 730) setDays(n); }} /></div>
    {alerts.length > 0 && <section><h3>Avisos</h3>{alerts.slice(0, 6).map(a => <p key={a} className="tip">{a}</p>)}</section>}
    <section><h3>Para los próximos {days} días</h3>
      {!advice.length && <p className="muted">Cargá una compra para empezar.</p>}
      {toBuy.length > 0 && <button className="chip" onClick={() => { toBuy.forEach(a => ss.addToList(a.product.name, a.buy!)); setMsg('Lista armada.'); }}>Armar la lista con esto</button>}
      <p role="status" className="muted">{msg}</p>
      {advice.map(a => <div key={a.product.key} className="tip">
        <div className="row between"><b>{a.product.name}</b><strong>{a.buy === null ? '—' : a.buy === 0 ? 'No comprar' : fmtQty(a.buy, a.product.measure)}</strong></div>
        <p className="muted">{a.text}</p><Tag basis={a.basis} />
      </div>)}
    </section>
    <section><h3>Lista de compras</h3>
      <form className="row" onSubmit={e => { e.preventDefault(); splitLines(item).forEach(t => { const l = parseLine(t, today()); if (l) ss.addToList(l.name, l.qty); }); setItem(''); }}>
        <input value={item} onChange={e => setItem(e.target.value)} placeholder="Ej.: 2 leche" aria-label="Agregar a la lista" /><button>Agregar</button></form>
      {!list.length && <p className="muted">La lista está vacía.</p>}
      <ul className="list">{list.map(d => <li key={d.id} className="row between">
        <label className="check-line"><input type="checkbox" checked={d.data.done} onChange={() => ss.toggleList(d.id)} />
          <span className={d.data.done ? 'done' : ''}>{d.data.name} × {fmtQty(d.data.qty)}</span></label>
        <button className="plain" aria-label={`Quitar ${d.data.name}`} onClick={() => ss.removeFromList(d.id)}>✕</button></li>)}</ul>
    </section>
  </>;
}

// ---------- precios ----------
const UNIT = { un: 'c/u', kg: 'el kilo', l: 'el litro' };
function Prices() {
  const { state } = useStore();
  const [find, setFind] = useState('');
  const data = comparePrices(priceRecords(ss.visiblePurchases(state), ss.aliases(state)));
  const shown = data.filter(c => !find || c.key.includes(productKey(find)));
  return <>
    <input value={find} onChange={e => setFind(e.target.value)} placeholder="Buscar producto" aria-label="Buscar precio" />
    {!data.length && <p className="muted">Cargá compras con precio para comparar.</p>}
    {shown.map(c => <section key={`${c.key}${c.measure}`}>
      <h3>{c.name} <small className="muted">{UNIT[c.measure]}</small></h3>
      {c.stores.map((s, i) => <div key={s.store} className="row between">
        <span>{i === 0 && c.stores.length > 1 ? '✓ ' : ''}{s.store}<small className="muted"> {shortDate(s.last.date)}{s.last.size ? ` · envase ${s.last.size}` : ''}</small></span>
        <span><b>{money(s.last.perMinor)}</b>{s.change !== null && Math.abs(s.change) >= 0.5 && <small className={s.change > 0 ? 'error' : 'in'}> {s.change > 0 ? '▲' : '▼'}{Math.abs(s.change).toFixed(0)}%</small>}</span></div>)}
      <p className="muted">{c.stores.length > 1 ? `Más barato: ${c.cheapest.store}. Ahorro posible: ${money(c.saving)} ${UNIT[c.measure]}. ` : 'Por ahora solo hay precios de un comercio. '}
        Mejor precio visto: {money(c.best.perMinor)} ({c.best.store}, {shortDate(c.best.date)}).</p>
      {c.history.length > 1 && <details className="sub"><summary>Evolución</summary>
        {[...c.history].reverse().slice(0, 20).map((r, i) => <div key={i} className="row between"><span>{shortDate(r.date)} {r.store}</span><b>{money(r.perMinor)}</b></div>)}</details>}
    </section>)}
  </>;
}

// ---------- historial ----------
function History() {
  const { state } = useStore();
  const [store, setStore] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [trash, setTrash] = useState(false);
  const mine = ss.myPurchases(state);
  const others = state.shop.filter(d => d.kind === 'purchase' && d.owner && d.owner !== state.sync?.userId && !d.data.deletedAt);
  const live = [...mine.filter(d => !d.data.deletedAt), ...others].filter(d => !store || d.data.store === store).sort((a, b) => b.data.date.localeCompare(a.data.date));
  const deleted = mine.filter(d => d.data.deletedAt);
  const current = [...mine, ...others].find(d => d.id === open);
  const names = [...new Set([...mine, ...others].map(d => d.data.store as string))];
  const theirs = current && !mine.some(d => d.id === current.id);
  return <>
    {names.length > 1 && <select value={store} onChange={e => setStore(e.target.value)} aria-label="Comercio"><option value="">Todos los comercios</option>{names.map(n => <option key={n}>{n}</option>)}</select>}
    {!live.length && <p className="muted">Todavía no hay compras.</p>}
    <ul className="list">{live.map(d => <li key={d.id}><button className="item" onClick={() => setOpen(d.id)}>
      <span><b>{d.data.store}</b><small>{shortDate(d.data.date)} · {d.data.items.length} renglón(es){mine.some(x => x.id === d.id) ? '' : ' · compartida con vos'}</small></span>
      <strong>{money(purchaseTotal(d.data))}</strong></button></li>)}</ul>
    {deleted.length > 0 && <button className="chip" onClick={() => setTrash(true)}>Ver eliminadas ({deleted.length})</button>}
    {current && <Sheet title={`${current.data.store} · ${shortDate(current.data.date)}`} onClose={() => setOpen(null)}>
      <ul className="list">{(current.data.items as Item[]).map(i => <li key={i.id} className="row between"><span>{fmtQty(i.qty, i.measure)} {i.name}{i.note ? ` (${i.note})` : ''}</span><b>{i.totalMinor === null ? '—' : money(i.totalMinor)}</b></li>)}</ul>
      <p className="big">Total: <b>{money(purchaseTotal(current.data))}</b></p>
      {(current.data.payments as Payment[]).map((x, i) => <p key={i} className="muted">{x.method}{x.cardId ? ` ${state.cards.find(c => c.id === x.cardId)?.name ?? ''}` : ''}{x.installments > 1 ? ` en ${x.installments} cuotas` : ''}: {money(x.amountMinor)}</p>)}
      {current.data.linkedTxId && <p className="muted">Unida a un gasto que ya estaba anotado.</p>}
      {current.data.note && <p className="muted">{current.data.note}</p>}
      <Planned p={current.data} />
      {!theirs && <div className="row"><Confirm label="Eliminar" onYes={() => { ss.deletePurchase(current.id); setOpen(null); }} />
        <Confirm label="Corregir" onYes={() => { ss.reopenPurchase(current.id); setOpen(null); }} /></div>}
      {!theirs && <p className="muted">Eliminar quita también su gasto y lo sumado a la despensa. "Corregir" la vuelve a la pestaña Compra.</p>}
    </Sheet>}
    {trash && <Trashed list={deleted} onClose={() => setTrash(false)} />}
  </>;
}

function Planned({ p }: { p: Purchase }) {
  if (!p.planned?.length) return null;
  const got = new Map<string, number>();
  for (const i of p.items) got.set(productKey(i.name), (got.get(productKey(i.name)) ?? 0) + i.qty);
  const keys = new Set(p.planned.map(x => x.key));
  const extra = p.items.filter(i => !keys.has(productKey(i.name)));
  return <details className="sub"><summary>Planeado y comprado</summary>
    {p.planned.map(x => <div key={x.key} className="row between"><span>{x.name}</span><span className="muted">planeado {fmtQty(x.qty)} · comprado {fmtQty(got.get(x.key) ?? 0)}</span></div>)}
    {extra.length > 0 && <p className="muted">Fuera de la lista: {extra.map(i => i.name).join(', ')}.</p>}
  </details>;
}

function Trashed({ list, onClose }: { list: { id: string; data: Purchase }[]; onClose: () => void }) {
  const { state } = useStore();
  const [picked, setPicked] = useState<string[]>([]);
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const account = !!state.sync && !PREVIEW;
  const purge = async () => {
    try {
      if (account) { if (!(await checkPassword(password))) return setMsg('Iniciá sesión para borrar para siempre.'); }
      else if (password !== 'BORRAR') return setMsg('Escribí BORRAR para confirmar.');
      ss.purgePurchases(picked); setPicked([]); setPassword(''); setMsg('Borradas para siempre.');
      void syncNow().catch(() => {});
    } catch (e) { setMsg((e as Error).message); }
  };
  return <Sheet title="Compras eliminadas" onClose={onClose}>
    {list.map(d => <div key={d.id} className="row between">
      <label className="check-line"><input type="checkbox" checked={picked.includes(d.id)} onChange={e => setPicked(e.target.checked ? [...picked, d.id] : picked.filter(x => x !== d.id))} />
        <span>{shortDate(d.data.date)} {d.data.store} · {money(purchaseTotal(d.data))}</span></label>
      <button className="chip" onClick={() => ss.restorePurchase(d.id)}>Recuperar</button></div>)}
    {picked.length > 0 && <form onSubmit={e => e.preventDefault()}>
      <p className="error">Las marcadas no se van a poder recuperar.</p>
      <Field label={account ? 'Contraseña de tu cuenta' : 'Escribí BORRAR'}><input type={account ? 'password' : 'text'} autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} /></Field>
      {password && <Confirm label={`Borrar ${picked.length} para siempre`} onYes={() => void purge()} />}
    </form>}
    <p role="status">{msg}</p>
  </Sheet>;
}
