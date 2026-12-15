// Diálogos "programados" para os testes: respondem às perguntas em ordem e registram o que foi mostrado.
export function scriptedDialogs(answers = []) {
  const queue = [...answers];
  const shown = [];
  const next = (kind, opts, fallback) => {
    shown.push({ kind, title: opts.title, message: opts.message });
    return Promise.resolve(queue.length ? queue.shift() : fallback);
  };
  return {
    shown,
    confirm: (opts) => next('confirm', opts, true),
    alert: (opts) => next('alert', opts, true),
    choose: (opts) => next('choose', opts, opts.actions[0].value),
    answer: (...more) => queue.push(...more),
  };
}
