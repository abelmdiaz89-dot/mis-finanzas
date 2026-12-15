import { useEffect, useRef, useState } from 'react';
import { ask, type Answer } from './ai';
import { Sheet } from './ui';
import { Pet } from './Pet';
import { KeyGuide, KeyIcon } from './KeyGuide';
import { order, type Action } from '../../core/pet';
import { useStore } from './store';
import type { Go } from '../../core/help';

const TRICKS: [string, Action][] = [['🚶 Caminá', 'caminar'], ['🤹 Malabares', 'malabares'], ['💃 Bailá', 'bailar'], ['⚽ Jugá', 'jugar'], ['😂 Divertite', 'divertirse'], ['🥱 Aburrite', 'aburrirse'], ['😠 Enojate', 'enojarse'], ['😴 Dormí', 'dormir']];
type Turn = { q: string; a?: Answer };
const IDEAS = ['¿Cómo vamos este mes?', '¿A cuánto está el dólar?', '¿Cuánto me queda?', '¿Qué vence este mes?', '¿Qué tengo que comprar?', 'Consejos de compras', '¿Qué aprendiste?', '¿Dónde están los candados?', 'Dame consejos para ahorrar'];

export function Assistant({ onGo, tab }: { onGo: (go: Go) => void; tab: string }) {
  const [open, setOpen] = useState(false);
  const { state } = useStore();
  const lively = state.pet.animations && !state.pet.discreet;
  // Se cierra la ventana para verlo en acción.
  const perform = (action: Action) => {
    setOpen(false); setText('');
    setTimeout(() => window.dispatchEvent(new CustomEvent('pet-do', { detail: action })), 80);
  };
  const [guide, setGuide] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const epoch = useRef(0);   // una respuesta que llega después de borrar se descarta
  const [text, setText] = useState('');
  const busy = turns.some(t => !t.a);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [turns, open]);

  const send = async (q: string) => {
    if (!q.trim() || busy) return;
    const trick = order(q);
    if (trick && lively) return perform(trick);
    setText('');
    if (trick) return setTurns(t => [...t, { q, a: { text: 'Tengo las animaciones apagadas. Activalas en Configuración > Robot asistente (mascota).', source: 'App' } }]);
    const at = epoch.current, previous = turns.slice(-3).map(t => t.q);
    setTurns(t => [...t, { q }]);
    const a = await ask(q, previous).catch((): Answer => ({ text: 'No pude responder.', source: 'error' }));
    if (at === epoch.current) setTurns(t => t.map((x, i) => (i === t.length - 1 ? { ...x, a } : x)));
  };

  return <>
    <Pet tab={tab} onOpen={() => setOpen(true)} />
    {open && <Sheet title="Asistente" onClose={() => setOpen(false)} actions={<>
      <button aria-label="Cómo sacar la clave" onClick={() => setGuide(true)}><KeyIcon /></button>
      <button aria-label="Borrar conversación" disabled={!turns.length} onClick={() => { epoch.current++; setTurns([]); }}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
      </button>
    </>}>
      <div className="turns">
        {!turns.length && <div className="options">{IDEAS.map(i => <button key={i} className="chip" onClick={() => send(i)}>{i}</button>)}</div>}
        {turns.map((t, i) => <div key={i} className="exchange">
          <div className="bubble mine">{t.q}</div>
          <div className="bubble theirs">{t.a ? <>
            <p className="pre">{t.a.text}</p>
            {t.a.go && <button className="chip" onClick={() => { setOpen(false); onGo(t.a!.go!); }}>{t.a.go.label} →</button>}
            <small className="muted source">{t.a.source}</small>
            {t.a.data && <details className="used"><summary>Datos enviados al modelo</summary><p className="pre muted">{t.a.data}</p></details>}
          </> : 'Pensando…'}</div>
        </div>)}
        <div ref={end} />
      </div>
      {lively && <div className="tricks" role="group" aria-label="Pedile al robot">{TRICKS.map(([label, a]) => <button key={a} className="chip" onClick={() => perform(a)}>{label}</button>)}</div>}
      <form className="row" onSubmit={e => { e.preventDefault(); void send(text); }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Preguntá o anotá un gasto" aria-label="Pregunta al asistente" />
        <button className="send" aria-label="Preguntar" disabled={busy}>➤</button>
      </form>
    </Sheet>}
    {guide && <KeyGuide onClose={() => setGuide(false)} />}
  </>;
}
