import { useStore } from './store';

/** "Compartido" o "Solo mío". Solo quien lo creó puede cambiarlo. */
export function Share({ item, onChange }: { item: { owner?: string; private?: boolean }; onChange: (priv: boolean) => void }) {
  const { state } = useStore();
  if (!state.sync) return null;
  if (item.owner && item.owner !== state.sync.userId) return <small className="muted">Compartido por la otra persona</small>;
  return <button className="chip" aria-label={item.private ? 'Compartir con el grupo' : 'Dejar de compartir'} onClick={() => onChange(!item.private)}>
    {item.private ? '🔒 Solo mío' : '👥 Compartido'}</button>;
}
