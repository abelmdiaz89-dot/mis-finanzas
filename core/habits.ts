// Lo que la app aprende de los hábitos: solo cuenta lo registrado, sin inventar.
import { parseMessage, strip } from './parser';
import type { Category, Tx } from './types';

const DAYS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
const top = <T>(list: T[]): [T, number] | null => {
  const n = new Map<T, number>();
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0] ?? null;
};

export function habits(txs: Tx[], today: string, catName: (id: string | null) => string): string[] {
  const from = new Date(Date.parse(today) - 90 * 864e5).toISOString().slice(0, 10);
  const list = txs.filter(t => !t.deletedAt && t.kind === 'expense' && t.date >= from && t.date <= today);
  if (list.length < 5) return [];
  const out: string[] = [];
  const cat = top(list.map(t => t.categoryId));
  if (cat) out.push(`Lo que más anotan es ${catName(cat[0])} (${cat[1]} de ${list.length} gastos en 90 días).`);
  const day = top(list.map(t => new Date(`${t.date}T12:00:00Z`).getUTCDay()));
  if (day && day[1] / list.length >= 0.25) out.push(`Suelen gastar más veces los ${DAYS[day[0]]}.`);
  const pay = top(list.flatMap(t => (t.payment ? [t.payment] : [])));
  if (pay && pay[1] >= 3) out.push(`El medio de pago más usado es ${pay[0]}.`);
  return out;
}

export interface Lesson { words: string[]; categoryId: string; category: string }
/** "aprendé que birra va en bebidas" → la próxima vez clasifica solo. */
export function lesson(text: string, categories: Category[]): Lesson | 'sin categoria' | null {
  const m = /^\s*(?:aprend[eé]|acordate|record[aá]|sab[eé])\s+que\s+(.+?)\s+(?:es de|es|va en|son de|son|van en)\s+(.+?)\s*[.!]*$/i.exec(text);
  if (!m) return null;
  const clean = (s: string) => strip(s).replace(/^(?:el|la|los|las|un|una|categoria|rubro)\s+/, '').trim();
  const wanted = clean(m[2]);
  let cat = categories.find(c => strip(c.name) === wanted) ?? categories.find(c => strip(c.name).startsWith(wanted));
  if (!cat) {
    // También por las palabras que la app ya conoce ("supermercado", "nafta").
    const r = parseMessage(`gasté 1000 en ${wanted}`, { today: '2026-01-01', categories })[0];
    const d = r?.type === 'draft' ? r.draft : null;
    cat = d && d.categoryId !== 'otros' ? categories.find(c => c.id === d.subcategoryId) : undefined;
  }
  if (!cat) return 'sin categoria';
  if (!cat.parentId) cat = categories.find(c => c.parentId === cat!.id) ?? cat;
  const words = strip(m[1]).split(/[^a-z]+/).filter(w => w.length > 2 && !['los', 'las', 'del', 'una'].includes(w));
  return words.length ? { words, categoryId: cat.id, category: cat.name } : null;
}
