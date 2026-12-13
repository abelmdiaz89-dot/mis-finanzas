import { useEffect, useRef, useState } from 'react';
import { ask, type Answer } from './ai';
import { Sheet } from './ui';
import { useDraggable } from './drag';
import { KeyGuide, KeyIcon } from './KeyGuide';
import type { Go } from '../../core/help';

export function Robot() {
  return <svg viewBox="0 0 48 48" aria-hidden="true">
    <g fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round">
      <rect x="12" y="16" width="24" height="19" rx="7" /><path d="M24 16v-5M7 23v6M41 23v6M19 30h10M21 40h6" />
    </g>
    <circle cx="24" cy="10" r="2.6" fill="#67e8f9" /><circle cx="19" cy="24" r="2.8" fill="#67e8f9" /><circle cx="29" cy="24" r="2.8" fill="#67e8f9" />
  </svg>;
}

type Turn = { q: string; a?: Answer };
const IDEAS = ['¿Cómo vamos este mes?', '¿A cuánto está el dólar?', '¿Cuánto me queda?', '¿Qué vence este mes?', '¿Qué tengo que comprar?', 'Consejos de compras', '¿Dónde están los candados?', 'Dame consejos para ahorrar'];

export function Assistant({ onGo }: { onGo: (go: Go) => void }) {
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const epoch = useRef(0);   // una respuesta que llega después de borrar se descarta
  const [text, setText] = useState('');
  const busy = turns.some(t => !t.a);
  const end = useRef<HTMLDivElement>(null);
  const fab = useDraggable(() => setOpen(true));
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [turns, open]);

  const send = async (q: string) => {
    if (!q.trim() || busy) return;
    setText('');
    const at = epoch.current, previous = turns.slice(-3).map(t => t.q);
    setTurns(t => [...t, { q }]);
    const a = await ask(q, previous).catch((): Answer => ({ text: 'No pude responder.', source: 'error' }));
    if (at === epoch.current) setTurns(t => t.map((x, i) => (i === t.length - 1 ? { ...x, a } : x)));
  };

  return <>
    <button className="fab" aria-label="Abrir asistente" {...fab}><Robot /></button>
    {open && <Sheet title="Asistente" onClose={() => setOpen(false)} actions={<>
      <button aria-label="Cómo sacar la clave" onClick={() => setGuide(true)}><KeyIcon /></button>
      {turns.length > 0 &&
      <button aria-label="Borrar conversación" onClick={() => { epoch.current++; setTurns([]); }}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
      </button>}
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
      <form className="row" onSubmit={e => { e.preventDefault(); void send(text); }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Preguntá o anotá un gasto" aria-label="Pregunta al asistente" />
        <button className="send" aria-label="Preguntar" disabled={busy}>➤</button>
      </form>
    </Sheet>}
    {guide && <KeyGuide onClose={() => setGuide(false)} />}
  </>;
}
