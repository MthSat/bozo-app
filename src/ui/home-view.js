import { h } from './dom.js';

/** Início sem partida ativa: um único botão grande (spec 3). */
export function renderHome({ navigate }) {
  return h('section', { class: 'screen home' },
    h('div', { class: 'home-brand', 'aria-hidden': 'true' }, '🎲'),
    h('h1', { class: 'home-title' }, 'Bozó'),
    h('button', { type: 'button', class: 'btn btn-primary btn-huge', onclick: () => navigate('#/jogar/nova') }, 'Nova partida'));
}
