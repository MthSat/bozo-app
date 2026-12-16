// Início (spec 3 / ajuste 7a):
//   sem partida → botão grande "Nova partida"
//   com partida → cartão "Partida em andamento" com Continuar e Abandonar
//   (é o único lugar onde se abandona uma partida em andamento).

import { h } from './dom.js';
import { currentPlayerId } from '../core/index.js';

export function renderHome({ session, navigate, dialogs }) {
  const game = session?.state?.game ?? null;

  if (!game) {
    return h('section', { class: 'screen home' },
      h('div', { class: 'home-brand', 'aria-hidden': 'true' }, '🎲'),
      h('h1', { class: 'home-title' }, 'Bozó'),
      h('button', { type: 'button', class: 'btn btn-primary btn-huge', onclick: () => navigate('#/jogar/nova') }, 'Nova partida'));
  }

  async function abandon() {
    const sure = await dialogs.confirm({
      title: 'Abandonar a partida?',
      message: 'Todos os lançamentos desta partida serão descartados e ela não entrará no histórico.',
      confirmLabel: 'Abandonar',
      cancelLabel: 'Voltar',
      danger: true,
    });
    if (!sure) return;
    try {
      await session.abandon();
      navigate('#/inicio');
    } catch (error) {
      await dialogs.alert({ title: 'Não foi possível abandonar', message: error.message });
    }
  }

  const current = game.players.find((p) => p.id === currentPlayerId(game));
  return h('section', { class: 'screen home home-active' },
    h('h1', { class: 'screen-title' }, 'Partida em andamento'),
    h('div', { class: 'card' },
      h('p', { class: 'status-line' }, current ? `Vez de ${current.name}` : 'Todas as jogadas foram feitas'),
      h('p', { class: 'participants' },
        game.players.map((p) =>
          h('span', { class: 'participant' },
            h('span', { class: 'swatch swatch-sm', style: `background:${p.color}` }),
            p.name)))),
    h('button', { type: 'button', class: 'btn btn-primary btn-large', onclick: () => navigate('#/jogar') }, 'Continuar partida'),
    h('button', { type: 'button', class: 'btn btn-danger-outline', onclick: abandon }, 'Abandonar partida'));
}
