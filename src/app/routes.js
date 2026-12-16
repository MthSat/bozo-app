import { renderHome } from '../ui/home-view.js';
import { renderSetup } from '../ui/setup-view.js';
import { renderGame } from '../ui/game-view.js';
import { renderResult } from '../ui/result-view.js';
import { renderHistory } from '../ui/history-view.js';
import { renderFinishedBoard } from '../ui/finished-board-view.js';
import { renderConfig } from '../ui/static-views.js';
import { ensureNoActiveGame } from './guard.js';

export function buildRoutes({ session, dialogs, services }) {
  const hasGame = () => session.state.game !== null;
  const ctxFor = ({ navigate, params }) => ({ session, dialogs, services, navigate, params });

  return {
    // Início: botão Nova partida, ou o cartão "Partida em andamento" (Continuar / Abandonar).
    '/inicio': async (ctx) => renderHome(ctxFor(ctx)),

    // "Jogar": partida ativa ou fluxo de nova partida (spec 2.3).
    '/jogar': async (ctx) => (hasGame() ? renderGame(ctxFor(ctx)) : { redirect: '#/jogar/nova' }),

    '/jogar/nova': async (ctx) => {
      if (!(await ensureNoActiveGame({ session, dialogs }))) return { redirect: '#/jogar' };
      return renderSetup(ctxFor(ctx));
    },

    // Logo após encerrar a partida.
    '/resultado/:id': async (ctx) => renderResult({ ...ctxFor(ctx), mode: 'post' }),
    '/resultado/:id/tabuleiro': async (ctx) => renderFinishedBoard({ ...ctxFor(ctx), mode: 'post' }),

    // Consulta.
    '/historico': async (ctx) => renderHistory(ctxFor(ctx)),
    '/historico/:id': async (ctx) => renderResult({ ...ctxFor(ctx), mode: 'history' }),
    '/historico/:id/tabuleiro': async (ctx) => renderFinishedBoard({ ...ctxFor(ctx), mode: 'history' }),

    '/config': async () => renderConfig(),
  };
}

/** Tela ao abrir o app sem endereço: direto no tabuleiro se houver partida em andamento. */
export function initialHash(session) {
  return session.state.game ? '#/jogar' : '#/inicio';
}

/** Item do menu que fica destacado em cada rota. */
export function menuKeyFor(path) {
  if (path === '/inicio') return 'inicio';
  if (path.startsWith('/jogar') || path.startsWith('/resultado')) return 'jogar';
  if (path.startsWith('/historico')) return 'historico';
  if (path === '/config') return 'config';
  return null;
}
