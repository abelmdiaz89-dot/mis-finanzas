import { describe, expect, it } from 'vitest';
import { linkList, type Item, type ListEntry } from './shop';

type D = { id: string; kind: string; data: unknown };
const item = (name: string, qty: number, unit: number | null): Item => ({ id: name, name, qty, unitPriceMinor: unit, totalMinor: unit === null ? null : unit * qty, measure: 'u', category: 'x', note: '', size: null, sizeUnit: null, expires: null } as unknown as Item);
const key = (n: string) => n.toLowerCase();
const entry = (name: string, qty: number, done = false): D => ({ id: `list:${name}`, kind: 'list', data: { key: key(name), name, qty, done } });
const list = (shop: D[]) => shop.filter(d => d.kind === 'list').map(d => d.data as ListEntry);
let n = 0; const link = (shop: D[], items: Item[], share = true) => linkList(shop, 'd1', items, key, () => `list:new${n++}`, share);

describe('la lista acompaña a la compra', () => {
  it('tilda lo que está, corrige cantidad y precio, y agrega lo que no estaba', () => {
    const out = list(link([entry('Yerba', 3), entry('Leche', 1)], [item('Yerba', 4, 2000), item('Fideos', 2, 900)]));
    expect(out.find(e => e.name === 'Yerba')).toMatchObject({ done: true, qty: 4, priceMinor: 2000, via: 'd1', wasQty: 3 });
    expect(out.find(e => e.name === 'Fideos')).toMatchObject({ done: true, qty: 2, priceMinor: 900, fromCart: true });
    expect(out.find(e => e.name === 'Leche')).toMatchObject({ done: false, qty: 1 });
  });
  it('suma el mismo producto cargado dos veces y promedia el precio', () => {
    const out = list(link([], [item('Yerba', 1, 2000), item('Yerba', 3, 1000)]));
    expect(out).toHaveLength(1); expect(out[0]).toMatchObject({ qty: 4, priceMinor: 1250 });
  });
  it('al quitar el producto o descartar, la lista vuelve a como estaba', () => {
    const start = [entry('Yerba', 3), entry('Té', 1, true)];
    const mid = link(start, [item('Yerba', 4, 2000), item('Té', 2, 500), item('Fideos', 2, 900)]);
    const back = list(link(mid, []));
    expect(back.map(e => [e.name, e.qty, e.done])).toEqual([['Yerba', 3, false], ['Té', 1, true]]);
    expect(back.some(e => e.via || e.fromCart || e.priceMinor !== undefined)).toBe(false);
  });
  it('sin permiso para mostrar el detalle: lo compartido solo se tilda y lo nuevo queda privado', () => {
    const out = link([entry('Yerba', 3)], [item('Yerba', 4, 2000), item('Fideos', 2, 900)], false);
    expect(list(out).find(e => e.name === 'Yerba')).toMatchObject({ done: true, qty: 3 });
    expect(list(out).find(e => e.name === 'Yerba')?.priceMinor).toBeUndefined();
    expect(out.find(d => (d.data as ListEntry).name === 'Fideos')).toMatchObject({ private: true });
  });
  it('sin precio no inventa uno', () => expect(list(link([], [item('Pan', 1, null)]))[0].priceMinor).toBeNull());
});
