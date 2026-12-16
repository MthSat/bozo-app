// Sessão do app: junta o núcleo de regras com o repositório.
// Cada ação valida pelas regras, GRAVA e só então atualiza o estado em memória;
// se a gravação falhar, o estado não muda e o erro chega à interface.

import {
  createGame, currentPlayerId, registerScore, editScore, removeScore, finishGame, canFinish,
} from '../core/index.js';

export function defaultNewId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createSession({ repo, newId = defaultNewId, now = () => Date.now() }) {
  const state = {
    game: null,            // partida ativa (ou null)
    lastPlayers: [],       // sugestão para a próxima partida
    viewedPlayerId: null,  // tabuleiro que está na tela
  };

  async function commit(next) {
    await repo.saveGame(next);
    if (next.status === 'active') {
      state.game = next;
    } else {
      state.game = null;
      state.viewedPlayerId = null;
    }
    return next;
  }

  return {
    state,
    repo,

    async load() {
      state.game = await repo.getActiveGame();
      state.lastPlayers = await repo.getLastPlayers();
      state.viewedPlayerId = state.game ? (currentPlayerId(state.game) ?? state.game.players[0].id) : null;
    },

    async startGame(players, { abandonPrevious = false } = {}) {
      const game = createGame({ id: newId(), players, now: now() });
      await repo.startGame(game, { abandonPrevious });
      state.game = game;
      state.lastPlayers = game.players.map((p) => ({ ...p }));
      state.viewedPlayerId = currentPlayerId(game);
      return game;
    },

    async abandon() {
      await repo.abandonActiveGame();
      state.game = null;
      state.viewedPlayerId = null;
    },

    viewPlayer(playerId) {
      if (state.game?.scores[playerId]) state.viewedPlayerId = playerId;
    },

    /** Pontua para o jogador da vez. O tabuleiro exibido só muda quando a tela chamar followTurn(). */
    async register(categoryId, value) {
      const game = state.game;
      const next = registerScore(game, currentPlayerId(game), categoryId, value, { now: now() });
      await commit(next);
      return { game: next, finished: next.status === 'finished', canFinish: canFinish(next) };
    },

    /** Passa a exibir o tabuleiro do jogador da vez. */
    followTurn() {
      if (state.game) state.viewedPlayerId = currentPlayerId(state.game) ?? state.viewedPlayerId;
    },

    async edit(playerId, categoryId, value) {
      const next = editScore(state.game, playerId, categoryId, value, { now: now() });
      await commit(next);
      return { game: next, finished: next.status === 'finished' };
    },

    async remove(playerId, categoryId) {
      const next = removeScore(state.game, playerId, categoryId);
      await commit(next);
      return { game: next };
    },

    async finish() {
      const next = finishGame(state.game, { now: now() });
      await commit(next);
      return next;
    },

    /** Partida encerrada pelo id, ou null (inexistente ou ainda em andamento). */
    async getFinishedGame(id) {
      const game = await repo.getGame(id);
      return game && game.status === 'finished' ? game : null;
    },

    async latestFinished() {
      return (await repo.listHistory())[0] ?? null;
    },
  };
}
