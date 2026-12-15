// Tela de resultados (spec 6) e resumo aberto pelo histórico (spec 7.2).
//   mode 'post'    → logo após a partida: Jogar novamente · Compartilhar · Ver tabuleiro · Voltar ao início
//   mode 'history' → consulta:            Ver tabuleiro · Compartilhar · Voltar ao histórico

import { h } from './dom.js';
import { computeResult } from '../core/index.js';
import { describeResult } from '../app/result-text.js';
import { formatDateTime } from '../app/format.js';
import { ensureNoActiveGame } from '../app/guard.js';
import { buildShareText } from '../share/share-text.js';
import { cardFileName } from '../share/card.js';

export async function renderResult({ session, navigate, dialogs, params, services, mode = 'post' }) {
  const game = await session.getFinishedGame(params.id);
  if (!game) return { redirect: '#/historico' };

  const result = computeResult(game);
  const { headline, detail } = describeResult(result);
  const base = mode === 'post' ? `#/resultado/${game.id}` : `#/historico/${game.id}`;

  async function playAgain() {
    if (!(await ensureNoActiveGame({ session, dialogs }))) {
      navigate('#/jogar');
      return;
    }
    try {
      await session.startGame(game.players); // mesmos jogadores, cores e ordem
      navigate('#/jogar');
    } catch (error) {
      await dialogs.alert({ title: 'Não foi possível iniciar', message: error.message });
    }
  }

  async function share() {
    const choice = await dialogs.choose({
      title: 'Compartilhar resultado',
      actions: [
        { label: 'Compartilhar como texto', value: 'text', kind: 'primary' },
        { label: 'Compartilhar como imagem', value: 'image', kind: 'primary' },
        { label: 'Cancelar', value: null, kind: 'secondary', cancel: true },
      ],
    });
    if (!choice) return;

    const { sharing, renderCard, notify = () => {} } = services ?? {};
    if (!sharing) {
      await dialogs.alert({ title: 'Compartilhar indisponível', message: 'Este recurso não está disponível agora.' });
      return;
    }

    try {
      if (choice === 'text') {
        const body = buildShareText(game);
        const outcome = await sharing.text(body);
        if (outcome === 'copied') notify('Resultado copiado. É só colar onde quiser.');
        else if (outcome === 'unsupported') await dialogs.alert({ title: 'Copie o resultado', message: body });
      } else {
        const blob = await renderCard(game);
        const outcome = await sharing.image(blob, cardFileName(game));
        if (outcome === 'downloaded') notify('Imagem salva no seu aparelho.');
      }
    } catch (error) {
      await dialogs.alert({ title: 'Não foi possível compartilhar', message: error.message });
    }
  }

  const row = (e) => h('li', {
    class: `ranking-row${e.isWinner ? ' is-winner' : ''}`,
    style: `--chip:${e.color}`,
  },
  h('span', { class: 'ranking-pos' }, `${e.position}º`),
  h('span', { class: 'swatch', style: `background:${e.color}` }),
  h('span', { class: 'ranking-name' }, e.name,
    e.isWinner ? h('span', { class: 'winner-mark', role: 'img', 'aria-label': result.type === 'tie' ? 'empatado em primeiro' : 'vencedor' }, ' 🏆') : null),
  h('span', { class: 'ranking-total' }, String(e.displayTotal)),
  e.displayTotal !== e.total ? h('small', { class: 'ranking-real' }, `soma real ${e.total}`) : null);

  const actions = mode === 'post'
    ? [
      h('button', { type: 'button', class: 'btn btn-primary btn-large', onclick: playAgain }, 'Jogar novamente'),
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: share }, 'Compartilhar resultado'),
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => navigate(`${base}/tabuleiro`) }, 'Ver tabuleiro completo'),
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => navigate('#/inicio') }, 'Voltar ao início'),
    ]
    : [
      h('button', { type: 'button', class: 'btn btn-primary btn-large', onclick: () => navigate(`${base}/tabuleiro`) }, 'Ver tabuleiro completo'),
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: share }, 'Compartilhar resultado'),
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => navigate('#/historico') }, 'Voltar ao histórico'),
    ];

  return h('section', { class: 'screen result' },
    h('h1', { class: 'screen-title' }, mode === 'post' ? 'Partida encerrada' : 'Resultado'),
    h('p', { class: 'result-date' }, formatDateTime(game.finishedAt)),
    h('p', { class: `headline headline-${result.type}` }, headline),
    detail ? h('p', { class: 'hint' }, detail) : null,
    h('ol', { class: 'ranking' }, result.entries.map(row)),
    h('div', { class: 'result-actions' }, actions));
}
