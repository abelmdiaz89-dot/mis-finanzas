import { chartBuckets } from './finance';
import { cleanDescription, findCard, needsPayment, planFromDraft, typedPayment } from './payment';
import { cardUsage, committed, dues, firstDueDate, onDay, planDues } from './agenda';
import { answerWithRules, chooseProvider, parseModel, reply } from './assistant';
import { describe, expect, it } from 'vitest';
import { defaultCategories } from './categories';
import { budgetStatus, cashStatus, goalPlan, periods, summarize } from './finance';
import { parseMessage, type Draft } from './parser';
import type { Tx } from './types';

const ctx = { today: '2026-12-12', categories: defaultCategories() };
const drafts = (m: string): Draft[] => parseMessage(m, ctx).map(r => {
  if (r.type !== 'draft') throw new Error(`se preguntó: ${r.question}`);
  return r.draft;
});
const one = (m: string) => { const d = drafts(m); expect(d).toHaveLength(1); return d[0]; };

describe('ejemplos del pedido', () => {
  it.each([
    ['Le puse 70000 de nafta', 'expense', 70000, 'comb'],
    ['Pagué 180000 de tarjeta', 'card_payment', 180000, null],
    ['Compré ropa por 45000', 'expense', 45000, 'ropa'],
    ['Cobré 1200000 de sueldo', 'income', 1200000, null],
    ['Hoy gasté 8000 en almuerzo', 'expense', 8000, 'fuera'],
    ['Me devolvieron 15000 de una compra', 'refund', 15000, 'varios'],
  ])('%s', (msg, kind, amount, sub) => {
    const d = one(msg as string);
    expect([d.kind, d.amountMinor, d.subcategoryId]).toEqual([kind, (amount as number) * 100, sub]);
  });
  it('dos movimientos', () => {
    expect(drafts('Gasté 7000 en huevos y 5000 en verduras').map(d => [d.amountMinor, d.subcategoryId]))
      .toEqual([[700000, 'lacteos'], [500000, 'verdu']]);
  });
  it('tres movimientos', () => {
    const d = drafts('Gasté 7000 en huevos, 5000 en verduras y 70000 en nafta');
    expect(d.map(x => x.amountMinor)).toEqual([700000, 500000, 7000000]);
    expect(d.map(x => x.subcategoryId)).toEqual(['lacteos', 'verdu', 'comb']);
  });
});

describe('importes', () => {
  it.each([
    ['gasté 70 mil en nafta', 70000], ['gasté 70.000 en nafta', 70000], ['gasté $70000 en nafta', 70000],
    ['gasté 70k en nafta', 70000], ['gasté 70 lucas en nafta', 70000], ['pagué 1,5 millones de alquiler', 1500000],
    ['pagué un 1 millón 200 mil de alquiler', 1200000], ['gasté 12 mil 500 en el super', 12500],
    ['gasté 1.234,50 en farmacia', 1234.5], ['compré 2 kilos de pan 3000', 3000],
    ['gasté 7 mil y medio en carne', 7500], ['compré leche y huevos por 9000', 9000],
  ])('%s → %d', (msg, v) => expect(one(msg).amountMinor).toBe(Math.round(v * 100)));
  it('dólares', () => {
    expect(one('compré 100 dólares')).toMatchObject({ currency: 'USD', amountMinor: 10000, kind: 'saving' });
    expect(one('pagué usd 20 de netflix')).toMatchObject({ currency: 'USD', subcategoryId: 'susc' });
  });
  it('sin separador', () => expect(drafts('gasté 7000 en huevos 5000 en verduras')).toHaveLength(2));
});

describe('no inventar', () => {
  it.each(['gasté en nafta', 'no gasté 5000 en nada', 'voy a gastar 5000 en ropa', 'hola', 'gasté el 31/02 5000'])(
    '%s no registra', msg => expect(parseMessage(msg, ctx).every(r => r.type === 'ask' && r.options.length === 0)).toBe(true));
  it('número chico pregunta', () => {
    const [r] = parseMessage('nafta 70', ctx);
    expect(r.type).toBe('ask');
    if (r.type === 'ask') expect(r.options.map(o => o.draft.amountMinor)).toEqual([7000000, 7000]);
  });
  it('transferencia a un tercero pregunta', () => expect(parseMessage('le transferí 5000 a Juan', ctx)[0].type).toBe('ask'));
});

describe('fechas, medios y pendientes', () => {
  it('ayer', () => expect(one('ayer gasté 500 en pan').date).toBe('2026-12-11'));
  it('día y mes', () => expect(one('gasté 500 en pan el 3/12').date).toBe('2026-12-03'));
  it('fecha futura sin año es del año pasado', () => expect(one('gasté 500 en pan el 20 de diciembre').date).toBe('2025-12-20'));
  it('cuotas y crédito', () => expect(one('compré zapatillas 90000 en 6 cuotas')).toMatchObject({ installments: 6, payment: 'Crédito', amountMinor: 9000000, subcategoryId: 'calz' }));
  it('pendiente', () => expect(one('tengo que pagar 30000 de luz')).toMatchObject({ status: 'pending', subcategoryId: 'luz' }));
  it('aprende', () => {
    const d = parseMessage('gasté 5000 en lo de Pepe', { ...ctx, learned: { pepe: 'carne' } })[0];
    expect(d.type === 'draft' && d.draft.subcategoryId).toBe('carne');
  });
});

let n = 0;
const tx = (p: Partial<Tx>): Tx => ({
  id: String(n++), kind: 'expense', amountMinor: 100, currency: 'ARS', fxRate: null, categoryId: 'alim', subcategoryId: null,
  description: '', date: '2026-12-10', payment: null, status: 'done', installments: null, goalId: null,
  createdAt: '', updatedAt: '', version: 1, deletedAt: null, ...p,
});

describe('cálculos', () => {
  const txs = [
    tx({ kind: 'income', amountMinor: 1000, categoryId: null }), tx({ amountMinor: 300 }), tx({ kind: 'refund', amountMinor: 100 }),
    tx({ kind: 'transfer', amountMinor: 999 }), tx({ kind: 'card_payment', amountMinor: 999 }), tx({ kind: 'loan_in', amountMinor: 999 }),
    tx({ amountMinor: 999, deletedAt: 'x' }), tx({ amountMinor: 999, status: 'pending' }), tx({ currency: 'USD', amountMinor: 100 }),
  ];
  it('transferencias, pagos de tarjeta, préstamos, borrados y pendientes no cuentan', () => {
    const s = summarize(txs, '2026-12-01', '2026-12-31');
    expect([s.income, s.expense, s.balance, s.missingFx]).toEqual([1000, 200, 800, 1]);
  });
  it('usa la cotización guardada', () =>
    expect(summarize([tx({ currency: 'USD', amountMinor: 100, fxRate: 1650 })], '2026-12-01', '2026-12-31').expense).toBe(165000));
  it('semana anterior comparable', () =>
    expect(periods('2026-12-09', 'week')).toMatchObject({ from: '2026-12-07', prevFrom: '2026-11-30', prevTo: '2026-12-02' }));
  it('mes anterior más corto no se superpone', () => expect(periods('2026-03-31', 'month').prevTo).toBe('2026-02-28'));
  it('alerta de presupuesto', () => expect(budgetStatus([{ categoryId: 'alim', monthlyMinor: 220 }], txs, '2026-12-12')[0].alert).toBe(90));
  it('objetivo: gastar menos no cuenta como ahorro', () => {
    const g = { id: 'g', name: '', targetMinor: 1200, initialMinor: 200, monthlyMinor: 100, targetDate: null, priority: 1 };
    const p = goalPlan(g, [tx({ kind: 'saving', amountMinor: 100, goalId: 'g' }), tx({ amountMinor: 50 })], '2026-12-12');
    expect([p.saved, p.remaining, p.months]).toEqual([300, 900, 9]);
  });
});

describe('casos agregados', () => {
  it('día del mes suelto', () => expect(one('el 5 gasté 3000 en pan').date).toBe('2026-12-05'));
  it('cantidad ambigua pregunta', () => expect(parseMessage('2 empanadas 4000', ctx)[0].type).toBe('ask'));
});

describe('descripción y plata del mes', () => {
  it('no deja palabras sueltas', () => expect(drafts('Gasté 50 kg de harina a $25,000 y cuatro bandejas de huevo a $20,000')
    .map(d => [d.amountMinor, d.description])).toEqual([[2500000, '50 kg de harina'], [2000000, 'Cuatro bandejas de huevo']]));
  const spent = [tx({ amountMinor: 8000, date: '2026-12-03' })];
  it('avisa por niveles y calcula lo que queda', () => {
    const c = cashStatus({ '2026-12': 10000 }, spent, '2026-12-12')!;
    expect([c.left, c.level, c.runsOutDay]).toEqual([2000, 2, 15]);
    expect(cashStatus({ '2026-11': 8000 }, spent, '2026-12-12')).toMatchObject({ left: 0, level: 4, carried: true });
    expect(cashStatus({}, spent, '2026-12-12')).toBeNull();
  });
});

describe('asistente por reglas', () => {
  it('no confunde "gasté" con el rubro Gas', () => {
    const d = { txs: [], categories: defaultCategories(), budgets: [], goals: [], money: {} };
    expect(answerWithRules('¿cuánto gasté este mes?', d, '2026-12-12')).toContain('Gastos este mes');
    expect(answerWithRules('¿cuánto gasté en gas?', d, '2026-12-12')).toContain('En Gas');
  });
});

describe('tarjetas, préstamos y calendario', () => {
  it('primer vencimiento según cierre', () => {
    expect(firstDueDate('2026-12-12', 25, 10)).toBe('2027-01-10');
    expect(firstDueDate('2026-12-28', 25, 10)).toBe('2027-02-10');
    expect(firstDueDate('2026-12-01', 5, 20)).toBe('2026-12-20');
    expect(onDay('2027-02', 31)).toBe('2027-02-28');
  });
  it('cuotas, saldo, límite y deshacer el pago', () => {
    const plan = { id: 'p', type: 'card' as const, cardId: 'c', name: 'Tele', categoryId: 'hogar', installmentMinor: 1000, count: 3, firstDue: '2026-12-10', principalMinor: 3000, paid: { 0: 't1' }, skipped: 0 };
    const card = { id: 'c', name: 'Visa', limitMinor: 10000, closeDay: 25, dueDay: 10 };
    const paid = [{ id: 't1', deletedAt: null }] as never;
    expect(cardUsage(card, [plan], paid).available).toBe(8000);
    expect(cardUsage(card, [plan], [{ id: 't1', deletedAt: '2026-12-11' }] as never).available).toBe(7000);   // lo borré: vuelve a pendiente
    expect(cardUsage(card, [plan], []).available).toBe(8000);                                                  // lo pagó la otra persona
    expect(cardUsage(card, [{ ...plan, paid: { 0: '!t1' } }], []).available).toBe(7000);                        // la otra persona lo anuló
    expect(planDues(plan, paid).map(d => d.paid)).toEqual([true, false, false]);
    expect(committed({ plans: [{ ...plan, paid: {} }], recurring: [] }, [], '2027-01-05')).toBe(2000);
  });
  it('gasto fijo mensual desde que se cargó', () => {
    const r = { id: 'r', name: 'Alquiler', amountMinor: 500, categoryId: 'alq', day: 5, since: '2026-12', paid: {} };
    expect(dues({ plans: [], recurring: [r] }, [], '2026-10-01', '2027-01-31').map(d => d.date)).toEqual(['2026-12-05', '2027-01-05']);
  });
});

describe('asistente: dólar, ayuda y registros', () => {
  const tx = { id: 'a', kind: 'expense', amountMinor: 700000, currency: 'ARS', fxRate: null, categoryId: 'alim', subcategoryId: 'lacteos', description: 'Huevos', date: '2026-12-12', status: 'done', deletedAt: null, createdAt: '2026-12-12T10:00:00Z', goalId: null };
  const d = { txs: [tx] as never, categories: defaultCategories(), budgets: [], goals: [], money: {}, rates: { USD: { sell: 1655, buy: 1605, from: 'Banco Nación', at: '2026-12-12' } } };
  const ask = (q: string) => reply(q, d, '2026-12-12')!;
  it('cotización y conversión', () => {
    expect(ask('¿a cuánto está el dólar?').text).toContain('1.655');
    expect(ask('cuando está el dolar').kind).toBe('rate');
    expect(ask('cuánto son 100 dólares').text).toContain('165.500');
    expect(ask('200.000 pesos en dólares').text).toContain('120,85');
  });
  it('dónde está y cómo se usa', () => {
    expect(ask('¿dónde están los candados?').go?.view).toBe('group');
    expect(ask('cómo exporto a pdf').text).toContain('Informe');
    expect(ask('como cargo una tarjeta').go?.view).toBe('cards');
    expect(ask('¿Dónde gasté más?').kind).toBe('money');
  });
  it('preguntas sobre los registros', () => {
    expect(ask('cuánto gasté en huevos').text).toContain('7.000');
    expect(ask('cuánto gasté hoy').text).toContain('7.000');
    expect(ask('mis últimos movimientos').text).toContain('Huevos');
    expect(ask('¿cómo vamos este mes?').text).toContain('gastos');
    expect(ask('cuánto debo de la tarjeta').text).toContain('No hay tarjetas');
  });
});

describe('entender cualquier forma de preguntar', () => {
  const d = { txs: [], categories: defaultCategories(), budgets: [], goals: [], money: {} };
  it('modismos sin modelo', () => {
    expect(answerWithRules('cuánta guita se me fue este mes', d, '2026-12-12')).toContain('Gastos este mes');
    expect(answerWithRules('cuánto llevo gastado en morfi', d, '2026-12-12')).toContain('este mes');
  });
  it('consultas que devuelve el modelo', () => {
    expect(parseModel('CONSULTA: cuánto gasté este mes\n**CONSULTA:** qué vence este mes')).toEqual({ queries: ['cuánto gasté este mes', 'qué vence este mes'], rest: '' });
    expect(parseModel('Te conviene esperar.')).toEqual({ queries: [], rest: 'Te conviene esperar.' });
  });
  it('sin red detectada y sin modelo usa el online', () => {
    const s = { mode: 'auto' as const, online: 'gemini' as const, manual: 'rules' as const, localModel: 'qwen' };
    const ready = { rules: true, local: false, gemini: true, zai: false };
    expect(chooseProvider(s, 'unknown', ready).provider).toBe('gemini');
    expect(chooseProvider(s, 'cellular', ready).provider).toBe('rules');
  });
});

describe('medio de pago', () => {
  const cards = [{ id: 'v', name: 'Visa Nación', limitMinor: 1e8, closeDay: 25, dueDay: 10 }, { id: 'n', name: 'Naranja', limitMinor: 1e8, closeDay: 20, dueDay: 5 }];
  const one = (m: string) => { const r = parseMessage(m, { today: '2026-12-13', categories: defaultCategories() })[0]; if (r.type !== 'draft') throw new Error('sin borrador'); return r.draft; };
  it('pregunta solo cuando no se dijo cómo se pagó', () => {
    expect(needsPayment(one('gasté 5000 en pan'))).toBe(true);
    expect(needsPayment(one('gasté 5000 en pan en efectivo'))).toBe(false);
    expect(one('gasté 5000 en pan con débito').payment).toBe('Débito');
    expect(one('gasté 5000 en pan con tarjeta').payment).toBe('Crédito');
    expect(needsPayment(one('cobré 100000 de sueldo'))).toBe(false);
  });
  it('reconoce la tarjeta nombrada sin confundir la fruta', () => {
    expect(findCard('compré una campera 60000 con la visa nación', cards)?.id).toBe('v');
    expect(findCard('compré naranja 5000', cards)).toBeNull();
    expect(cleanDescription('Campera con la Visa Nación', cards[0])).toBe('Campera');
  });
  it('arma las cuotas en la tarjeta', () => {
    const p = planFromDraft(one('compré una campera 60000 en 3 cuotas'), cards[0], 'p', null, 'Ropa')!;
    expect([p.count, p.installmentMinor, p.principalMinor, p.firstDue]).toEqual([3, 2000000, 6000000, '2027-01-10']);
  });
  it('acepta la respuesta escrita', () => {
    expect(typedPayment('en efectivo', cards)).toEqual({ payment: 'Efectivo', cardId: null });
    expect(typedPayment('con la naranja', cards)).toEqual({ payment: 'Crédito', cardId: 'n' });
    expect(typedPayment('gasté 500 en efectivo', cards)).toBeNull();
  });
});

describe('gráficas según lo elegido', () => {
  it('semana por día, mes por semana y período según el largo', () => {
    expect(chartBuckets('week', '2026-12-07', '2026-12-13').list.map(b => b.label)).toEqual(['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']);
    expect(chartBuckets('month', '2026-12-01', '2026-12-31').list.map(b => b.full)).toEqual(['del 1/12 al 6/12', 'del 7/12 al 13/12', 'del 14/12 al 20/12', 'del 21/12 al 27/12', 'del 28/12 al 31/12']);
    expect(chartBuckets('custom', '2026-12-01', '2026-12-13').list).toHaveLength(13);
    expect(chartBuckets('custom', '2026-01-15', '2026-06-10').unit).toBe('mes');
    expect(chartBuckets('custom', '2026-12-10', '2026-12-01').list).toEqual([]);
  });
});
