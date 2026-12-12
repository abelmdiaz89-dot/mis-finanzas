import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { committed, dues } from '../../core/agenda';
import { addDays } from '../../core/parser';
import { cashStatus } from '../../core/finance';
import { PREVIEW } from './env';
import { getState, today, update } from './store';
import { money } from './ui';

export async function askPermission(): Promise<boolean> {
  if (PREVIEW) return false;
  if (Capacitor.isNativePlatform()) return (await LocalNotifications.requestPermissions()).display === 'granted';
  return 'Notification' in window && (await Notification.requestPermission()) === 'granted';
}

async function systemNotify(title: string, body: string) {
  if (PREVIEW) return;
  try {
    if (Capacitor.isNativePlatform()) {
      if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
      await LocalNotifications.schedule({ notifications: [{ id: Date.now() % 2147483647, title, body }] });
    } else if ('Notification' in window && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(title, { body, icon: './icon-192.png', tag: 'plata-del-mes' });
      else new Notification(title, { body });
    }
  } catch { /* el aviso en pantalla se muestra igual */ }
}

/** Devuelve el texto del aviso solo cuando se cruza un nivel nuevo (50%, 25%, 10%, sin plata). */
export function checkCash(): string | null {
  const s = getState();
  const c = cashStatus(s.money, s.txs, today(), committed(s, s.txs, today()));
  if (!c) return null;
  const before = s.alerted[c.month] ?? 0;
  if (c.level === before) return null;
  update(x => ({ alerted: { ...x.alerted, [c.month]: c.level } }));
  if (c.level < before) return null;
  const title = c.level === 4 ? 'Te quedaste sin plata del mes' : `Queda ${Math.round(c.pct)}% de la plata del mes`;
  const body = c.level === 4 ? `Gastaste ${money(c.used)} de ${money(c.amount)}.` : `${money(c.left)} disponibles, ${money(c.perDayLeft)} por día.`;
  void systemNotify(title, body);
  return `${title}. ${body}`;
}

const DAY = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

/** Aviso al abrir la app: atrasados y lo que vence en los próximos 3 días. */
export function dueAlert(): string | null {
  const s = getState(), now = today();
  const list = dues(s, s.txs, '2000-01-01', addDays(now, 3)).filter(d => !d.paid);
  if (!list.length) return null;
  const text = list.slice(0, 3).map(d => `${d.name} ${money(d.amountMinor)} (${d.date < now ? 'vencido' : d.date === now ? 'hoy' : DAY(d.date)})`).join(' · ');
  const more = list.length > 3 ? ` y ${list.length - 3} más` : '';
  try {
    if (localStorage.getItem('finanzas-due') !== now) { localStorage.setItem('finanzas-due', now); void systemNotify('Vencimientos', text + more); }
  } catch { /* sin almacenamiento */ }
  return `Vencimientos: ${text}${more}.`;
}

/** En la app instalada deja programado el aviso del día anterior, así llega aunque esté cerrada. */
export async function scheduleDues() {
  if (PREVIEW || !Capacitor.isNativePlatform()) return;
  try {
    const old = (await LocalNotifications.getPending()).notifications.filter(n => n.id >= 1000 && n.id < 1100);
    if (old.length) await LocalNotifications.cancel({ notifications: old });
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
    const s = getState(), now = today();
    const next = dues(s, s.txs, addDays(now, 1), addDays(now, 60)).filter(d => !d.paid)
      .map(d => ({ d, at: new Date(`${addDays(d.date, -1)}T09:00:00`) })).filter(x => x.at.getTime() > Date.now()).slice(0, 50);
    if (next.length) await LocalNotifications.schedule({ notifications: next.map(({ d, at }, i) => (
      { id: 1000 + i, title: 'Vence mañana', body: `${d.name}: ${money(d.amountMinor)}`, schedule: { at } })) });
  } catch { /* se avisa igual al abrir la app */ }
}
