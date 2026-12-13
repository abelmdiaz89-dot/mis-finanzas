import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';

const SIZE = 48, KEY = 'finanzas-fab';
interface Pos { x: number; y: number }   // fracción del espacio libre, así sirve al girar la pantalla

const clamp = (v: number) => Math.min(1, Math.max(0, v));
function read(): Pos | null {
  try { const p = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return p && isFinite(p.x) && isFinite(p.y) ? p : null; } catch { return null; }
}

/** Arrastrar mueve el botón y recuerda el lugar; un toque sin mover lo abre. */
export function useDraggable(onTap: () => void, onStart?: () => void) {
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
  const style: CSSProperties = pos
    ? { left: clamp(pos.x) * (window.innerWidth - SIZE), top: `clamp(var(--sat), ${clamp(pos.y) * (window.innerHeight - SIZE)}px, calc(100dvh - ${SIZE}px - var(--sab)))`, right: 'auto', bottom: 'auto' } : {};
  return {
    style,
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
      if (!s.moved) onStart?.();
      s.moved = true;
      setPos({ x: clamp((s.left + dx) / (window.innerWidth - SIZE)), y: clamp((s.top + dy) / (window.innerHeight - SIZE)) });
    },
    onPointerUp: () => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      if (!s.moved) return onTap();
      setPos(p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* no se recuerda */ } return p; });
    },
    onPointerCancel: () => { start.current = null; },
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(); } },
  };
}
