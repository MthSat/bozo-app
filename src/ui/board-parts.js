// Peças visuais compartilhadas entre a partida (interativa) e a consulta (somente leitura).

import { h } from './dom.js';
import { getCategory, GENERAL_ID } from '../core/index.js';
import { readableOn } from '../app/player-rules.js';

export const BOARD_LAYOUT = Object.freeze([
  ['as', 'full', 'quadra'],
  ['duque', 'seguida', 'quina'],
  ['terno', 'quadrada', 'sena'],
]);

/** Faixa com todos os participantes. currentId (opcional) marca "Sua vez". */
export function stripEl({ players, currentId = null, viewedId, onSelect }) {
  return h('div', { class: 'strip', role: 'group', 'aria-label': 'Participantes' },
    players.map((p) => {
      const isCurrent = p.id === currentId;
      const isViewed = p.id === viewedId;
      return h('button', {
        type: 'button',
        class: `chip${isCurrent ? ' is-current' : ''}${isViewed ? ' is-viewed' : ''}`,
        style: `--chip:${p.color};--chip-ink:${readableOn(p.color)}`,
        'aria-current': isViewed ? 'true' : null,
        onclick: () => onSelect(p.id),
      },
      h('span', { class: 'chip-name' }, p.name),
      isCurrent ? h('span', { class: 'chip-turn' }, 'Sua vez') : null);
    }));
}

/**
 * Tabuleiro: 3 colunas × 3 linhas + linha final com ◀ General ▶.
 * valueOf(categoryId) → número ou null. prev/next: { name, onClick }.
 * interactive=false deixa as categorias inertes (consulta).
 */
export function boardEl({ valueOf, selectedId = null, onCell, prev, next, interactive = true }) {
  const cell = (categoryId) => {
    const category = getCategory(categoryId);
    const value = valueOf(categoryId);
    const isSelected = selectedId === categoryId;
    return h('button', {
      type: 'button',
      class: `cell cell-${categoryId}${value !== null ? ' is-filled' : ''}${isSelected ? ' is-selected' : ''}`,
      'aria-label': `${category.label}, ${value === null ? 'vazio' : value}`,
      'aria-pressed': interactive ? (isSelected ? 'true' : 'false') : null,
      disabled: !interactive,
      onclick: interactive ? () => onCell(categoryId) : null,
    },
    h('span', { class: 'cell-label' }, category.label),
    h('span', { class: 'cell-value' }, value === null ? '' : String(value)));
  };

  const arrow = (side, target) => h('button', {
    type: 'button',
    class: `cell arrow arrow-${side}`,
    'aria-label': `${side === 'prev' ? 'Jogador anterior' : 'Próximo jogador'}: ${target.name}`,
    onclick: target.onClick,
  },
  h('span', { class: 'arrow-icon', 'aria-hidden': 'true' }, side === 'prev' ? '◀' : '▶'),
  h('span', { class: 'arrow-name' }, target.name));

  return h('div', { class: 'board' },
    BOARD_LAYOUT.flat().map(cell),
    arrow('prev', prev),
    cell(GENERAL_ID),
    arrow('next', next));
}
