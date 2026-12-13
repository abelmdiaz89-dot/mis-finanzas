// Medio de pago: efectivo, débito, transferencia o tarjeta. Una compra con tarjeta va a la cuenta de la
// tarjeta y se descuenta cuando se paga (así no se resta dos veces de los ingresos).
import { firstDueDate, type Card, type Plan } from './agenda';
import { strip, type Draft } from './parser';

export const needsPayment = (d: Draft) => d.kind === 'expense' && d.status === 'done' && !d.payment;
export const isCredit = (d: Draft) => d.kind === 'expense' && d.status === 'done' && d.payment === 'Crédito';

const esc = (s: string) => strip(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const named = (name: string) => new RegExp(`\\bcon (la |el |mi )?(tarjeta )?${esc(name)}(?![a-z0-9])`);

/** La tarjeta nombrada en la frase ("con la Visa Nación"). Sin nombrarla, sirve si hay una sola. */
export function findCard(text: string, cards: Card[]): Card | null {
  const t = strip(text).replace(/\s+/g, ' ');
  const hits = cards.filter(c => named(c.name).test(t));
  if (hits.length) return hits.sort((a, b) => b.name.length - a.name.length)[0];
  return null;
}
export const mentionsCard = (text: string, cards: Card[]) => findCard(text, cards) !== null;

/** Saca "con la <tarjeta>" de la descripción. */
export function cleanDescription(description: string, card: Card): string {
  const plain = strip(description);
  const m = plain.length === description.length ? named(card.name).exec(plain) : null;
  const out = m ? (description.slice(0, m.index) + description.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim() : description;
  return out;
}

/** Compra con tarjeta -> cuotas en esa tarjeta. null si está en moneda extranjera sin cotización. */
export function planFromDraft(d: Draft, card: Card, id: string, rate: number | null, fallbackName: string): Plan | null {
  const total = d.currency === 'ARS' ? d.amountMinor : rate ? Math.round(d.amountMinor * rate) : null;
  if (!total) return null;
  const count = Math.min(Math.max(1, d.installments ?? 1), 360);
  return {
    id, type: 'card', cardId: card.id, name: cleanDescription(d.description, card) || fallbackName,
    categoryId: d.subcategoryId ?? 'varios', installmentMinor: Math.round(total / count), count,
    firstDue: firstDueDate(d.date, card.closeDay, card.dueDay), principalMinor: total, paid: {}, skipped: 0,
  };
}

/** Respuesta escrita a "¿Cómo lo pagaste?". Solo si el mensaje entero es un medio de pago. */
export function typedPayment(text: string, cards: Card[]): { payment: string; cardId: string | null } | null {
  const t = strip(text).replace(/[.!]/g, '').replace(/\s+/g, ' ').trim().replace(/^(fue |lo pague |pague )?(en |con |por )?(la |el |mi )?/, '');
  if (t === 'efectivo') return { payment: 'Efectivo', cardId: null };
  if (/^(tarjeta de )?debito$/.test(t)) return { payment: 'Débito', cardId: null };
  if (/^(transferencia|mercado pago|mp)$/.test(t)) return { payment: 'Transferencia', cardId: null };
  const card = cards.find(c => strip(c.name) === t || `tarjeta ${strip(c.name)}` === t);
  if (card) return { payment: 'Crédito', cardId: card.id };
  if (/^(tarjeta|credito|tarjeta de credito)$/.test(t)) return { payment: 'Crédito', cardId: null };
  return null;
}
