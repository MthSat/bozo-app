// Relógio simulado: os testes avançam o tempo sem esperar de verdade.
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

export function fakeScheduler() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const add = (fn, ms, repeat) => {
    const id = nextId++;
    timers.set(id, { fn, at: now + ms, ms, repeat });
    return id;
  };
  return {
    setTimeout: (fn, ms) => add(fn, ms, false),
    setInterval: (fn, ms) => add(fn, ms, true),
    clearTimeout: (id) => { timers.delete(id); },
    clearInterval: (id) => { timers.delete(id); },
    /** Quantos temporizadores estão ativos (para provar que nada ficou pendente). */
    get active() { return timers.size; },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next.t.at)) next = { id, t };
        if (!next) break;
        now = next.t.at;
        if (next.t.repeat) next.t.at += next.t.ms;
        else timers.delete(next.id);
        next.t.fn();
        await flush(); // deixa os handlers assíncronos terminarem antes do próximo disparo
      }
      now = end;
      await flush();
    },
  };
}
