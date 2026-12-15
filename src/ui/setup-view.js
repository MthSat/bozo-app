// Seleção de jogadores (spec 4): cartões, formulário na própria tela, botão Iniciar.

import { h, setChildren } from './dom.js';
import { MIN_PLAYERS, MAX_PLAYERS } from '../core/index.js';
import {
  PALETTE, NAME_MAX_LENGTH, colorName, firstFreeColor, readableOn, validateNewPlayer,
} from '../app/player-rules.js';
import { defaultNewId } from '../app/session.js';

export function renderSetup({ session, navigate, dialogs, newId = defaultNewId }) {
  const candidates = session.state.lastPlayers.map((p) => ({ ...p }));
  let selected = candidates.map((p) => p.id); // a ordem de seleção é a ordem de jogo
  let formOpen = candidates.length === 0;
  const draft = { name: '', color: firstFreeColor(candidates), error: '' };
  let starting = false;
  let nameInput = null;

  const root = h('section', { class: 'screen setup' });

  function toggle(id) {
    selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    paint();
  }

  function addPlayer(event) {
    event.preventDefault();
    const result = validateNewPlayer({ name: draft.name, color: draft.color }, candidates);
    if (!result.ok) {
      draft.error = result.error;
      paint();
      return;
    }
    const player = { id: newId(), name: result.name, color: result.color };
    candidates.push(player);
    selected.push(player.id);
    draft.name = '';
    draft.color = firstFreeColor(candidates);
    draft.error = '';
    paint();
    nameInput?.focus();
  }

  async function start() {
    if (starting) return;
    starting = true;
    paint();
    try {
      const players = selected.map((id) => candidates.find((p) => p.id === id));
      await session.startGame(players);
      navigate('#/jogar');
    } catch (error) {
      starting = false;
      await dialogs.alert({ title: 'Não foi possível iniciar', message: error.message });
      paint();
    }
  }

  function playerCard(player) {
    const position = selected.indexOf(player.id);
    const isSelected = position >= 0;
    return h('li', null,
      h('button', {
        type: 'button',
        class: `player-card${isSelected ? ' is-selected' : ''}`,
        'aria-pressed': isSelected ? 'true' : 'false',
        'aria-label': `${player.name}, ${colorName(player.color)}${isSelected ? `, jogador ${position + 1}` : ', não selecionado'}`,
        onclick: () => toggle(player.id),
      },
      h('span', { class: 'swatch', style: `background:${player.color}` }),
      h('span', { class: 'player-card-name' }, player.name),
      isSelected ? h('span', { class: 'order-badge' }, String(position + 1)) : null));
  }

  function colorPicker() {
    const used = new Set(candidates.map((p) => p.color.toLowerCase()));
    return h('div', { class: 'color-grid', role: 'group', 'aria-label': 'Cor do jogador' },
      PALETTE.map((c) => {
        const taken = used.has(c.hex.toLowerCase());
        const chosen = draft.color?.toLowerCase() === c.hex.toLowerCase();
        return h('button', {
          type: 'button',
          class: `color-option${chosen ? ' is-chosen' : ''}`,
          style: `background:${c.hex};color:${readableOn(c.hex)}`,
          'aria-label': `${c.name}${taken ? ' (em uso)' : ''}`,
          'aria-pressed': chosen ? 'true' : 'false',
          disabled: taken,
          onclick: () => { draft.color = c.hex; draft.error = ''; paint(); },
        }, chosen ? '✓' : '');
      }));
  }

  function form() {
    nameInput = h('input', {
      type: 'text', id: 'new-player-name', class: 'input', value: draft.name,
      maxlength: NAME_MAX_LENGTH, autocomplete: 'off', placeholder: 'Nome do jogador',
      oninput: (e) => { draft.name = e.target.value; },
    });
    return h('form', { class: 'player-form', onsubmit: addPlayer, novalidate: true },
      h('label', { for: 'new-player-name', class: 'field-label' }, 'Nome'),
      nameInput,
      h('span', { class: 'field-label' }, 'Cor'),
      colorPicker(),
      draft.error ? h('p', { class: 'form-error', role: 'alert' }, draft.error) : null,
      h('button', { type: 'submit', class: 'btn btn-secondary' }, 'Adicionar'));
  }

  function paint() {
    const count = selected.length;
    const valid = count >= MIN_PLAYERS && count <= MAX_PLAYERS;
    setChildren(root,
      h('h1', { class: 'screen-title' }, 'Quem vai jogar?'),
      candidates.length > 0
        ? h('p', { class: 'hint' }, 'Toque nos cartões para escolher. A ordem de seleção é a ordem de jogo.')
        : h('p', { class: 'hint' }, `Adicione de ${MIN_PLAYERS} a ${MAX_PLAYERS} jogadores.`),
      candidates.length > 0 ? h('ul', { class: 'player-cards' }, candidates.map(playerCard)) : null,
      formOpen
        ? form()
        : h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => { formOpen = true; paint(); nameInput?.focus(); } }, 'Adicionar jogador'),
      h('div', { class: 'start-bar' },
        h('p', { class: 'start-count', 'aria-live': 'polite' },
          valid ? `${count} jogadores selecionados` : `Selecione de ${MIN_PLAYERS} a ${MAX_PLAYERS} jogadores (${count})`),
        h('button', { type: 'button', class: 'btn btn-primary btn-large', disabled: !valid || starting, onclick: start }, 'Iniciar partida')));
  }

  paint();
  return root;
}
