// Repositório do Bozó: o que a aplicação usa para salvar e ler dados.
// Não conhece IndexedDB; recebe um adaptador (get / getAll / batch).
//
// Garantias:
//  - no máximo UMA partida ativa por vez;
//  - toda gravação composta (partida + ponteiro da ativa + último grupo) é atômica;
//  - partida encerrada nunca é sobrescrita;
//  - partida abandonada é apagada e não entra no histórico.

import { StorageError } from './errors.js';

const ACTIVE_GAME_KEY = 'activeGameId';
const LAST_PLAYERS_KEY = 'lastPlayers';

export function createRepository(adapter) {
  async function getMeta(key) {
    const record = await adapter.get('meta', key);
    return record ? record.value : null;
  }

  const putMeta = (key, value) => ({ type: 'put', store: 'meta', value: { key, value } });
  const delMeta = (key) => ({ type: 'delete', store: 'meta', key });
  const putGame = (game) => ({ type: 'put', store: 'games', value: game });
  const delGame = (id) => ({ type: 'delete', store: 'games', key: id });

  return {
    /** Partida em andamento, ou null. */
    async getActiveGame() {
      const id = await getMeta(ACTIVE_GAME_KEY);
      if (!id) return null;
      const game = await adapter.get('games', id);
      return game && game.status === 'active' ? game : null;
    },

    /**
     * Inicia uma partida: grava a partida, marca como ativa e guarda o grupo
     * de jogadores como "última partida iniciada".
     * Se já houver outra ativa: recusa (ACTIVE_GAME_EXISTS), a menos que
     * abandonPrevious seja true — então a anterior é descartada.
     */
    async startGame(game, { abandonPrevious = false } = {}) {
      if (game.status !== 'active') throw new StorageError('INVALID_GAME', 'Só é possível iniciar uma partida ativa.');
      if (await adapter.get('games', game.id)) throw new StorageError('GAME_EXISTS', 'Já existe uma partida com este id.');

      const ops = [];
      const previousId = await getMeta(ACTIVE_GAME_KEY);
      if (previousId) {
        const previous = await adapter.get('games', previousId);
        if (previous && previous.status === 'active') {
          if (!abandonPrevious) throw new StorageError('ACTIVE_GAME_EXISTS', 'Já existe uma partida em andamento.');
          ops.push(delGame(previousId));
        }
      }
      ops.push(
        putGame(game),
        putMeta(ACTIVE_GAME_KEY, game.id),
        putMeta(LAST_PLAYERS_KEY, game.players.map((p) => ({ id: p.id, name: p.name, color: p.color }))),
      );
      await adapter.batch(ops);
    },

    /**
     * Salva o estado atual da partida (chamar a cada lançamento, edição ou remoção).
     * Se a partida acabou de ser encerrada, ela deixa de ser a ativa e passa a
     * fazer parte do histórico, na mesma operação.
     */
    async saveGame(game) {
      const stored = await adapter.get('games', game.id);
      if (!stored) throw new StorageError('UNKNOWN_GAME', 'Partida não encontrada; use startGame primeiro.');
      if (stored.status === 'finished') {
        throw new StorageError('GAME_ALREADY_FINISHED', 'Partidas encerradas não podem ser alteradas.');
      }
      const activeId = await getMeta(ACTIVE_GAME_KEY);
      if (activeId !== game.id) {
        // Ex.: outra aba abandonou esta partida e iniciou outra.
        throw new StorageError('NOT_ACTIVE_GAME', 'Esta partida não é mais a partida ativa.');
      }
      const ops = [putGame(game)];
      if (game.status === 'finished') ops.push(delMeta(ACTIVE_GAME_KEY));
      await adapter.batch(ops);
    },

    /** Descarta a partida ativa (não vai para o histórico). O último grupo é mantido. */
    async abandonActiveGame() {
      const id = await getMeta(ACTIVE_GAME_KEY);
      if (!id) return false;
      await adapter.batch([delGame(id), delMeta(ACTIVE_GAME_KEY)]);
      return true;
    },

    /** Jogadores da última partida iniciada (mesmo que abandonada), ou []. */
    async getLastPlayers() {
      return (await getMeta(LAST_PLAYERS_KEY)) ?? [];
    },

    /** Partidas encerradas, da mais recente para a mais antiga (por data de conclusão). */
    async listHistory() {
      const games = await adapter.getAll('games');
      return games
        .filter((g) => g.status === 'finished')
        .sort((a, b) => b.finishedAt - a.finishedAt || b.startedAt - a.startedAt);
    },

    async getGame(id) {
      return adapter.get('games', id);
    },
  };
}
