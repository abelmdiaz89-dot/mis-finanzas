import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';

const SIZE = 48, KEY = 'finanzas-fab';
interface Pos { x: number; y: number }   // fracción del espacio libre, así sirve al girar la pantalla

const clamp = (v: number) => Math.min(1, Math.max(0, v));
function read(): Pos | null {
  try { const p = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return p && isFinite(p.x) && isFinite(p.y) ? p : null; } catch { return null; }
}

/** Arrastrar mueve el botón y recuerda el lugar; un toque sin mover lo abre. */
export interface DragEvents {
  onStart?: () => void;
  onMove?: (x: number, y: number, t: number) => void;                  // puntero, mientras se arrastra
  onDrop?: (left: number, top: number, t: number) => boolean;          // true: se encarga quien escucha (lanzamiento)
}
export function useDraggable(onTap: () => void, events: DragEvents = {}) {
  const [pos, setPos] = useState(read);
  const [, redraw] = useState(0);
  const start = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  useEffect(() => {
    const f = () => redraw(n => n + 1);
    const reset = () => { try { localStorage.removeItem(KEY); } catch { /* nada */ } setPos(null); };
    window.addEventListener('resize', f);
    window.addEventListener('pet-reset', reset);
    return () => { window.removeEventListener('resize', f); window.removeEventListener('pet-reset', reset); };
  }, []);
  const place = (left: number, top: number) => setPos({ x: clamp(left / (window.innerWidth - SIZE)), y: clamp(top / (window.innerHeight - SIZE)) });
  const remember = () => setPos(p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* no se recuerda */ } return p; });
  const drop = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (!s.moved) return onTap();
    if (!events.onDrop?.(s.left + e.clientX - s.x, s.top + e.clientY - s.y, e.timeStamp)) remember();
  };
  const style: CSSProperties = pos
    ? { left: clamp(pos.x) * (window.innerWidth - SIZE), top: `clamp(var(--sat), ${clamp(pos.y) * (window.innerHeight - SIZE)}px, calc(100dvh - ${SIZE}px - var(--sab)))`, right: 'auto', bottom: 'auto' } : {};
  return {
    style, place, remember,
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      start.current = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent) => {
      const s = start.current;
      if (!s) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.moved && Math.hypot(dx, dy) < 8) return;
      if (!s.moved) events.onStart?.();
      s.moved = true;
      place(s.left + dx, s.top + dy);
      events.onMove?.(e.clientX, e.clientY, e.timeStamp);
    },
    onPointerUp: drop,
    onPointerCancel: (e: PointerEvent) => { if (start.current?.moved) drop(e); start.current = null; },
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(); } },
  };
}
