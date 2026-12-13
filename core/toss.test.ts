import { describe, expect, it } from 'vitest';
import { reversals, shaken, step, THROW, velocity, type Body, type Sample } from './toss';

const shake = (turns: number, ms = 100): Sample[] =>
  Array.from({ length: turns + 2 }, (_, i) => ({ x: i % 2 ? 160 : 100, y: 300, t: i * ms }));

describe('sacudir y lanzar', () => {
  it('cuenta las idas y vueltas recientes e ignora el temblor y el arrastre derecho', () => {
    expect(reversals(shake(4))).toBe(4);
    expect(reversals([0, 1, 2, 3, 4, 5].map(i => ({ x: 100 + (i % 2) * 8, y: 100, t: i * 50 })))).toBe(0);
    expect(reversals([0, 1, 2, 3].map(i => ({ x: 100 + i * 60, y: 100 + i * 40, t: i * 100 })))).toBe(0);
    expect(reversals(shake(8, 600))).toBeLessThan(3);      // vaivén lento: no es sacudir
  });
  it('divierte, marea y enoja según la intensidad', () => {
    expect(shaken(1, 0)).toBeNull();
    expect(shaken(4, 0)).toBe('divertirse');
    expect(shaken(8, 0)).toBe('marearse');
    expect(shaken(8, 1)).toBe('enojarse');
  });
  it('distingue lanzar de soltar', () => {
    const fast = [{ x: 0, y: 0, t: 0 }, { x: 60, y: 0, t: 60 }];
    expect(velocity(fast, 60).vx).toBeGreaterThan(THROW);
    expect(velocity(fast, 500)).toEqual({ vx: 0, vy: 0 });  // lo sostuvo quieto antes de soltar
  });
  it('rebota dentro de la pantalla y termina quieto en el piso', () => {
    const box = { minX: 4, maxX: 340, minY: 4, maxY: 600 };
    let b: Body = { x: 100, y: 100, vx: 1800, vy: -1200 }, hits = 0, done = false;
    for (let i = 0; i < 1000 && !done; i++) {
      const r = step(b, 1 / 60, box);
      b = r.body; done = r.done; if (r.hit) hits++;
      expect(b.x >= 4 && b.x <= 340 && b.y >= 4 && b.y <= 600).toBe(true);
    }
    expect(done).toBe(true); expect(hits).toBeGreaterThan(2); expect(b.y).toBe(600);
  });
});
