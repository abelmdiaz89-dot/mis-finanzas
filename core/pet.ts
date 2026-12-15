// La mascota: máquina de estados. No toca la pantalla ni las finanzas; solo decide qué hace y cuándo.
export type PetState = 'NORMAL' | 'OBSERVANDO' | 'ABURRIDO' | 'DESARROLLANDO_EXTREMIDADES' | 'CAMINANDO' | 'JUGANDO' | 'ESTUDIANDO'
  | 'ESCALANDO' | 'DESCANSANDO' | 'DURMIENDO' | 'MAREADO' | 'ENOJADO' | 'INTERACTUANDO' | 'REINICIANDO';
export type Face = 'normal' | 'sonrisa' | 'sorpresa' | 'bostezo' | 'preocupado' | 'enojado' | 'dormido' | 'concentrado' | 'risa' | 'mareado' | 'aburrido';
export type Action = 'quieto' | 'parpadear' | 'mirarIzq' | 'mirarDer' | 'mirarAbajo' | 'cabeza' | 'explorar' | 'postura' | 'bostezar' | 'suspirar' | 'esperar'
  | 'brazos' | 'piernas' | 'caminar' | 'correr' | 'sentarse' | 'estirarse' | 'saltar' | 'jugar' | 'escalar' | 'colgarse' | 'estudiar' | 'bailar'
  | 'dormir' | 'despertar' | 'saludar' | 'sonreir' | 'sorprender' | 'saltito' | 'mirar' | 'festejar' | 'preocuparse' | 'enojarse' | 'observar' | 'volver' | 'divertirse' | 'marearse' | 'volar' | 'malabares' | 'aplaudir' | 'aburrirse' | 'impacientarse';
export interface PetPrefs { animations: boolean; talk: boolean; move: boolean; frequency: 'poca' | 'normal' | 'mucha'; discreet: boolean; dislikes: Record<string, number> }
export const PET_DEFAULTS: PetPrefs = { animations: true, talk: true, move: true, frequency: 'normal', discreet: false, dislikes: {} };
export interface Pet {
  state: PetState; action: Action; face: Face;
  arms: boolean; legs: boolean;
  idleSince: number;      // última vez que tocaron al asistente
  until: number;          // hasta cuándo dura lo que hace
  history: Action[];
  taps: number[];
}
export type Context = 'gasto' | 'ingreso' | 'ahorro' | 'meta' | 'presupuesto' | 'estadisticas' | 'escribiendo';
export interface World { now: number; space: boolean; still: boolean; rng: () => number }   // still: sin movimiento (preferencia o accesibilidad)

export const newPet = (now: number): Pet => ({ state: 'NORMAL', action: 'quieto', face: 'normal', arms: false, legs: false, idleSince: now, until: now + 4000, history: [], taps: [] });

/** Segundos sin tocarlo para cada etapa. */
export const STAGES = { calm: 8, bored: 25, arms: 45, legs: 60, free: 75 };
export const factor = (p: PetPrefs) => (p.frequency === 'poca' ? 2 : p.frequency === 'mucha' ? 0.5 : 1);

interface Spec { state: PetState; face: Face; secs: number; needs?: 'arms' | 'legs'; travel?: boolean }
export const ACTIONS: Record<Action, Spec> = {
  quieto: { state: 'NORMAL', face: 'normal', secs: 5 }, parpadear: { state: 'NORMAL', face: 'normal', secs: 1 },
  mirarIzq: { state: 'OBSERVANDO', face: 'normal', secs: 2.5 }, mirarDer: { state: 'OBSERVANDO', face: 'normal', secs: 2.5 },
  mirarAbajo: { state: 'ABURRIDO', face: 'normal', secs: 3 }, cabeza: { state: 'OBSERVANDO', face: 'normal', secs: 3 },
  explorar: { state: 'OBSERVANDO', face: 'sonrisa', secs: 4 }, postura: { state: 'NORMAL', face: 'normal', secs: 3 },
  bostezar: { state: 'ABURRIDO', face: 'bostezo', secs: 3 }, suspirar: { state: 'ABURRIDO', face: 'normal', secs: 3 }, esperar: { state: 'ABURRIDO', face: 'normal', secs: 4 },
  brazos: { state: 'DESARROLLANDO_EXTREMIDADES', face: 'sorpresa', secs: 4 }, piernas: { state: 'DESARROLLANDO_EXTREMIDADES', face: 'sorpresa', secs: 4 },
  caminar: { state: 'CAMINANDO', face: 'sonrisa', secs: 6, needs: 'legs', travel: true }, correr: { state: 'CAMINANDO', face: 'sonrisa', secs: 3, needs: 'legs', travel: true },
  escalar: { state: 'ESCALANDO', face: 'concentrado', secs: 9, needs: 'legs', travel: true }, colgarse: { state: 'ESCALANDO', face: 'sonrisa', secs: 7, needs: 'arms', travel: true },
  sentarse: { state: 'DESCANSANDO', face: 'normal', secs: 8, needs: 'legs' }, estirarse: { state: 'DESCANSANDO', face: 'bostezo', secs: 3, needs: 'arms' },
  saltar: { state: 'JUGANDO', face: 'sonrisa', secs: 3, needs: 'legs' }, jugar: { state: 'JUGANDO', face: 'sonrisa', secs: 8, needs: 'arms' },
  bailar: { state: 'JUGANDO', face: 'sonrisa', secs: 6, needs: 'legs' }, estudiar: { state: 'ESTUDIANDO', face: 'concentrado', secs: 9, needs: 'arms' },
  dormir: { state: 'DURMIENDO', face: 'dormido', secs: 14 }, despertar: { state: 'OBSERVANDO', face: 'sorpresa', secs: 2 },
  saludar: { state: 'INTERACTUANDO', face: 'sonrisa', secs: 1.2 }, sonreir: { state: 'INTERACTUANDO', face: 'sonrisa', secs: 1 },
  sorprender: { state: 'INTERACTUANDO', face: 'sorpresa', secs: 1 }, saltito: { state: 'INTERACTUANDO', face: 'sonrisa', secs: 0.8 }, mirar: { state: 'INTERACTUANDO', face: 'normal', secs: 1 },
  festejar: { state: 'JUGANDO', face: 'sonrisa', secs: 4 }, preocuparse: { state: 'OBSERVANDO', face: 'preocupado', secs: 5 },
  enojarse: { state: 'ENOJADO', face: 'enojado', secs: 4 }, observar: { state: 'OBSERVANDO', face: 'normal', secs: 4 },
  volver: { state: 'REINICIANDO', face: 'normal', secs: 0.8 },
  divertirse: { state: 'JUGANDO', face: 'risa', secs: 2.5 }, marearse: { state: 'MAREADO', face: 'mareado', secs: 4 },
  volar: { state: 'JUGANDO', face: 'sorpresa', secs: 2 },
  malabares: { state: 'JUGANDO', face: 'sonrisa', secs: 9, needs: 'arms' }, aplaudir: { state: 'JUGANDO', face: 'risa', secs: 4, needs: 'arms' },
  aburrirse: { state: 'ABURRIDO', face: 'aburrido', secs: 6 }, impacientarse: { state: 'ENOJADO', face: 'enojado', secs: 4, needs: 'legs' },
};

const POOL = {
  awake: ['quieto', 'quieto', 'quieto', 'parpadear', 'mirarIzq', 'mirarDer'],
  calm: ['quieto', 'parpadear', 'mirarIzq', 'mirarDer', 'cabeza', 'explorar', 'postura'],
  bored: ['quieto', 'parpadear', 'mirarAbajo', 'bostezar', 'suspirar', 'esperar', 'mirarIzq', 'aburrirse'],
  free: ['caminar', 'malabares', 'aplaudir', 'aburrirse', 'impacientarse', 'divertirse', 'correr', 'sentarse', 'estirarse', 'saltar', 'jugar', 'escalar', 'colgarse', 'estudiar', 'bailar', 'dormir', 'bostezar', 'explorar', 'quieto'],
} satisfies Record<string, Action[]>;

export function start(p: Pet, action: Action, now: number): Pet {
  const s = ACTIONS[action];
  return { ...p, action, state: s.state, face: s.face, until: now + s.secs * 1000, history: [...p.history, action].slice(-4) };
}

/** Elige sin repetir las dos últimas; lo que se interrumpe seguido sale menos. */
export function pick(pool: Action[], p: Pet, prefs: PetPrefs, w: World): Action {
  const fits = pool.filter(a => {
    const s = ACTIONS[a];
    if (s.needs === 'legs' && !p.legs) return false;
    if (s.needs === 'arms' && !p.arms) return false;
    return !(s.travel && (w.still || !w.space));
  });
  const fresh = fits.filter(a => a === 'quieto' || !p.history.slice(-2).includes(a));
  const list = fresh.length ? fresh : ['quieto' as Action];
  const weights = list.map(a => 1 / (1 + (prefs.dislikes[a] ?? 0) / 2));
  let r = w.rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) if ((r -= weights[i]) <= 0) return list[i];
  return list[list.length - 1];
}

/** Paso del reloj: termina lo que hacía y elige lo siguiente según cuánto hace que no lo tocan. */
export function tick(p: Pet, prefs: PetPrefs, w: World): Pet {
  if (w.now < p.until) return p;
  if (p.state === 'INTERACTUANDO' && (p.arms || p.legs || p.history.includes('volver'))) return start({ ...p, arms: false, legs: false }, 'volver', w.now);
  if (p.state === 'INTERACTUANDO' || p.state === 'REINICIANDO') return start({ ...p, history: [] }, 'quieto', w.now);
  if (!prefs.animations || prefs.discreet) return { ...start({ ...p, arms: false, legs: false }, w.rng() < 0.5 && prefs.animations ? 'parpadear' : 'quieto', w.now), until: w.now + 8000 };
  const idle = (w.now - p.idleSince) / 1000 / factor(prefs);
  if (p.action === 'dormir') return start(p, 'despertar', w.now);
  if (idle >= STAGES.arms && !p.arms) return start({ ...p, arms: true }, 'brazos', w.now);
  if (idle >= STAGES.legs && !p.legs) return start({ ...p, legs: true }, 'piernas', w.now);
  const stage = idle >= STAGES.free ? 'free' : idle >= STAGES.bored ? 'bored' : idle >= STAGES.calm ? 'calm' : 'awake';
  const next = start(p, pick(POOL[stage], p, prefs, w), w.now);
  // Antes de ser autónomo deja pausas: no se mueve todo el tiempo.
  const rest = stage === 'free' ? 1500 : stage === 'awake' ? 3000 : 2500;
  return { ...next, until: next.until + rest * factor(prefs) * w.rng() };
}

/** ¿Cambió su forma? (entonces el toque lo restaura en vez de abrir el chat). Con su forma original, un gesto no impide abrirlo. */
export const changed = (p: Pet) => p.arms || p.legs;

/** El contacto tiene prioridad: corta todo, reacciona y vuelve al original. */
export function touch(p: Pet, now: number, rng: () => number): Pet {
  const taps = [...p.taps.filter(t => now - t < 5000), now];
  const base = { ...p, idleSince: now, taps, history: changed(p) ? ['volver' as Action] : [] };
  if (taps.length >= 4) return start({ ...base, taps: [] }, 'enojarse', now);
  const hello: Action[] = p.state === 'DURMIENDO' ? ['sorprender'] : ['saludar', 'sonreir', 'mirar', 'saltito', 'sorprender'];
  return start(base, hello[Math.floor(rng() * hello.length) % hello.length], now);
}

/** Algo pasó en la app: reacciona sin perder su etapa. El contacto en curso no se interrumpe. */
export function react(p: Pet, c: Context, now: number): Pet {
  if (p.state === 'INTERACTUANDO' || p.state === 'REINICIANDO') return p;
  const action: Action = c === 'ahorro' || c === 'meta' ? 'festejar' : c === 'presupuesto' ? 'preocuparse' : c === 'estadisticas' ? (p.arms ? 'estudiar' : 'observar')
    : c === 'escribiendo' ? 'mirarAbajo' : c === 'ingreso' ? 'sonreir' : 'observar';
  const next = start(p, action, now);
  return action === 'sonreir' ? { ...next, state: 'OBSERVANDO' } : next;
}

/** El usuario sigue con la app: deja de moverse y no estorba (conserva su forma). */
export function settle(p: Pet, now: number): Pet {
  return ACTIONS[p.action].travel ? start(p, 'observar', now) : p;
}

export const restore = (now: number): Pet => ({ ...newPet(now), state: 'REINICIANDO', action: 'volver', until: now + 800 });

/** Pedidos cortos por chat: "hacé malabares", "caminá". Solo el mensaje entero, para no confundirlos con un gasto. */
const ORDERS: [RegExp, Action][] = [
  [/^(camina|caminar|pasea|anda a caminar)( un poco)?$/, 'caminar'], [/^(corre|correr)$/, 'correr'],
  [/^(hace |hacer |hacete |haceme )?(unos )?(malabares?|marabares)$/, 'malabares'], [/^(baila|bailar|bailate)( un poco)?$/, 'bailar'],
  [/^(salta|saltar)$/, 'saltar'], [/^(juga|jugar|juga un rato)$/, 'jugar'], [/^(aplaudi|aplaudir|aplaudime)$/, 'aplaudir'],
  [/^(dormi|dormite|dormir|anda a dormir)$/, 'dormir'], [/^(enojate|enojarte|hacete el enojado)$/, 'enojarse'],
  [/^(aburrite|aburrirte|hacete el aburrido)$/, 'aburrirse'], [/^(divertite|divertirte|reite|reir|reirte)$/, 'divertirse'],
  [/^(estudia|estudiar)$/, 'estudiar'], [/^(saluda|saludar|saludame)$/, 'saludar'], [/^(sentate|sentarte)$/, 'sentarse'],
  [/^(trepa|escala|escalar)$/, 'escalar'], [/^(colgate|colgarte)$/, 'colgarse'],
];
export function order(text: string): Action | null {
  const t = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^((che|robot|robotito|dale) )+/, '').replace(/ (por favor|porfa|robot)$/, '');
  return ORDERS.find(([re]) => re.test(t))?.[1] ?? null;
}
