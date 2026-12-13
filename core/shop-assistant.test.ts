import { describe, expect, it } from 'vitest';
import { analyze, productKey, type StockEvent } from './shop';
import { daysAsked, shopReply, stockCommand } from './shop-assistant';

const ev = (type: StockEvent['type'], name: string, qty: number, date: string): StockEvent => ({ key: productKey(name), name, type, qty, date, at: `${date}T12:00:00Z` });
const products = analyze([ev('compra', 'Yerba', 7, '2026-01-10'), ev('compra', 'Café', 1, '2026-05-01'), ev('conteo', 'Yerba', 2, '2026-05-10')], '2026-05-10');
const d = { products, records: [], today: '2026-05-10' };

describe('robot de compras', () => {
  it('dice qué comprar para el plazo pedido y arma la lista', () => {
    expect(daysAsked('para 4 meses')).toBe(120);
    const r = shopReply('¿Qué tengo que comprar para 4 meses?', d)!;
    expect(r.text).toContain('Yerba: 3 (estimado)');
    expect(r.text).toContain('Sin datos suficientes: Café');
    expect(shopReply('armame la lista para dos meses', d)!.add).toEqual([{ name: 'Yerba', qty: 1 }]);
  });
  it('contesta stock y consumo de un producto', () => {
    expect(shopReply('¿Cuánto queda de yerba?', d)!.text).toContain('Yerba: 2');
    expect(shopReply('¿cuánto dura la yerba?', d)!.text).toContain('por mes');
  });
  it('no se mete en preguntas de plata', () => {
    for (const q of ['¿cuánto me queda?', 'dame consejos para ahorrar', '¿cuánto gasté en yerba?', '¿a cuánto está el dólar?', '¿cómo vamos este mes?']) expect(shopReply(q, d), q).toBeNull();
  });
  it('reconoce órdenes de despensa', () => {
    expect(stockCommand('quedan 1 yerba', d)).toMatchObject({ type: 'conteo', qty: 1 });
    expect(stockCommand('tengo 2 reuniones', d)).toBeNull();
    expect(stockCommand('gasté 5000 en yerba', d)).toBeNull();
  });
});
