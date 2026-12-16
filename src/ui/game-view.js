// Partida em andamento (spec 5): faixa de participantes, tabuleiro 3x3 + General,
// setas laterais, e seleção de pontuação abaixo do tabuleiro.
// Nenhum total ou ranking é exibido durante a partida.
//
// Fluxo de uma pontuação nova:
//   toca na categoria → toca no valor → PRÉVIA no tabuleiro e contagem de 2 s →
//   registra sozinho ao fim da contagem (tocar em qualquer categoria cancela) →
//   confirmação verde por ~1,8 s → o tabuleiro SEMPRE passa para o próximo jogador.
// General de boca e edições não usam contagem: têm confirmação explícita.

import { h, setChildren } from './dom.js';
import { getCategory, getScore, currentPlayerId, turnInfo, canFinish, GENERAL_ID, GENERAL_DE_BOCA_VALUE } from '../core/index.js';
import { stripEl, boardEl, orderedValues } from './board-parts.js';
import { realScheduler } from './scheduler.js';

export { BOARD_LAYOUT } from './board-parts.js';

export const CONFIRM_MS = 2000; // contagem para registrar sozinho
export const SETTLE_MS = 1800;  // tempo mostrando a confirmação antes de trocar de jogador

export function renderGame({ session, navigate, dialogs, services }) {
  const scheduler = services?.scheduler ?? realScheduler;

  // selected: null | { categoryId, mode: 'new' | 'inspect' | 'edit' }
  let selected = null;
  let pending = null;   // { categoryId, value, timerId } — escolhido, ainda não registrado
  let settle = null;    // { message, offerFinish, timerId } — registrado, aguardando para trocar de jogador
  let notice = '';
  let busy = false;
  const root = h('section', { class: 'screen game' });

  const game = () => session.state.game;
  const viewedId = () => session.state.viewedPlayerId;
  const playerOf = (id) => game().players.find((p) => p.id === id);

  // ---------- temporizadores ----------

  function cancelPending() {
    if (pending?.timerId != null) scheduler.clearTimeout(pending.timerId);
    pending = null;
  }

  function cancelSettle() {
    if (settle?.timerId != null) scheduler.clearTimeout(settle.timerId);
    settle = null;
  }

  // O roteador chama isto ao sair da tela: nada pode ser registrado "às escondidas".
  root.dispose = () => {
    cancelPending();
    cancelSettle();
  };

  // ---------- navegação ----------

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
    if (busy) return;
    cancelPending();
    cancelSettle();
    session.viewPlayer(id);
    selected = null;
    notice = '';
    paint();
  }

  function onCell(categoryId) {
    // Enquanto a confirmação verde está na tela, o tabuleiro vai mudar para o próximo jogador
    // de qualquer jeito; tocar nas categorias aqui seria um toque "perdido".
    if (busy || settle) return;
    const g = game();
    const pid = viewedId();
    cancelPending();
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

  // ---------- encerramento ----------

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

  // ---------- pontuação nova: prévia + contagem ----------

  function startPending(value) {
    cancelPending();
    pending = { categoryId: selected.categoryId, value, timerId: null };
    pending.timerId = scheduler.setTimeout(confirmPending, CONFIRM_MS);
    paint();
  }

  async function confirmPending() {
    if (!pending || busy) return;
    const { categoryId, value } = pending;
    cancelPending();
    busy = true;
    const player = playerOf(viewedId());
    const category = getCategory(categoryId);
    try {
      await guarded(async () => {
        const result = await session.register(categoryId, value);
        selected = null;
        notice = '';
        if (result.finished) {
          navigate(`#/resultado/${result.game.id}`);
          return;
        }
        settle = {
          message: `✓ ${player.name} marcou ${value} de ${category.label}`,
          offerFinish: result.canFinish,
          timerId: scheduler.setTimeout(afterSettle, SETTLE_MS),
        };
        paint();
      });
    } finally {
      busy = false;
    }
  }

  async function afterSettle() {
    if (!settle) return;
    const { offerFinish: offer } = settle;
    settle = null;
    if (offer) {
      paint();
      await offerFinish();
      return;
    }
    session.followTurn();
    paint();
  }

  // ---------- escolha de valor ----------

  async function onPickValue(value) {
    if (busy) return;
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
    } else {
      startPending(value); // pontuação comum: prévia + contagem
      return;
    }

    await guarded(async () => {
      const result = mode === 'new' ? await session.register(categoryId, value) : await session.edit(pid, categoryId, value);
      selected = null;
      notice = '';
      if (result.finished) {
        navigate(`#/resultado/${result.game.id}`);
        return;
      }
      paint();
    });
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
    return boardEl({
      valueOf: (categoryId) => getScore(game(), viewedId(), categoryId),
      selectedId: selected?.categoryId ?? null,
      preview: pending ? { categoryId: pending.categoryId, value: pending.value } : null,
      onCell,
    });
  }

  // Valores em UMA linha (o zero por último).
  function valueButtons(categoryId, currentValue) {
    const values = orderedValues(getCategory(categoryId).values);
    return h('div', { class: 'values', style: `--cols:${values.length}` },
      values.map((v) =>
        h('button', {
          type: 'button',
          class: `btn btn-value${v === currentValue ? ' is-current' : ''}`,
          onclick: () => onPickValue(v),
        }, String(v))));
  }

  function pendingPanel() {
    const category = getCategory(pending.categoryId);
    return h('div', { class: 'panel pending' },
      h('h2', { class: 'panel-title' }, `Marcar ${pending.value} de ${category.label}`),
      h('span', { class: 'countdown-track' },
        h('span', { class: 'countdown-bar', style: `--duration:${CONFIRM_MS}ms` })),
      h('p', { class: 'hint' }, 'Toque em uma categoria para cancelar.'));
  }

  function panel() {
    const g = game();
    const pid = viewedId();
    const player = playerOf(pid);

    if (settle) {
      return h('div', { class: 'panel' }, h('p', { class: 'confirmation', role: 'status' }, settle.message));
    }
    if (pending) return pendingPanel();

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
