import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { RULES_HELP, answerWithRules, chooseProvider, context, type Network as Net, type Provider } from '../../core/assistant';
import { PREVIEW } from './env';
import { getKeys, getState, today } from './store';

export const LOCAL_MODELS = {
  qwen: { label: 'Qwen 2.5 0.5B (unos 490 MB, recomendado)', repo: 'Qwen/Qwen2.5-0.5B-Instruct-GGUF', file: 'qwen2.5-0.5b-instruct-q4_k_m.gguf' },
  gemma: { label: 'Gemma 3 1B (unos 806 MB, pide más memoria)', repo: 'ggml-org/gemma-3-1b-it-GGUF', file: 'gemma-3-1b-it-Q4_K_M.gguf' },
} as const;
export const NAMES: Record<Provider, string> = { rules: 'Reglas (sin modelo)', local: 'Modelo en el teléfono', gemini: 'Gemini', zai: 'Z.ai (GLM)' };
const ONLINE_MODEL = { gemini: 'gemini-3.5-flash-lite', zai: 'glm-4.7-flash' };

export async function network(): Promise<Net> {
  if (Capacitor.isNativePlatform()) return (await Network.getStatus()).connectionType;
  if (!navigator.onLine) return 'none';
  const type = (navigator as { connection?: { type?: string } }).connection?.type;
  return type === 'wifi' || type === 'ethernet' ? 'wifi' : type === 'cellular' ? 'cellular' : 'unknown';
}

export const localDownloaded = (id: string) => { try { return localStorage.getItem('finanzas-model') === id; } catch { return false; } };

export async function ready(): Promise<Record<Provider, boolean>> {
  const k = getKeys();
  return { rules: true, local: !PREVIEW && localDownloaded(getState().ai.localModel), gemini: !PREVIEW && !!k.gemini, zai: !PREVIEW && !!k.zai };
}

// El motor local se carga solo cuando se usa (la vista de prueba no lo incluye).
let engine: { id: string; run: (system: string, user: string) => Promise<string> } | null = null;
export async function loadLocal(id: string, progress: (pct: number) => void) {
  if (PREVIEW) throw new Error('La vista de prueba no puede descargar modelos.');
  if (engine?.id === id) return engine;
  const { loadEngine } = await import('./local-engine');
  const model = LOCAL_MODELS[id as keyof typeof LOCAL_MODELS];
  engine = { id, run: await loadEngine(model, progress) };
  try { localStorage.setItem('finanzas-model', id); } catch { /* se volverá a pedir */ }
  return engine;
}

const SYSTEM = 'Sos un asistente de finanzas personales. Respondé en español rioplatense, breve. Usá SOLO los números de los DATOS; ' +
  'no inventes ni calcules cifras nuevas. Si el dato no está, decilo. Distinguí ahorro posible de ahorro realizado. Indicá qué datos usaste.';

async function online(p: 'gemini' | 'zai', user: string): Promise<string> {
  const key = getKeys()[p];
  const gemini = p === 'gemini';
  const res = await fetch(
    gemini ? `https://generativelanguage.googleapis.com/v1beta/models/${ONLINE_MODEL.gemini}:generateContent` : 'https://api.z.ai/api/paas/v4/chat/completions',
    { method: 'POST', signal: AbortSignal.timeout(30000),
      headers: { 'content-type': 'application/json', ...(gemini ? { 'x-goog-api-key': key } : { authorization: `Bearer ${key}` }) },
      body: JSON.stringify(gemini
        ? { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: user }] }] }
        : { model: ONLINE_MODEL.zai, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] }) });
  if (!res.ok) throw new Error(`el servicio respondió ${res.status}`);
  const j = await res.json();
  const text = gemini ? j.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text ?? '').join('') : j.choices?.[0]?.message?.content;
  if (!text) throw new Error('respuesta vacía');
  return text.trim();
}

export interface Answer { text: string; source: string; data?: string }

export async function ask(question: string): Promise<Answer> {
  const s = getState(), day = today();
  const data = { txs: s.txs, categories: s.categories, budgets: s.budgets, goals: s.goals, money: s.money, plans: s.plans, recurring: s.recurring };
  const exact = answerWithRules(question, data, day);
  const choice = chooseProvider(s.ai, await network(), await ready());
  const rules = (why: string): Answer => ({ text: exact ?? `${RULES_HELP} Para preguntas libres configurá un modelo en Configuración.`, source: `${NAMES.rules} · ${why}` });
  if (choice.provider === 'rules') return rules(choice.why);
  const summary = context(data, day);
  const prompt = `DATOS:\n${summary}${exact ? `\nRESPUESTA EXACTA CALCULADA:\n${exact}` : ''}\n\nPREGUNTA: ${question}`;
  try {
    const text = choice.provider === 'local'
      ? await (await loadLocal(s.ai.localModel, () => {})).run(SYSTEM, prompt)
      : await online(choice.provider, prompt);
    // La cifra exacta de la app va primero: un modelo puede equivocarse al redactar.
    return { text: exact ? `${exact}\n\n— Comentario del modelo —\n${text}` : text, source: `${NAMES[choice.provider]} · ${choice.why}`, data: summary };
  } catch (e) {
    return rules(`${NAMES[choice.provider]} falló: ${e instanceof Error ? e.message : 'error'}`);
  }
}
