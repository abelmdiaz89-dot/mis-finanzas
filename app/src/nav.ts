// Vista pedida desde el asistente; la pantalla la lee al montarse.
let pending = '';
export const setView = (v: string) => { pending = v; };
export const peekView = () => pending;
