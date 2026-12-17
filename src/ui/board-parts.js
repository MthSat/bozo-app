// Peças visuais compartilhadas entre a partida (interativa) e a consulta (somente leitura).

import { h } from './dom.js';
import { getCategory, GENERAL_ID } from '../core/index.js';
import { readableOn } from '../app/player-rules.js';

export const BOARD_LAYOUT = Object.freeze([
  ['as', 'full', 'quadra'],
  ['duque', 'seguida', 'quina'],
  ['terno', 'quadrada', 'sena'],
]);

/** Valores na ordem de exibição: o zero vai por último (como "riscar" a categoria). */
export function orderedValues(values) {
  return [...values.filter((v) => v !== 0), ...values.filter((v) => v === 0)];
}

/**
 * Faixa com todos os participantes. currentId (opcional) marca o jogador da vez:
 * seta ▼, cor cheia e "Sua vez"; os demais ficam levemente apagados.
 */
export function stripEl({ players, currentId = null, viewedId, onSelect }) {
  return h('div', { class: 'strip', role: 'group', 'aria-label': 'Participantes' },
    players.map((p) => {
      const isCurrent = p.id === currentId;
      const isViewed = p.id === viewedId;
      const isDim = currentId !== null && !isCurrent;
      return h('button', {
        type: 'button',
        class: `chip${isCurrent ? ' is-current' : ''}${isViewed ? ' is-viewed' : ''}${isDim ? ' is-dim' : ''}`,
        style: `--chip:${p.color};--chip-ink:${readableOn(p.color)}`,
        title: p.name,
        'aria-current': isViewed ? 'true' : null,
        onclick: () => onSelect(p.id),
      },
      isCurrent ? h('span', { class: 'chip-pointer', 'aria-hidden': 'true' }, '▼') : null,
      h('span', { class: 'chip-name' }, p.name),
      isCurrent ? h('span', { class: 'chip-turn' }, 'Sua vez') : null);
    }));
}

/**
 * Tabuleiro: 3 colunas × 3 linhas + General centralizado na última linha.
 * valueOf(categoryId) → número ou null.
 * preview: { categoryId, value } mostra um valor ainda não registrado.
 * interactive=false deixa as categorias inertes (consulta).
 * A navegação entre jogadores é feita pela faixa de participantes.
 */
export function boardEl({ valueOf, selectedId = null, preview = null, onCell, interactive = true }) {
  const cell = (categoryId) => {
    const category = getCategory(categoryId);
    const isPreview = preview?.categoryId === categoryId; // valor escolhido, ainda não confirmado
    const value = isPreview ? preview.value : valueOf(categoryId);
    const isSelected = selectedId === categoryId;
    return h('button', {
      type: 'button',
      class: `cell cell-${categoryId}${value !== null ? ' is-filled' : ''}${isSelected ? ' is-selected' : ''}${isPreview ? ' is-preview' : ''}`,
      'aria-label': `${category.label}, ${value === null ? 'vazio' : value}${isPreview ? ' (prévia)' : ''}`,
      'aria-pressed': interactive ? (isSelected ? 'true' : 'false') : null,
      disabled: !interactive,
      onclick: interactive ? () => onCell(categoryId) : null,
    },
    h('span', { class: 'cell-label' }, category.label),
    h('span', { class: 'cell-value' }, value === null ? '' : String(value)));
  };

    // Camada decorativa: as linhas do "#" e o U da coluna do meio.
    // Não recebe toques e fica escondida de leitores de tela; os botões das células ficam por cima.
  const ink = h('span', { class: 'board-ink', 'aria-hidden': 'true' },
    h('span', { class: 'ink-h ink-h1' }),
    h('span', { class: 'ink-h ink-h2' }),
    h('span', { class: 'ink-u' }));

  return h('div', { class: 'board' }, ink, BOARD_LAYOUT.flat().map(cell), cell(GENERAL_ID));
}
