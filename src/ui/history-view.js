// Histórico (spec 7): cartões, do mais recente para o mais antigo, sem filtros e sem exclusão.

import { h } from './dom.js';
import { computeResult } from '../core/index.js';
import { formatDateTime } from '../app/format.js';
import { summarizeForHistory } from '../app/result-text.js';

export async function renderHistory({ session, navigate }) {
  const games = await session.repo.listHistory(); // já vem ordenado por conclusão, mais recente primeiro

  const card = (game) => {
    const result = computeResult(game);
    const summary = summarizeForHistory(result);
    return h('li', null,
      h('button', {
        type: 'button',
        class: 'history-card',
        'aria-label': `${formatDateTime(game.finishedAt)}. ${summary.label}${summary.detail ? `, ${summary.detail}` : ''}, ${summary.score} pontos`,
        onclick: () => navigate(`#/historico/${game.id}`),
      },
      h('span', { class: 'history-date' }, formatDateTime(game.finishedAt)),
      h('span', { class: 'history-result' },
        h('span', { class: 'history-label' }, summary.label),
        h('span', { class: 'history-score' }, summary.score)),
      summary.detail ? h('span', { class: 'history-detail' }, summary.detail) : null,
      h('span', { class: 'participants' },
        game.players.map((p) =>
          h('span', { class: 'participant' },
            h('span', { class: 'swatch swatch-sm', style: `background:${p.color}` }),
            p.name)))));
  };

  return h('section', { class: 'screen history' },
    h('h1', { class: 'screen-title' }, 'Histórico'),
    games.length === 0
      ? h('p', { class: 'hint' }, 'Nenhuma partida concluída ainda. Quando você encerrar uma partida, ela aparece aqui.')
      : h('ul', { class: 'history-list' }, games.map(card)));
}
