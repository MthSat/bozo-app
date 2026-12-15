import { h } from './dom.js';
import { APP_VERSION } from '../version.js';

export function renderConfig() {
  return h('section', { class: 'screen config' },
    h('h1', { class: 'screen-title' }, 'Configurações'),
    h('div', { class: 'card' },
      h('h2', null, 'Sobre o Bozó'),
      h('p', null, 'Marcador de pontos para o jogo de Bozó. Não substitui o jogo: registra as jogadas, controla a vez e mostra o resultado.'),
      h('p', { class: 'version' }, `Versão ${APP_VERSION}`)));
}
