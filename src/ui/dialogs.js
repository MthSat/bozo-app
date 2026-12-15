// Diálogos modais próprios (sem <dialog> nativo), acessíveis por teclado.

import { h } from './dom.js';

let defaultRoot = null;
let counter = 0;

export function setDialogRoot(el) {
  defaultRoot = el;
}

/**
 * Mostra um diálogo e devolve o `value` da ação escolhida.
 * actions: [{ label, value, kind: 'primary'|'secondary'|'danger', cancel?: true }]
 * Esc ou toque fora = ação marcada como cancel (ou a primeira).
 * O foco inicial vai para a ação de cancelar (mais segura).
 */
export function choose({ title, message, actions, root = defaultRoot }) {
  return new Promise((resolve) => {
    const previousFocus = globalThis.document?.activeElement;
    const cancelAction = actions.find((a) => a.cancel) ?? actions[0];
    const titleId = `dialog-title-${++counter}`;

    const close = (value) => {
      overlay.remove();
      previousFocus?.focus?.();
      resolve(value);
    };

    const buttons = actions.map((a) =>
      h('button', { type: 'button', class: `btn btn-${a.kind ?? 'secondary'}`, onclick: () => close(a.value) }, a.label));

    const onKeydown = (event) => {
      if (event.key === 'Escape') {
        close(cancelAction.value);
      } else if (event.key === 'Tab' && buttons.length > 1) {
        const index = buttons.indexOf(globalThis.document?.activeElement);
        const next = event.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length;
        event.preventDefault();
        buttons[next].focus();
      }
    };

    const overlay = h('div', {
      class: 'overlay',
      onkeydown: onKeydown,
      onclick: (event) => { if (event.target === overlay) close(cancelAction.value); },
    },
    h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
      h('h2', { class: 'dialog-title', id: titleId }, title),
      message ? h('p', { class: 'dialog-message' }, message) : null,
      h('div', { class: 'dialog-actions' }, buttons)));

    root.append(overlay);
    buttons[actions.indexOf(cancelAction)].focus();
  });
}

export function confirm({ title, message, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger = false, root }) {
  return choose({
    title, message, root,
    actions: [
      { label: cancelLabel, value: false, kind: 'secondary', cancel: true },
      { label: confirmLabel, value: true, kind: danger ? 'danger' : 'primary' },
    ],
  });
}

export function alert({ title, message, buttonLabel = 'OK', root }) {
  return choose({ title, message, root, actions: [{ label: buttonLabel, value: true, kind: 'primary', cancel: true }] });
}

export const dialogs = { choose, confirm, alert };
