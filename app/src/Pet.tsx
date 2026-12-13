// La mascota flotante: el mismo robot de siempre, que cobra vida. La lógica está en core/pet.ts.
import { useCallback, useEffect, useRef, useState } from 'react';
import { budgetStatus, goalPlan, recommendations } from '../../core/finance';
import { habits } from '../../core/habits';
import { ACTIONS, changed, factor, newPet, react, restore, settle, start, tick, touch, type Context, type Face, type Pet as PetModel } from '../../core/pet';
import { shopAlerts } from '../../core/shop';
import { reversals, shaken, step, THROW, velocity, type Body, type Sample } from '../../core/toss';
import { useDraggable } from './drag';
import * as ss from './shop-store';
import { today, update, useStore } from './store';
import { catName, money } from './ui';

const MOUTH: Record<Face, string> = {
  normal: 'M19 30h10', sonrisa: 'M19 29q5 4 10 0', sorpresa: 'M24 28a2 2 0 1 0 .01 0', bostezo: 'M24 27c-4 0-4 6 0 6s4-6 0-6',
  preocupado: 'M19 31q5-4 10 0', enojado: 'M19 31q5-3 10 0', dormido: 'M21 30h6', concentrado: 'M21 30h6',
  risa: 'M18 28h12q-6 9-12 0', mareado: 'M18 31q3-3 6 0t6 0',
};
const BROWS: Partial<Record<Face, string>> = { enojado: 'M16 19l6 2M32 19l-6 2', preocupado: 'M16 21l6-2M32 21l-6-2' };

export function Robot({ face = 'normal' }: { face?: Face }) {
  return <svg viewBox="0 0 48 48" aria-hidden="true">
    <g className="neck" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round"><path d="M21 40h6" /></g>
    <g className="head">
      <g fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round">
        <rect x="12" y="16" width="24" height="19" rx="7" /><path d="M24 16v-5M7 23v6M41 23v6" /><path className="mouth" d={MOUTH[face]} />
        {BROWS[face] && <path d={BROWS[face]} strokeWidth="1.8" />}
      </g>
      <circle cx="24" cy="10" r="2.6" fill="#67e8f9" />
      <g className="look">{face === 'mareado'
        ? [19, 29].map(x => <path key={x} className="spiral" d={`M${x} 24a1 1 0 0 1 2 0a2 2 0 0 1-4 0a3 3 0 0 1 6 0`} fill="none" stroke="#67e8f9" strokeWidth="1.4" strokeLinecap="round" />)
        : <g className="eyes"><circle cx="19" cy="24" r="2.8" fill="#67e8f9" /><circle cx="29" cy="24" r="2.8" fill="#67e8f9" /></g>}</g>
    </g>
  </svg>;
}

const Limb = ({ x, y, side, kind }: { x: number; y: number; side: 'l' | 'r'; kind: 'arm' | 'leg' }) => {
  const s = side === 'l' ? -1 : 1;
  const d = kind === 'arm' ? `M0 0q${s * 11} 2 ${s * 11} 13` : `M0 -2q${s * 1} 9 ${s * 3} 17`;
  const end = kind === 'arm' ? [s * 11, 14] : [s * 4, 16];
  return <g transform={`translate(${x} ${y})`}><g className={`limb ${kind} ${side}`}>
    <path d={d} stroke="#8b93f8" strokeWidth="6.5" /><path d={d} stroke="#4f6fe8" strokeWidth="3.4" />
    {kind === 'arm' ? <circle cx={end[0]} cy={end[1]} r="3.4" fill="#67e8f9" stroke="#4f6fe8" strokeWidth="1" />
      : <path d={`M${end[0] - 2} ${end[1]}h${s > 0 ? 7 : 4}M${end[0] - (s > 0 ? 2 : 5)} ${end[1]}h3`} stroke="#67e8f9" strokeWidth="4" />}
  </g></g>;
};

// ---------- zonas libres ----------
const BLOCK = 'button,input,select,textarea,a,summary,label,nav,form,canvas,svg,img,.sheet,.bars,.tile,.record,.bubble,.meter,.cal,.alert';
function freeAt(x: number, y: number, self: Element): boolean {
  const box = { l: x - 12, r: x + 60, t: y - 4, b: y + 68 };              // cuerpo con brazos y piernas
  if (box.l < -12 || box.r > window.innerWidth + 12 || box.t < 0 || box.b > window.innerHeight) return false;
  for (let px = box.l + 4; px <= box.r - 4; px += 16) for (let py = box.t + 4; py <= box.b - 4; py += 16) {
    const el = document.elementsFromPoint(Math.min(window.innerWidth - 1, Math.max(1, px)), py).find(e => !self.contains(e));
    if (!el) continue;
    if (el.closest(BLOCK)) return false;
    for (const node of el.childNodes) {
      if (node.nodeType !== 3 || !node.textContent?.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      if ([...range.getClientRects()].some(r => r.right > box.l && r.left < box.r && r.bottom > box.t && r.top < box.b)) return false;
    }
  }
  return true;
}
function spot(kind: string, self: Element, rng = Math.random): { x: number; y: number } | null {
  const W = window.innerWidth, H = window.innerHeight;
  for (let i = 0; i < 40; i++) {
    const x = kind === 'escalar' ? (rng() < 0.5 ? 2 : W - 50) : 14 + rng() * (W - 76);
    const y = kind === 'colgarse' ? 4 + rng() * H * 0.18 : H * 0.12 + rng() * (H * 0.72);
    if (freeAt(x, y, self)) return { x, y };
  }
  return null;
}

const LINES: Partial<Record<string, string>> = {
  bostezar: 'Necesito descansar un poquito.', esperar: '¿Todavía estamos trabajando?', suspirar: 'Me estoy aburriendo…', estudiar: 'Estoy estudiando tus finanzas.',
  divertirse: '¡Jajaja, otra vez!', marearse: 'Uy… todo me da vueltas 😵‍💫', volar: '¡Yujuuu!', brazos: '¡Mirá, me salieron brazos!', piernas: '¡Y ahora piernas!', dormir: 'Zzz…', enojarse: '¡Ey, tranqui!', jugar: '¡Qué divertido!', colgarse: '¡Mirame acá arriba!',
};
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function Pet({ onOpen, tab }: { onOpen: () => void; tab: string }) {
  const { state } = useStore();
  const prefs = state.pet;
  const [pet, setPet] = useState<PetModel>(() => newPet(Date.now()));
  const [offset, setOffset] = useState({ x: 0, y: 0, secs: 0 });
  const [say, setSay] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const lastUse = useRef(Date.now());
  const lastTalk = useRef(0);
  const hide = useRef<ReturnType<typeof setTimeout>>(undefined);
  const live = useRef({ pet, prefs, state, offset }); live.current = { pet, prefs, state, offset };
  const held = useRef(false);              // en la mano o volando
  const path = useRef<Sample[]>([]);
  const felt = useRef('');                 // lo que ya sintió en este agarre
  const dizzy = useRef<number[]>([]);      // mareos recientes
  const flight = useRef(0);
  const [bump, setBump] = useState(false);

  const speak = useCallback((text: string, always = false) => {
    const p = live.current.prefs, now = Date.now();
    if (!p.talk || p.discreet || (!always && now - lastTalk.current < 45000 * factor(p))) return;
    if (!always && document.activeElement?.matches('input,textarea,select')) return;
    lastTalk.current = now; setSay(text);
    clearTimeout(hide.current); hide.current = setTimeout(() => setSay(''), 4500);
  }, []);
  const goHome = useCallback((secs = 0.5) => setOffset(o => (o.x || o.y ? { x: 0, y: 0, secs } : o)), []);

  /** Algo gracioso o útil para decir, solo con datos registrados. */
  const insight = () => {
    const s = live.current.state;
    const list = [...habits(s.txs, today(), id => catName(s.categories, id))];
    if (recommendations(s.txs, today(), id => catName(s.categories, id)).length) list.push('¡Tengo una idea para ahorrar! Preguntame.');
    if (shopAlerts(ss.products(s), today()).length) list.push('¡Encontré algo en la despensa! Preguntame "consejos de compras".');
    return list.length ? list[Math.floor(Math.random() * list.length)] : '';
  };

  const apply = useCallback((next: PetModel) => {
    const { pet: prev } = live.current;
    if (next === prev) return;
    let model = next;
    const self = root.current;
    if (next.history.at(-1) !== undefined && ACTIONS[next.action].travel && next.until !== prev.until && self) {
      const to = spot(next.action, self);
      if (!to) model = start(next, 'explorar', Date.now());
      else {
        const home = self.getBoundingClientRect(), o = live.current.offset;
        const distance = Math.hypot(to.x - home.left - o.x, to.y - home.top - o.y);
        setOffset({ x: to.x - home.left, y: to.y - home.top, secs: Math.min(ACTIONS[next.action].secs - 0.3, Math.max(0.8, distance / (next.action === 'correr' ? 220 : 80))) });
      }
    }
    if (model.action === 'volver') goHome(0.7);
    live.current.pet = model;
    setPet(model);
    if (model.action !== prev.action) {
      const line = LINES[model.action] ?? (model.action === 'explorar' ? insight() : model.action === 'saludar' && live.current.prefs.name ? `¡Hola, ${live.current.prefs.name}!` : '');
      if (line) speak(line, ['brazos', 'piernas', 'enojarse', 'saludar', 'divertirse', 'marearse', 'volar'].includes(model.action));
    }
  }, [goHome, speak]); // eslint-disable-line react-hooks/exhaustive-deps

  // reloj: liviano, y detenido con la app en segundo plano
  useEffect(() => {
    const id = setInterval(() => {
      if (document.hidden || held.current) return;
      const now = Date.now(), p = live.current.prefs;
      const busy = !!document.querySelector('.sheet') || !!document.activeElement?.matches('input,textarea,select') || now - lastUse.current < 8000;
      if (busy) goHome();
      apply(tick(live.current.pet, p, { now, space: true, still: busy || !p.move || reduced(), rng: Math.random }));
    }, 400);
    return () => clearInterval(id);
  }, [apply, goHome]);

  // Usar la app (fuera del robot) lo trae a su lugar para que no tape nada.
  useEffect(() => {
    let typed = 0;
    const used = (e: Event) => {
      if (root.current?.contains(e.target as Node)) return;
      lastUse.current = Date.now(); goHome(); setSay('');
      apply(settle(live.current.pet, Date.now()));
      if (e.type === 'input' && Date.now() - typed > 4000) { typed = Date.now(); apply(react(live.current.pet, 'escribiendo', Date.now())); }
    };
    const events = ['pointerdown', 'keydown', 'input', 'wheel', 'touchmove'] as const;
    events.forEach(n => document.addEventListener(n, used, true));
    const reset = () => { goHome(); setSay(''); apply(restore(Date.now())); };
    window.addEventListener('pet-reset', reset);
    window.addEventListener('resize', reset);
    return () => { events.forEach(n => document.removeEventListener(n, used, true)); window.removeEventListener('pet-reset', reset); window.removeEventListener('resize', reset); };
  }, [apply, goHome]);

  const event = useCallback((c: Context, text: string) => {
    if (!live.current.prefs.animations) return;
    apply(react(live.current.pet, c, Date.now()));
    if (text) setTimeout(() => speak(text, true), 50);
  }, [apply, speak]);

  // Reacciones con datos reales: movimientos nuevos, metas cumplidas y presupuestos superados.
  const seen = useRef<{ txs: Set<string>; goals: Set<string>; over: Set<string> } | null>(null);
  useEffect(() => {
    const done = new Set(state.goals.filter(g => goalPlan(g, state.txs, today()).remaining === 0).map(g => g.id));
    const over = new Set(budgetStatus(state.budgets, state.txs, today(), state.groupSpent ?? undefined).filter(b => b.alert === 100).map(b => b.categoryId));
    const before = seen.current;
    seen.current = { txs: new Set(state.txs.map(t => t.id)), goals: done, over };
    if (!before) return;
    const fresh = state.txs.filter(t => !before.txs.has(t.id) && !t.deletedAt && Date.now() - Date.parse(t.createdAt) < 60000);
    if (!fresh.length) return;
    const t = fresh[fresh.length - 1], amount = money(t.amountMinor, t.currency);
    const goal = state.goals.find(g => done.has(g.id) && !before.goals.has(g.id));
    const budget = [...over].find(c => !before.over.has(c));
    if (goal) event('meta', `¡Cumplimos la meta "${goal.name}"! 🎉`);
    else if (budget) event('presupuesto', `Uy, pasamos el presupuesto de ${catName(state.categories, budget)}.`);
    else if (t.kind === 'saving' || t.kind === 'investment') event('ahorro', `¡Bien! ${amount} al ahorro. 🎉`);
    else if (t.kind === 'income') event('ingreso', `¡Entraron ${amount}!`);
    else event('gasto', `Anotado: ${amount} en ${catName(state.categories, t.subcategoryId)}.`);
  }, [state.txs]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    goHome(0.3);
    if (tab === 'stats' && live.current.state.txs.length) event('estadisticas', 'Estoy estudiando tus finanzas.');
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = useRef<ReturnType<typeof setTimeout>>(undefined);
  const caught = useRef(false);            // lo atajaron en el aire: ese toque no abre el chat
  const bounce = () => { setBump(false); requestAnimationFrame(() => setBump(true)); };
  const act = (action: Parameters<typeof start>[1]) => {
    const now = Date.now();
    apply(start({ ...live.current.pet, idleSince: now }, action, now));
  };
  const land = () => { cancelAnimationFrame(flight.current); flight.current = 0; held.current = false; lastUse.current = Date.now(); drag.remember(); };
  useEffect(() => () => cancelAnimationFrame(flight.current), []);
  const reacts = () => live.current.prefs.animations && !live.current.prefs.discreet;

  const grab = () => {
    setOffset({ x: 0, y: 0, secs: 0 }); lastUse.current = Date.now(); clearTimeout(open.current); setSay('');
    held.current = true; path.current = []; felt.current = '';
  };
  const move = (x: number, y: number, t: number) => {
    path.current = [...path.current.filter(s => t - s.t < 1600), { x, y, t }];
    if (!reacts()) return;
    const now = Date.now();
    dizzy.current = dizzy.current.filter(m => now - m < 20000);
    const mood = shaken(reversals(path.current), dizzy.current.filter(m => now - m > 2000).length);
    // En un mismo agarre solo puede ir a más: divertido → mareado / enojado.
    if (!mood || mood === felt.current || (felt.current && mood === 'divertirse')) return;
    if (felt.current === 'marearse' || felt.current === 'enojarse') return;
    felt.current = mood;
    if (mood !== 'divertirse') dizzy.current.push(now);
    act(mood);
  };
  const toss = (left: number, top: number, t: number) => {
    const { vx, vy } = velocity(path.current, t);
    if (!reacts() || reduced() || Math.hypot(vx, vy) < THROW) { held.current = false; if (reacts()) bounce(); return false; }
    // El piso es la barra de escribir (o la de pestañas): no queda encima.
    const bar = document.querySelector('.composer') ?? document.querySelector('nav');
    const barTop = bar?.getBoundingClientRect().top ?? 0;
    const floor = (barTop > window.innerHeight / 2 ? barTop : window.innerHeight - 90) - 52;
    const box = { minX: 4, maxX: window.innerWidth - 52, minY: 4, maxY: floor };
    let body: Body = { x: left, y: Math.min(top, floor), vx, vy }, last = performance.now();
    const began = last;
    if (!felt.current) act('volar');
    const frame = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000)); last = now;
      const r = step(body, dt, box); body = r.body;
      drag.place(body.x, body.y);
      if (r.hit) bounce();
      if (r.done || now - began > 6000 || document.hidden) land();
      else flight.current = requestAnimationFrame(frame);
    };
    flight.current = requestAnimationFrame(frame);
    return true;
  };
  const tap = () => {
    const p = live.current.pet, now = Date.now();
    const away = changed(p) || !!live.current.offset.x || !!live.current.offset.y;
    lastUse.current = now; clearTimeout(open.current); setSay('');
    if (caught.current) { caught.current = false; return; }
    // Lo que se interrumpe seguido, lo hace menos.
    if (away && ['caminar', 'correr', 'escalar', 'colgarse', 'saltar', 'jugar', 'bailar'].includes(p.action)) {
      update(s => ({ pet: { ...s.pet, dislikes: { ...s.pet.dislikes, [p.action]: Math.min(10, (s.pet.dislikes[p.action] ?? 0) + 1) } } }));
    }
    goHome(0.7);
    apply(touch(p, now, Math.random));
    // En su estado original el toque abre el asistente; si estaba transformado, primero vuelve.
    if (!away && live.current.pet.action !== 'enojarse') open.current = setTimeout(() => {
      apply({ ...live.current.pet, taps: [] });   // abrir el chat no cuenta como molestarlo
      onOpen();
    }, 350);
  };
  const drag = useDraggable(tap, { onStart: grab, onMove: move, onDrop: toss });

  const lively = prefs.animations && !prefs.discreet;
  const right = !drag.style.left || Number(drag.style.left) + offset.x > window.innerWidth / 2;
  const { style, place: _place, remember: _remember, onPointerDown, ...handlers } = drag;
  const down: typeof onPointerDown = e => {
    if (flight.current) { land(); caught.current = true; } else caught.current = false;
    onPointerDown(e);
  };
  return <div ref={root} className={`pet${pet.arms ? ' arms' : ''}${pet.legs ? ' legs' : ''}${lively ? ' lively' : ''}${offset.x || offset.y ? ' away' : ''}${bump ? ' bump' : ''}`}
    onAnimationEnd={e => { if (e.animationName === 'rebote') setBump(false); }}
    style={style} data-state={pet.state} data-action={lively ? pet.action : 'quieto'} data-face={pet.face}>
    <div className="pet-move" style={{ transform: `translate(${offset.x}px, ${offset.y}px)`, transitionDuration: `${offset.secs}s` }}>
      <div className="pet-act">
        <svg className="limbs" viewBox="-24 -24 96 96" aria-hidden="true" fill="none" strokeLinecap="round">
          <Limb kind="leg" side="l" x={17} y={45} /><Limb kind="leg" side="r" x={31} y={45} />
          <Limb kind="arm" side="l" x={4} y={30} /><Limb kind="arm" side="r" x={44} y={30} />
        </svg>
        <button className="fab" aria-label="Abrir asistente" onPointerDown={down} {...handlers}><Robot face={pet.face} /></button>
        {pet.action === 'marearse' && <span className="prop stars" aria-hidden>💫</span>}
        {pet.action === 'jugar' && <span className="prop ball" aria-hidden />}
        {pet.action === 'estudiar' && <span className="prop book" aria-hidden>{tab === 'stats' ? '📊' : '📖'}</span>}
        {pet.action === 'dormir' && <span className="prop zzz" aria-hidden>z<small>z</small></span>}
      </div>
      {say && <div className={`pet-say ${right ? 'to-left' : 'to-right'}`} role="status">{say}</div>}
    </div>
  </div>;
}
