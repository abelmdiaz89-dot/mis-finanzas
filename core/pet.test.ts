import { describe, expect, it } from 'vitest';
import { lesson, habits } from './habits';
import { classify } from './parser';
import { defaultCategories } from './categories';
import { ACTIONS, changed, newPet, order, PET_DEFAULTS, pick, react, settle, start, STAGES, tick, touch, type Action, type Pet, type PetState } from './pet';

let seed = 1;
const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const world = (now: number, extra = {}) => ({ now, space: true, still: false, rng, ...extra });
function run(seconds: number, prefs = PET_DEFAULTS, extra = {}, p: Pet = newPet(0)) {
  const seen: Action[] = [], states = new Set<PetState>();
  for (let t = 250; t <= seconds * 1000; t += 250) {
    const next = tick(p, prefs, world(t, extra));
    if (next !== p) { seen.push(next.action); states.add(next.state); }
    p = next;
  }
  return { p, seen, states };
}

describe('evolución', () => {
  it('pasa por tranquilidad, aburrimiento, brazos, piernas y actividades', () => {
    expect(run(STAGES.calm).p).toMatchObject({ arms: false, legs: false });
    expect(run(STAGES.arms + 10).p).toMatchObject({ arms: true, legs: false });
    expect(run(STAGES.legs + 10).p).toMatchObject({ arms: true, legs: true });
    const long = run(1500);
    for (const s of ['NORMAL', 'OBSERVANDO', 'ABURRIDO', 'DESARROLLANDO_EXTREMIDADES', 'CAMINANDO', 'JUGANDO', 'ESTUDIANDO', 'ESCALANDO', 'DESCANSANDO', 'DURMIENDO'] as PetState[]) expect(long.states, s).toContain(s);
    expect(long.seen.indexOf('brazos')).toBeLessThan(long.seen.indexOf('piernas'));
    long.seen.forEach((a, i) => { if (a !== 'quieto' && a !== 'despertar' && i) expect(long.seen[i - 1]).not.toBe(a); });
  });
  it('respeta la configuración', () => {
    expect(run(600, { ...PET_DEFAULTS, discreet: true }).p).toMatchObject({ arms: false, legs: false });
    expect(run(600, { ...PET_DEFAULTS, animations: false }).states).toEqual(new Set(['NORMAL']));
    for (const extra of [{ still: true }, { space: false }]) expect(run(900, PET_DEFAULTS, extra).seen.filter(a => ACTIONS[a].travel)).toEqual([]);
    expect(run(STAGES.arms * 0.5 + 10, { ...PET_DEFAULTS, frequency: 'mucha' }).p.arms).toBe(true);
    expect(run(STAGES.arms + 10, { ...PET_DEFAULTS, frequency: 'poca' }).p.arms).toBe(false);
  });
  it('lo que se interrumpe seguido aparece menos', () => {
    const p = { ...newPet(0), arms: true, legs: true };
    const count = (d: Record<string, number>) => Array.from({ length: 2000 }, () => pick(['saltar', 'jugar'], p, { ...PET_DEFAULTS, dislikes: d }, world(0))).filter(a => a === 'saltar').length;
    expect(count({ saltar: 10 })).toBeLessThan(count({}) / 2);
  });
});

describe('contacto', () => {
  it('desde cualquier estado vuelve al original', () => {
    for (const action of Object.keys(ACTIONS) as Action[]) {
      const before = start({ ...newPet(0), arms: true, legs: true }, action, 1000);
      let p = touch(before, 1100, rng);
      expect(p.state, action).toBe('INTERACTUANDO');
      p = tick(p, PET_DEFAULTS, world(3000));
      expect(p.state, action).toBe('REINICIANDO');
      expect(p).toMatchObject({ arms: false, legs: false, idleSince: 1100 });
      p = tick(p, PET_DEFAULTS, world(5000));
      expect(p).toMatchObject({ state: 'NORMAL', face: 'normal' });
      expect(changed(p)).toBe(false);
    }
  });
  it('se enoja si lo tocan muchas veces seguidas', () => {
    let p = newPet(0);
    for (let i = 1; i <= 4; i++) p = touch(p, i * 500, rng);
    expect(p.state).toBe('ENOJADO');
  });
  it('reacciona al contexto sin pisar el contacto, y deja de moverse si usan la app', () => {
    const p = { ...newPet(0), arms: true, legs: true };
    expect(react(p, 'meta', 0).action).toBe('festejar');
    expect(react(p, 'presupuesto', 0).face).toBe('preocupado');
    expect(react(p, 'estadisticas', 0).state).toBe('ESTUDIANDO');
    const t = touch(p, 0, rng);
    expect(react(t, 'gasto', 10)).toBe(t);
    expect(settle(start(p, 'caminar', 0), 10).action).toBe('observar');
  });
});

describe('pedidos', () => {
  it('entiende órdenes cortas y no las confunde con gastos o preguntas', () => {
    expect(order('Hacé malabares')).toBe('malabares');
    expect(order('che robot, caminá un poco')).toBe('caminar');
    expect(order('¡Enojate!')).toBe('enojarse');
    expect(order('aburrite porfa')).toBe('aburrirse');
    for (const t of ['gasté 500 en juguetes', 'jugo 800', '¿cómo vamos?', 'baile 3000']) expect(order(t), t).toBeNull();
  });
});

describe('aprender', () => {
  const cats = defaultCategories();
  it('aprende palabras', () => {
    const l = lesson('Aprendé que birra es bebidas', cats);
    expect(l).toMatchObject({ words: ['birra'], categoryId: 'bebidas' });
    expect(classify('birra', { today: '2026-01-01', categories: cats, learned: { birra: 'bebidas' } }).subcategoryId).toBe('bebidas');
    expect(lesson('acordate que el gimnasio va en salud', cats)).toMatchObject({ words: ['gimnasio'] });
    expect(lesson('aprendé que x1 es zzz', cats)).toBe('sin categoria');
    expect(lesson('¿qué aprendiste?', cats)).toBeNull();
  });
  it('no saca hábitos con pocos datos', () => expect(habits([], '2026-05-01', String)).toEqual([]));
});
