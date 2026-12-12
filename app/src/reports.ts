// Informe semanal, mensual o por período en PDF y Excel. Las librerías se cargan solo al exportar.
import { active, addMonths, budgetStatus, goalPlan, monthEnd, recommendations, summarize, toARS } from '../../core/finance';
import { addDays } from '../../core/parser';
import { KIND_LABEL } from '../../core/types';
import { saveFile } from './save';
import { getState, today } from './store';
import { catName, money } from './ui';

export interface Range { from: string; to: string }
const day = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
// Las fuentes del PDF solo tienen Latin-1: se reemplazan signos y espacios que no existen ahí.
const latin = (s: string) => s.replace(/−/g, '-').replace(/[  ]/g, ' ').replace(/[^\x20-\xff\n]/g, '');

function data({ from, to }: Range) {
  const s = getState();
  const full = from.endsWith('-01') && to === monthEnd(from);
  const prevFrom = full ? addMonths(from, -1) : addDays(from, -(Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1));
  const prevTo = full ? monthEnd(prevFrom) : addDays(from, -1);
  const sum = summarize(s.txs, from, to), prev = summarize(s.txs, prevFrom, prevTo);
  const name = (id: string | null) => catName(s.categories, id) || 'Otros';
  const totals: [string, number, number][] = [['Ingresos', sum.income, prev.income], ['Gastos', sum.expense, prev.expense],
    ['Resultado', sum.balance, prev.balance], ['Apartado como ahorro', sum.saved, prev.saved]];
  const cats = [...sum.byCategory].sort((a, b) => b[1] - a[1])
    .map(([id, v]) => [name(id), v, prev.byCategory.get(id) ?? 0] as [string, number, number]);
  const budgets = full ? budgetStatus(s.budgets, s.txs, to).map(b => [name(b.categoryId), b.monthlyMinor, b.spent] as [string, number, number]) : [];
  const goals = s.goals.map(g => [g.name, g.targetMinor, goalPlan(g, s.txs, today()).saved] as [string, number, number]);
  const moves = active(s.txs).filter(t => t.date >= from && t.date <= to).sort((a, b) => a.date.localeCompare(b.date))
    .map(t => ({ t, cat: name(t.categoryId), ars: toARS(t) }));
  const tips = recommendations(s.txs, today(), name).map(r => `${r.text} (${r.data})`);
  return { totals, cats, budgets, goals, moves, tips, missing: sum.missingFx, period: `${day(from)} al ${day(to)}` };
}

export async function pdfReport(range: Range): Promise<string> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const d = data(range), doc = new jsPDF();
  let y = 18;
  doc.setFontSize(18); doc.text('Informe financiero', 14, y);
  doc.setFontSize(10); doc.text(`Período: ${d.period}`, 14, y += 7);
  const table = (title: string, head: string[], body: string[][]) => {
    if (!body.length) return;
    y += 10;
    if (y > 260) { doc.addPage(); y = 18; }
    doc.setFontSize(12); doc.text(latin(title), 14, y);
    autoTable(doc, { startY: y + 3, head: [head], body: body.map(r => r.map(latin)), styles: { fontSize: 9 }, headStyles: { fillColor: [31, 111, 92] } });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  };
  table('Resumen', ['Concepto', 'Período', 'Anterior'], d.totals.map(([a, b, c]) => [a, money(b), money(c)]));
  table('Gastos por categoría', ['Categoría', 'Período', 'Anterior'], d.cats.map(([a, b, c]) => [a, money(b), money(c)]));
  table('Presupuestos', ['Categoría', 'Presupuesto', 'Gastado'], d.budgets.map(([a, b, c]) => [a, money(b), money(c)]));
  table('Objetivos', ['Objetivo', 'Meta', 'Juntado'], d.goals.map(([a, b, c]) => [a, money(b), money(c)]));
  table('Recomendaciones (calculadas sobre los datos de hoy)', ['Sugerencia'], d.tips.map(t => [t]));
  table('Movimientos', ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Importe'],
    d.moves.map(({ t, cat }) => [day(t.date), KIND_LABEL[t.kind], cat, t.description, money(t.amountMinor, t.currency)]));
  if (d.missing) { doc.setFontSize(9); doc.text(`${d.missing} movimiento(s) sin cotización no están sumados.`, 14, Math.min(y + 8, 285)); }
  return saveFile(`informe ${range.from} a ${range.to}.pdf`, doc.output('blob'));
}

export async function excelReport(range: Range): Promise<string> {
  const { default: write } = await import('write-excel-file/browser');
  const d = data(range);
  const h = (...v: string[]) => v.map(value => ({ value, fontWeight: 'bold' as const }));
  const n = (v: number) => ({ value: v / 100, type: Number, format: '#,##0.00' });
  const rows = (list: [string, number, number][]) => list.map(([a, b, c]) => [{ value: a }, n(b), n(c)]);
  const blob = await write([
    { sheet: 'Resumen', columns: [{ width: 30 }, { width: 16 }, { width: 16 }],
      data: [h(`Período ${d.period}`), h('Concepto', 'Período', 'Anterior'), ...rows(d.totals), [], h('Categoría', 'Período', 'Anterior'), ...rows(d.cats),
        [], h('Presupuesto', 'Monto', 'Gastado'), ...rows(d.budgets), [], h('Objetivo', 'Meta', 'Juntado'), ...rows(d.goals)] },
    { sheet: 'Movimientos', columns: [{ width: 12 }, { width: 16 }, { width: 18 }, { width: 34 }, { width: 14 }, { width: 8 }, { width: 14 }],
      data: [h('Fecha', 'Tipo', 'Categoría', 'Descripción', 'Importe', 'Moneda', 'En pesos'),
        // Las celdas de texto no se interpretan como fórmulas.
        ...d.moves.map(({ t, cat, ars }) => [{ value: day(t.date) }, { value: KIND_LABEL[t.kind] }, { value: cat }, { value: t.description, type: String },
          n(t.amountMinor), { value: t.currency }, ars === null ? { value: 'sin cotización' } : n(ars)])] },
  ]).toBlob();
  return saveFile(`informe ${range.from} a ${range.to}.xlsx`, blob);
}
