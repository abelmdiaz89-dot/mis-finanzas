// llama.cpp compilado a WebAssembly (wllama). El modelo se descarga una vez y queda en el teléfono.
import { Wllama } from '@wllama/wllama';
import wasm from '@wllama/wllama/esm/wasm/wllama.wasm?url';

export async function loadEngine(model: { repo: string; file: string }, progress: (pct: number) => void) {
  const w = new Wllama({ default: wasm });
  await w.loadModelFromHF({ repo: model.repo, file: model.file }, {
    n_ctx: 2048,
    progressCallback: ({ loaded, total }: { loaded: number; total: number }) => progress(Math.round((loaded / total) * 100)),
  });
  return async (system: string, user: string) => {
    const r = await w.createChatCompletion({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 300, temperature: 0.2 });
    return (r.choices[0].message.content ?? '').trim();
  };
}
