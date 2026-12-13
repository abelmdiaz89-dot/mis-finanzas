import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { RULES_HELP, asksRate, chooseProvider, context, parseModel, plain, reply, type Data, type Network as Net, type Provider, type Quote } from '../../core/assistant';
import { HOWTO, guide, type Go } from '../../core/help';
import { parseMessage, strip } from '../../core/parser';
import { shopReply, shopTips, stockCommand } from '../../core/shop-assistant';
import { habits, lesson } from '../../core/habits';
import { addToList, applyPhrase, shopData } from './shop-store';
import { PREVIEW } from './env';
import { getKeys, getState, logStock, refreshRates, send, today, update } from './store';
import { catName, money } from './ui';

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

const SYSTEM = 'Sos el asistente de la app de finanzas "Mis finanzas". Respondé en español rioplatense, breve. Para cifras usá SOLO los números de los DATOS; ' +
  'no inventes ni calcules cifras nuevas. Si el dato no está, decilo. Distinguí ahorro posible de ahorro realizado. ' +
  'Para explicar la app usá solo la GUÍA; si algo no está en la guía, decí que la app no lo tiene. ' +
  'Podés explicar conceptos generales de finanzas aclarando que es información general.\nGUÍA:\n' + guide();

// Con un modelo online, la app entiende cualquier forma de preguntar y las cifras las sigue calculando ella.
const ROUTE = 'Si la pregunta se responde con los registros, contestá SOLO con una o más líneas "CONSULTA: <frase>", usando estas frases ' +
  '(completá <...>; el período es "este mes", "esta semana" o "el mes pasado"): "cuánto gasté <período>", "cuánto gasté en <rubro o producto> <período>", ' +
  '"en qué gasté más <período>", "cuánto gasté hoy", "cuánto gasté ayer", "cuánto cobré <período>", "cuánto me queda", "cómo vamos este mes", ' +
  '"mis últimos movimientos", "qué vence este mes", "cuánto debo de la tarjeta", "cómo van mis presupuestos", "cómo van mis objetivos", ' +
  '"dame consejos para ahorrar", "a cuánto está el dólar", "qué tengo que comprar para <N> días", "cuánto queda de <producto>", "cuánto dura <producto>", ' +
  '"dónde está más barato <producto>", "consejos de compras". Si es otra cosa (una opinión, un plan, una explicación), contestá normalmente.';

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

export async function testKey(p: 'gemini' | 'zai'): Promise<string> {
  try { await online(p, 'Respondé solo: OK'); return '✅ La clave funciona.'; }
  catch (e) {
    const m = e instanceof Error ? e.message : 'error';
    return /40[013]/.test(m) ? `❌ Clave rechazada (${m}). Copiala de nuevo, completa.` : /429/.test(m) ? '⏳ La clave llegó al límite gratuito. Probá más tarde.' : `❌ No se pudo probar: ${m}. Revisá la conexión.`;
  }
}

export interface Answer { text: string; source: string; data?: string; go?: Go }

/** "anotá 5000 de pan" o "gasté 3000 en nafta" dichos al robot se registran igual que en Inicio. */
function record(question: string): Answer | null {
  const q = strip(question);
  if (/\?|\bcuanto\b/.test(q) || !/^\s*(anota|anotame|anotar|registra|carga|cargame|gaste|pague|compre|cobre)\b/.test(q)) return null;
  const text = question.replace(/^\s*(anot[aá](me|r)?|registr[aá]|carg[aá](me)?)\s+(que\s+)?/i, '');
  const s = getState();
  const results = parseMessage(text, { today: today(), categories: s.categories, learned: s.learned });
  const drafts = results.flatMap(r => (r.type === 'draft' ? [r.draft] : []));
  if (!drafts.length || drafts.length !== results.length) return { text: 'Para anotarlo necesito el importe claro. Escribilo en Inicio y te pregunto lo que falte.', source: 'App', go: { tab: 'inicio', label: 'Ir a Inicio' } };
  const open = send(text, results);
  if (open) return { text: 'Me falta saber cómo lo pagaste. Elegilo en Inicio (hasta entonces no queda anotado). La próxima podés decirme, por ejemplo, "en efectivo" o "con débito".', source: 'App', go: { tab: 'inicio', label: 'Elegir en Inicio' } };
  return { text: `Anotado:\n${drafts.map(d => `• ${money(d.amountMinor, d.currency)} ${catName(s.categories, d.subcategoryId) || d.description}`).join('\n')}`, source: 'App', go: { tab: 'inicio', label: 'Ver o corregir' } };
}

/** La fecha se guarda en UTC: de noche, en Argentina, ya figura el día siguiente. */
const localDay = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

async function quotes(question: string): Promise<Data['rates']> {
  if (asksRate(question) && !PREVIEW) await refreshRates().catch(() => 0);
  const r = getState().rates;
  const q = (x: typeof r.USD): Quote | undefined => x && { sell: x.value, buy: x.buy, at: localDay(x.at), from: x.source === 'manual' ? 'cargado a mano' : x.from ?? 'oficial' };
  let blue: Quote | undefined;
  if (asksRate(question) && !PREVIEW) {
    try {
      const j = await (await fetch('https://dolarapi.com/v1/dolares/blue', { signal: AbortSignal.timeout(5000) })).json();
      if (j.venta > 0) blue = { sell: j.venta, buy: j.compra, at: today(), from: 'blue' };
    } catch { /* sin conexión: se omite el blue */ }
  }
  return { USD: q(r.USD), EUR: q(r.EUR), blue };
}

const shopGo = (view: string): Go => ({ tab: 'inicio', view, label: 'Ver en Compras' });

/** Compras, stock y precios: se calculan en el teléfono. */
function shopping(question: string): Answer | null {
  const r = shopReply(question, shopData(getState()));
  if (!r) return null;
  r.add?.forEach(x => addToList(x.name, x.qty));
  return { text: r.text, source: 'App', go: shopGo(r.view) };
}

/** Enseñarle cosas y preguntarle qué aprendió: todo queda en el teléfono. */
function learning(question: string): Answer | null {
  const s = getState();
  const name = /^\s*(?:me llamo|mi nombre es)\s+([\p{L} ]{2,30})[.!]*$/iu.exec(question);
  if (name) {
    update(x => ({ pet: { ...x.pet, name: name[1].trim() } }));
    return { text: `¡Mucho gusto, ${name[1].trim()}! Me lo voy a acordar.`, source: 'App' };
  }
  const l = lesson(question, s.categories);
  if (l === 'sin categoria') return { text: 'No encontré ese rubro. Probá con el nombre de una categoría, por ejemplo: "aprendé que birra es bebidas".', source: 'App' };
  if (l) {
    update(x => ({ learned: { ...x.learned, ...Object.fromEntries(l.words.map(w => [w, l.categoryId])) } }));
    return { text: `Listo, aprendí: "${l.words.join(' ')}" va en ${l.category}.`, source: 'App' };
  }
  if (!/qu[eé]\s+(aprendiste|sabes de (mi|nosotros))/i.test(question)) return null;
  const lines = habits(s.txs, today(), id => catName(s.categories, id));
  const words = Object.entries(s.learned).slice(-6).map(([w, id]) => `"${w}" es ${catName(s.categories, id)}`);
  const shop = shopReply('que aprendiste', shopData(s));
  const parts = [
    ...lines.map(t => `• ${t}`),
    words.length ? `• Palabras que me enseñaron: ${words.join(', ')}.` : '',
    shop && shopData(s).products.some(p => p.rate) ? shop.text : '',
  ].filter(Boolean);
  return { source: 'App', text: parts.length ? parts.join('\n')
    : 'Todavía poco. Anoten gastos y compras; con al menos 5 gastos les cuento sus hábitos. También pueden enseñarme: "aprendé que birra es bebidas".' };
}

export async function ask(question: string, previous: string[] = []): Promise<Answer> {
  const learnt = learning(question);
  if (learnt) return learnt;
  const stock = stockCommand(question, shopData(getState()));
  if (stock) {
    const text = applyPhrase(stock);
    logStock(question, text);
    return { text, source: 'App', go: shopGo('shop:despensa') };
  }
  const shop = shopping(question);
  if (shop) return shop;
  const done = record(question);
  if (done) return done;
  const rates = await quotes(question);
  const s = getState(), day = today();
  const data: Data = { txs: s.txs, categories: s.categories, budgets: s.budgets, goals: s.goals, money: s.money, plans: s.plans, recurring: s.recurring, cards: s.cards, rates };
  let exact = reply(question, data, day);
  // A los consejos de plata se suman los de las compras.
  if (exact?.kind === 'money' && /\b(consejo|recomend|ahorrar)/.test(plain(question))) {
    const tips = shopTips(shopData(s)).slice(0, 4);
    if (tips.length) exact = { ...exact, text: `${exact.text}\n\nEn las compras:\n${tips.map(t => `• ${t}`).join('\n')}` };
  }
  const choice = chooseProvider(s.ai, await network(), await ready());
  const online_ = choice.provider === 'gemini' || choice.provider === 'zai';
  // La cotización y el "dónde está" no necesitan modelo; lo demás, si hay uno online, lo interpreta él.
  if (exact && (exact.kind === 'rate' || (exact.kind === 'help' && (!online_ || HOWTO.test(plain(question)))))) return { text: exact.text, source: 'App', go: exact.go };
  const rules = (why: string): Answer => ({ text: exact?.text ?? `${RULES_HELP}\nPara preguntas libres configurá Gemini en Configuración.`, source: `${NAMES.rules} · ${why}` });
  if (choice.provider === 'rules') return rules(choice.why);
  const summary = context(data, day);
  const before = previous.length ? `\nPREGUNTAS ANTERIORES: ${previous.join(' | ')}` : '';
  const prompt = online_
    ? `${ROUTE}\n\nDATOS:\n${summary}${before}\n\nPREGUNTA: ${question}`
    : `DATOS:\n${summary}${exact ? `\nRESPUESTA EXACTA CALCULADA:\n${exact.text}` : ''}\n\nPREGUNTA: ${question}`;
  try {
    const text = choice.provider === 'local'
      ? await (await loadLocal(s.ai.localModel, () => {})).run(SYSTEM, prompt)
      : await online(choice.provider as 'gemini' | 'zai', prompt);
    const source = `${NAMES[choice.provider]} · ${choice.why}`;
    if (online_) {
      const { queries, rest } = parseModel(text);
      if (!queries.length) return { text: rest, source, data: summary };
      const found = await Promise.all(queries.map(async q => shopping(q) ?? reply(q, asksRate(q) ? { ...data, rates: await quotes(q) } : data, day)));
      const answers = found.flatMap(r => (r ? [r.text] : []));
      return { text: [...answers, rest].filter(Boolean).join('\n\n') || exact?.text || RULES_HELP, source, data: summary };
    }
    // La cifra exacta de la app va primero: un modelo puede equivocarse al redactar.
    return { text: exact ? `${exact.text}\n\n— Comentario del modelo —\n${text}` : text, source, data: summary };
  } catch (e) {
    return rules(`${NAMES[choice.provider]} falló: ${e instanceof Error ? e.message : 'error'}`);
  }
}
