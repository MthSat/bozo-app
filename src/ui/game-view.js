// Partida em andamento (spec 5): faixa de participantes, tabuleiro 3x3 + General,
// setas laterais, e seleção de pontuação abaixo do tabuleiro.
// Nenhum total ou ranking é exibido durante a partida.

import { h, setChildren } from './dom.js';
import { getCategory, getScore, currentPlayerId, turnInfo, canFinish, GENERAL_ID, GENERAL_DE_BOCA_VALUE } from '../core/index.js';
import { stripEl, boardEl } from './board-parts.js';

export { BOARD_LAYOUT } from './board-parts.js';

export function renderGame({ session, navigate, dialogs }) {
  // selected: null | { categoryId, mode: 'new' | 'inspect' | 'edit' }
  let selected = null;
  let notice = '';
  const root = h('section', { class: 'screen game' });

  const game = () => session.state.game;
  const viewedId = () => session.state.viewedPlayerId;
  const playerOf = (id) => game().players.find((p) => p.id === id);

  async function guarded(action) {
    try {
      await action();
    } catch (error) {
      await dialogs.alert({ title: 'Não foi possível concluir', message: error.message });
      selected = null;
      paint();
    }
  }

  function goToPlayer(id) {
    session.viewPlayer(id);
    selected = null;
    notice = '';
    paint();
  }

  function stepPlayer(delta) {
    const players = game().players;
    const index = players.findIndex((p) => p.id === viewedId());
    goToPlayer(players[(index + delta + players.length) % players.length].id);
  }

  function onCell(categoryId) {
    const g = game();
    const pid = viewedId();
    notice = '';
    if (selected?.categoryId === categoryId) {
      selected = null;
    } else if (getScore(g, pid, categoryId) !== null) {
      selected = { categoryId, mode: 'inspect' };
    } else if (currentPlayerId(g) === pid) {
      selected = { categoryId, mode: 'new' };
    } else {
      selected = null;
      const current = currentPlayerId(g);
      notice = current === null
        ? 'Todas as jogadas já foram feitas. Encerre a partida ou corrija lançamentos.'
        : `Só ${playerOf(current).name} pode pontuar agora.`;
    }
    paint();
  }

  async function finishNow() {
    await guarded(async () => {
      const finished = await session.finish();
      navigate(`#/resultado/${finished.id}`);
    });
  }

  async function offerFinish() {
    const ok = await dialogs.confirm({
      title: 'Encerrar partida?',
      message: 'Todos os jogadores completaram as jogadas. Você ainda pode revisar e corrigir lançamentos antes de encerrar.',
      confirmLabel: 'Encerrar partida',
      cancelLabel: 'Revisar',
    });
    if (ok) await finishNow();
  }

  async function onPickValue(value) {
    const { categoryId, mode } = selected;
    const pid = viewedId();
    const player = playerOf(pid);
    const category = getCategory(categoryId);
    const previous = getScore(game(), pid, categoryId);

    if (mode === 'edit' && value === previous) {
      selected = null;
      paint();
      return;
    }

    const isGeneralDeBoca = categoryId === GENERAL_ID && value === GENERAL_DE_BOCA_VALUE;
    if (isGeneralDeBoca) {
      const ok = await dialogs.confirm({
        title: 'General de boca!',
        message: mode === 'edit'
          ? `Alterar o General de ${player.name} para ${value} encerra a partida agora. Continuar?`
          : `${player.name} fez General de boca. Encerrar a partida agora?`,
        confirmLabel: 'Encerrar partida',
      });
      if (!ok) return;
    } else if (mode === 'edit') {
      const ok = await dialogs.confirm({
        title: 'Alterar lançamento',
        message: `${category.label} de ${player.name}: de ${previous} para ${value}?`,
        confirmLabel: 'Alterar',
      });
      if (!ok) return;
    }

    let offer = false;
    await guarded(async () => {
      const result = mode === 'new' ? await session.register(categoryId, value) : await session.edit(pid, categoryId, value);
      selected = null;
      notice = '';
      if (result.finished) {
        navigate(`#/resultado/${result.game.id}`);
        return;
      }
      offer = mode === 'new' && result.canFinish;
      paint();
    });
    if (offer) await offerFinish();
  }

  async function onRemove() {
    const { categoryId } = selected;
    const pid = viewedId();
    const player = playerOf(pid);
    const category = getCategory(categoryId);
    const ok = await dialogs.confirm({
      title: 'Remover lançamento',
      message: `Remover ${category.label} de ${player.name} (${getScore(game(), pid, categoryId)})? A categoria ficará vazia.`,
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    await guarded(async () => {
      await session.remove(pid, categoryId);
      selected = null;
      paint();
    });
  }

  // ---------- partes da tela ----------

  function strip() {
    const g = game();
    return stripEl({ players: g.players, currentId: currentPlayerId(g), viewedId: viewedId(), onSelect: goToPlayer });
  }

  function status() {
    const g = game();
    const current = currentPlayerId(g);
    const viewing = playerOf(viewedId());
    const info = turnInfo(g);
    if (current === null) {
      return h('p', { class: 'status', 'aria-live': 'polite' }, `Tabuleiro de ${viewing.name} · todas as jogadas foram feitas`);
    }
    if (current === viewedId()) {
      return h('p', { class: 'status is-turn', 'aria-live': 'polite' },
        h('strong', null, viewing.name), ` · Sua vez · jogada ${info.playerTurn}/${info.turnsPerPlayer}`);
    }
    return h('div', { class: 'status', 'aria-live': 'polite' },
      h('span', null, `Tabuleiro de ${viewing.name} · vez de ${playerOf(current).name}`),
      h('button', { type: 'button', class: 'link-btn', onclick: () => goToPlayer(current) }, `Ir para a vez de ${playerOf(current).name}`));
  }

  function board() {
    const players = game().players;
    const index = players.findIndex((p) => p.id === viewedId());
    const neighbor = (delta) => players[(index + delta + players.length) % players.length];
    return boardEl({
      valueOf: (categoryId) => getScore(game(), viewedId(), categoryId),
      selectedId: selected?.categoryId ?? null,
      onCell,
      prev: { name: neighbor(-1).name, onClick: () => stepPlayer(-1) },
      next: { name: neighbor(+1).name, onClick: () => stepPlayer(+1) },
    });
  }

  function valueButtons(categoryId, currentValue) {
    return h('div', { class: 'values' },
      getCategory(categoryId).values.map((v) =>
        h('button', {
          type: 'button',
          class: `btn btn-value${v === currentValue ? ' is-current' : ''}`,
          onclick: () => onPickValue(v),
        }, String(v))));
  }

  function panel() {
    const g = game();
    const pid = viewedId();
    const player = playerOf(pid);

    if (selected) {
      const category = getCategory(selected.categoryId);
      const value = getScore(g, pid, selected.categoryId);
      if (selected.mode === 'new') {
        return h('div', { class: 'panel' },
          h('h2', { class: 'panel-title' }, `${category.label} — escolha a pontuação`),
          valueButtons(selected.categoryId, null));
      }
      if (selected.mode === 'edit') {
        return h('div', { class: 'panel' },
          h('h2', { class: 'panel-title' }, `${category.label} de ${player.name} — novo valor`),
          valueButtons(selected.categoryId, value),
          h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => { selected = { ...selected, mode: 'inspect' }; paint(); } }, 'Voltar'));
      }
      return h('div', { class: 'panel' },
        h('h2', { class: 'panel-title' }, `${category.label} de ${player.name}: ${value}`),
        h('div', { class: 'panel-actions' },
          h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => { selected = { ...selected, mode: 'edit' }; paint(); } }, 'Editar'),
          h('button', { type: 'button', class: 'btn btn-danger', onclick: onRemove }, 'Remover'),
          h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => { selected = null; paint(); } }, 'Fechar')));
    }

    return h('div', { class: 'panel' },
      notice ? h('p', { class: 'notice', role: 'status' }, notice) : null,
      canFinish(g)
        ? h('div', null,
          h('p', { class: 'hint' }, 'Todos os jogadores completaram as jogadas.'),
          h('button', { type: 'button', class: 'btn btn-primary btn-large', onclick: finishNow }, 'Encerrar partida'))
        : h('p', { class: 'hint' }, 'Toque em uma categoria para pontuar, ou em uma já preenchida para editar ou remover.'));
  }

  function paint() {
    setChildren(root, strip(), status(), board(), panel());
    // Mantém o jogador exibido visível na faixa (importa com muitos jogadores).
    const reveal = () => root.querySelector?.('.chip.is-viewed')?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
    if (globalThis.requestAnimationFrame) globalThis.requestAnimationFrame(reveal);
    else reveal();
  }

  paint();
  return root;
}
