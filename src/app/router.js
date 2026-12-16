// Roteador por hash (#/inicio, #/jogar, ...), sem biblioteca.
// Cada rota é uma função assíncrona que devolve um elemento ou { redirect: '#/outra' }.

import { h } from '../ui/dom.js';

/** Casa o caminho com uma rota exata ou com padrão (/historico/:id). */
export function matchRoute(routes, path) {
  if (routes[path]) return { handler: routes[path], params: {} };
  const parts = path.split('/');
  for (const [pattern, handler] of Object.entries(routes)) {
    if (!pattern.includes(':')) continue;
    const patternParts = pattern.split('/');
    if (patternParts.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < parts.length && ok; i += 1) {
      if (patternParts[i].startsWith(':')) params[patternParts[i].slice(1)] = decodeURIComponent(parts[i]);
      else ok = patternParts[i] === parts[i];
    }
    if (ok) return { handler, params };
  }
  return null;
}

export function createRouter({ win, target, routes, onRoute, defaultPath = '/inicio' }) {
  let token = 0;
  let currentView = null;

  const currentPath = () => win.location.hash.replace(/^#/, '') || defaultPath;

  function navigate(hash) {
    const next = hash.startsWith('#') ? hash : `#${hash}`;
    if (win.location.hash === next) render();
    else win.location.hash = next;
  }

  async function render() {
    const mine = ++token;
    const path = currentPath();
    const matched = matchRoute(routes, path);
    if (!matched) {
      win.location.hash = `#${defaultPath}`;
      return;
    }
    let result;
    try {
      result = await matched.handler({ navigate, path, params: matched.params });
    } catch (error) {
      result = h('section', { class: 'screen' },
        h('h1', null, 'Algo deu errado'),
        h('p', null, error?.message ?? 'Erro inesperado.'));
    }
    if (mine !== token) { // outra navegação aconteceu enquanto esta carregava
      result?.dispose?.();
      return;
    }
    if (result && result.redirect) {
      navigate(result.redirect);
      return;
    }
    currentView?.dispose?.(); // a tela anterior cancela temporizadores pendentes
    currentView = result;
    target.replaceChildren(result);
    win.scrollTo?.(0, 0);
    onRoute?.(path);
  }

  return {
    navigate,
    render,
    start() {
      win.addEventListener('hashchange', render);
      return render();
    },
  };
}
