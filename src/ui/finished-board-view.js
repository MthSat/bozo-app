// Tabuleiro completo de uma partida encerrada: somente consulta (spec 7.2).
// Mesma faixa e mesmas setas do tabuleiro durante o jogo, sem nenhuma ação de edição.

import { h, setChildren } from './dom.js';
import { getScore } from '../core/index.js';
import { stripEl, boardEl } from './board-parts.js';
import { formatDateTime } from '../app/format.js';

export async function renderFinishedBoard({ session, navigate, params, mode = 'post' }) {
  const game = await session.getFinishedGame(params.id);
  if (!game) return { redirect: '#/historico' };

  const backHash = mode === 'post' ? `#/resultado/${game.id}` : `#/historico/${game.id}`;
  let viewedId = game.players[0].id;
  const root = h('section', { class: 'screen finished-board' });

  const view = (id) => { viewedId = id; paint(); };
  const indexOfViewed = () => game.players.findIndex((p) => p.id === viewedId);
  const neighbor = (delta) => game.players[(indexOfViewed() + delta + game.players.length) % game.players.length];

  function paint() {
    const viewed = game.players.find((p) => p.id === viewedId);
    setChildren(root,
      h('h1', { class: 'screen-title' }, 'Tabuleiro completo'),
      h('p', { class: 'result-date' }, `${formatDateTime(game.finishedAt)} · somente consulta`),
      stripEl({ players: game.players, viewedId, onSelect: view }),
      h('p', { class: 'status', 'aria-live': 'polite' }, `Tabuleiro de ${viewed.name}`),
      boardEl({
        valueOf: (categoryId) => getScore(game, viewedId, categoryId),
        interactive: false,
        prev: { name: neighbor(-1).name, onClick: () => view(neighbor(-1).id) },
        next: { name: neighbor(+1).name, onClick: () => view(neighbor(+1).id) },
      }),
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => navigate(backHash) }, 'Voltar ao resultado'));
  }

  paint();
  return root;
}
