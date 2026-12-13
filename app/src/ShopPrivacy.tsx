// Qué ve la otra persona de mis compras (va junto a los candados).
import * as ss from './shop-store';
import { useStore } from './store';

export function ShopPrivacy() {
  const { state } = useStore();
  return <section><h3>Mis compras</h3>
    <label className="check-line"><input type="checkbox" checked={state.shopPrefs.shareTotals} onChange={e => ss.setPrefs({ shareTotals: e.target.checked })} />
      <span>Mostrar mis totales por comercio y rubro</span></label>
    <label className="check-line"><input type="checkbox" checked={state.shopPrefs.shareDetail} onChange={e => ss.setPrefs({ shareDetail: e.target.checked })} />
      <span>Mostrar el detalle (productos, precios y pago)</span></label>
    <p className="muted">La despensa y la lista son del hogar: las ven los dos, sin precios.</p>
  </section>;
}
