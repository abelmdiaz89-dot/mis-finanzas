import { describe, expect, it } from 'vitest';
import { analyze, byCategory, comparePrices, guessCategory, parseLine, parseStockPhrase, priceRecords, productKey, purchaseTotal, recommend, shopAlerts, splitLines, type Item, type Purchase, type StockEvent } from './shop';

const ev = (type: StockEvent['type'], name: string, qty: number, date: string, extra: Partial<StockEvent> = {}): StockEvent =>
  ({ key: productKey(name), name, type, qty, date, at: `${date}T12:00:00Z`, ...extra });
const item = (text: string): Item => { const l = parseLine(text, '2026-01-10')!; return { id: text, category: guessCategory(l.name), ...l }; };
const purchase = (store: string, date: string, lines: string[]): Purchase =>
  ({ store, date, items: lines.map(item), payments: [], note: '', at: date, txIds: [], planIds: [], linkedTxId: null, shareStock: true, deletedAt: null });

describe('renglones de compra', () => {
  it('lee cantidad, precio, total, contenido y observaciones', () => {
    expect(parseLine('Yerba | 4 | 5000')).toMatchObject({ name: 'Yerba', qty: 4, unitPriceMinor: 500000, totalMinor: 2000000 });
    expect(parseLine('5 edulcorante 2500')).toMatchObject({ name: 'Edulcorante', qty: 5, totalMinor: 1250000 });
    expect(parseLine('papel higiénico 3 x 6.000')).toMatchObject({ name: 'Papel higiénico', qty: 3, totalMinor: 1800000 });
    expect(parseLine('yerba 4 a 5 mil')).toMatchObject({ qty: 4, unitPriceMinor: 500000 });
    expect(parseLine('arroz 1kg 2 x 1800')).toMatchObject({ name: 'Arroz', qty: 2, size: 1000, sizeUnit: 'g', totalMinor: 360000 });
    expect(parseLine('carne 1,5 kg total 12000')).toMatchObject({ name: 'Carne', qty: 1.5, measure: 'kg', totalMinor: 1200000, unitPriceMinor: 800000 });
    expect(parseLine('leche 6 (larga vida) 1200 vence 20/03', '2026-01-10')).toMatchObject({ name: 'Leche', qty: 6, note: 'larga vida', expires: '2026-03-20' });
    expect(parseLine('yerba 5000')).toMatchObject({ qty: 1, totalMinor: 500000 });
    expect(parseLine('dos yerbas')).toMatchObject({ qty: 2, totalMinor: null });
    expect(parseLine('5000')).toBeNull();
    expect(splitLines('yerba 4 5000, edulcorante 5 2500\ncarne 1,5 kg 12000')).toHaveLength(3);
  });
  it('une nombres equivalentes y no junta distintos', () => {
    expect(['Yerbas', 'paquetes de yerba', 'Yerba 1kg'].map(n => productKey(n))).toEqual(['yerba', 'yerba', 'yerba']);
    expect(productKey('Edulcorantes')).toBe(productKey('edulcorante'));
    expect(productKey('Panes')).toBe('pan');
    expect(productKey('Tomates')).toBe('tomate');
    expect(productKey('Yerba suave')).not.toBe(productKey('Yerba'));
  });
  it('totales por categoría', () => {
    const p = purchase('Gómez Pardo', '2026-01-10', ['yerba 4 5000', 'edulcorante 5 2500', 'papel higiénico 3 6000']);
    expect(purchaseTotal(p)).toBe(5050000);
    expect(byCategory(p.items)).toEqual({ 'Almacén': 3250000, 'Higiene y perfumería': 1800000 });
  });
});

// PRUEBAS 1 a 4 del pedido
const scenario = [
  ev('compra', 'Yerba', 4, '2026-01-10'), ev('compra', 'Edulcorante', 5, '2026-01-10'), ev('compra', 'Papel higiénico', 3, '2026-01-10'),
  ev('compra', 'Yerba', 2, '2026-02-15'), ev('compra', 'paquetes de yerba', 1, '2026-03-20'),
  ev('conteo', 'Yerba', 2, '2026-05-10'), ev('conteo', 'Edulcorante', 2, '2026-05-10'), ev('conteo', 'Papel higiénico', 0, '2026-05-10'),
];
describe('consumo y recomendación a 4 meses', () => {
  const products = analyze(scenario, '2026-05-10');
  const get = (k: string) => products.find(p => p.key === k)!;
  it('usa todas las compras, no solo la primera', () => {
    expect(get('yerba')).toMatchObject({ bought: 7, stock: 2, purchases: 3, basis: 'estimacion' });
    expect(get('yerba').intervals[0]).toMatchObject({ days: 120, used: 5 });
    expect(recommend(get('yerba'), 120).buy).toBe(3);
    expect(recommend(get('edulcorante'), 120).buy).toBe(1);
    const paper = recommend(get('papel higienico'), 120);
    expect(paper.buy).toBe(3);
    expect(paper.text).toContain('se agotó');
  });
  it('sin datos no inventa', () => {
    const one = analyze([ev('compra', 'Café', 2, '2026-05-01')], '2026-05-10')[0];
    expect(one.basis).toBe('insuficiente');
    expect(recommend(one, 30)).toMatchObject({ buy: null });
    expect(one.stock).toBe(2);
  });
  it('estima el stock con el paso del tiempo y lo distingue del verificado', () => {
    const later = analyze(scenario, '2026-07-09').find(p => p.key === 'yerba')!;
    expect(later.verified).toEqual({ qty: 2, date: '2026-05-10' });
    expect(later.stock).toBe(0);
    expect(shopAlerts([later], '2026-07-09')[0]).toContain('no queda');
  });
  it('aprende: compara lo esperado con lo encontrado y da más peso a lo reciente', () => {
    const more = analyze([...scenario, ev('compra', 'Yerba', 3, '2026-05-11'), ev('conteo', 'Yerba', 0, '2026-08-08')], '2026-08-08').find(p => p.key === 'yerba')!;
    expect(more.check).toEqual({ expected: 1.25, found: 0 });
    expect(more.basis).toBe('datos');
    expect(more.rate!).toBeGreaterThan(5 / 120);
  });
  it('descartes y consumos no se confunden', () => {
    const p = analyze([ev('conteo', 'Leche', 6, '2026-05-01'), ev('descarte', 'Leche', 2, '2026-05-05'), ev('conteo', 'Leche', 1, '2026-05-11')], '2026-05-11')[0];
    expect(p.intervals[0].used).toBe(3);
  });
});

describe('precios', () => {
  it('compara por unidad de medida y detecta aumentos', () => {
    const records = priceRecords([
      purchase('Gómez Pardo', '2026-01-10', ['yerba 1kg 1 5000', 'edulcorante 1 2500']),
      purchase('Carrefour', '2026-02-10', ['yerba 500g 1 2350', 'edulcorante 1 2700']),
      purchase('Gómez Pardo', '2026-03-10', ['yerba 1kg 1 5500']),
    ]);
    const [edul, yerba] = comparePrices(records);
    expect(yerba.cheapest.store).toBe('Carrefour');                 // 4700 el kilo contra 5500
    expect(yerba.stores[1].change).toBeCloseTo(10);
    expect(yerba.best.perMinor).toBe(470000);
    expect(edul.cheapest.store).toBe('Gómez Pardo');
  });
  it('no mezcla medidas distintas', () => {
    expect(comparePrices(priceRecords([purchase('A', '2026-01-01', ['yerba 1kg 1 5000', 'yerba 1 3000'])]))).toHaveLength(2);
  });
});

describe('frases', () => {
  it('entiende compras, consumos, existencias y descartes', () => {
    expect(parseStockPhrase('Compré 3 paquetes de yerba en el almacén')).toEqual({ type: 'compra', qty: 3, name: 'Yerba', store: 'Almacén' });
    expect(parseStockPhrase('quedan 2 yerbas')).toMatchObject({ type: 'conteo', qty: 2 });
    expect(parseStockPhrase('se terminó el papel higiénico')).toMatchObject({ type: 'conteo', qty: 0, name: 'Papel higienico' });
    expect(parseStockPhrase('usamos un edulcorante')).toMatchObject({ type: 'consumo', qty: 1 });
    expect(parseStockPhrase('se venció 1 leche')).toMatchObject({ type: 'descarte', qty: 1 });
  });
  it('no confunde gastos de plata con stock', () => {
    for (const t of ['gasté 5000 en pan', 'gastamos 2 mil en verduras', 'compré 3 paquetes de yerba a 5000', 'no me queda plata', 'cuánto queda de yerba', 'compré pan 2000', 'tengo 200 mil este mes', 'quedan 3 cuotas']) {
      expect(parseStockPhrase(t), t).toBeNull();
    }
  });
});
