// Física de la mascota: cuánto la sacudieron y cómo rebota cuando la lanzan. Sin pantalla, para poder probarlo.
export interface Sample { x: number; y: number; t: number }   // px y milisegundos

/** Idas y vueltas (cambios de dirección con un recorrido de 18 px o más) en los últimos 1,5 s. */
export function reversals(samples: Sample[]): number {
  const last = samples[samples.length - 1];
  if (!last) return 0;
  const recent = samples.filter(s => last.t - s.t <= 1500);
  const count = (axis: 'x' | 'y') => {
    let dir = 0, edge = recent[0][axis], n = 0;
    for (const s of recent) {
      const d = s[axis] - edge;
      if (!dir) { if (Math.abs(d) >= 18) { dir = Math.sign(d); edge = s[axis]; } }
      else if (Math.sign(d) === dir) edge = s[axis];
      else if (Math.abs(d) >= 18) { dir = -dir; edge = s[axis]; n++; }
    }
    return n;
  };
  return Math.max(count('x'), count('y'));
}

export type Shaken = 'divertirse' | 'marearse' | 'enojarse';
/** Poco lo divierte, más lo marea, y si lo marean otra vez enseguida se enoja. */
export function shaken(turns: number, dizzyBefore: number): Shaken | null {
  if (turns >= 7) return dizzyBefore >= 1 ? 'enojarse' : 'marearse';
  return turns >= 3 ? 'divertirse' : null;
}

/** Velocidad al soltarlo (px/s), según los últimos 100 ms. */
export function velocity(samples: Sample[], now: number): { vx: number; vy: number } {
  const recent = samples.filter(s => now - s.t <= 100);
  const a = recent[0], b = recent[recent.length - 1];
  if (!a || !b || b.t - a.t < 8) return { vx: 0, vy: 0 };
  const cap = (v: number) => Math.max(-2600, Math.min(2600, v));
  return { vx: cap(((b.x - a.x) / (b.t - a.t)) * 1000), vy: cap(((b.y - a.y) / (b.t - a.t)) * 1000) };
}
export const THROW = 600;   // desde esta velocidad es un lanzamiento; menos es soltarlo en un lugar

export interface Body { x: number; y: number; vx: number; vy: number }
export interface Box { minX: number; maxX: number; minY: number; maxY: number }

/** Avanza dt segundos: cae, rebota en los bordes perdiendo fuerza y queda quieto en el piso. */
export function step(b: Body, dt: number, box: Box): { body: Body; hit: boolean; done: boolean } {
  let { x, y, vx, vy } = b, hit = false;
  vy += 2200 * dt; x += vx * dt; y += vy * dt;
  if (x < box.minX) { x = box.minX; vx = Math.abs(vx) * 0.7; hit = true; }
  if (x > box.maxX) { x = box.maxX; vx = -Math.abs(vx) * 0.7; hit = true; }
  if (y < box.minY) { y = box.minY; vy = Math.abs(vy) * 0.7; hit = true; }
  if (y >= box.maxY) {
    y = box.maxY;
    if (vy > 180) { vy = -vy * 0.62; vx *= 0.85; hit = true; }
    else { vy = 0; vx *= Math.max(0, 1 - 6 * dt); }
  }
  const done = y === box.maxY && vy === 0 && Math.abs(vx) < 15;
  return { body: { x, y, vx, vy }, hit, done };
}
