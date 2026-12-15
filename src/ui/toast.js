// Aviso rápido que some sozinho (ex.: "Resultado copiado").

export function createToast(root, { duration = 3500, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let timer = null;
  return function notify(message) {
    root.textContent = message;
    root.className = 'toast is-visible';
    clearTimer(timer);
    timer = setTimer(() => {
      root.className = 'toast';
      root.textContent = '';
    }, duration);
  };
}
