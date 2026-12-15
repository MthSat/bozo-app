// Testes do repositório, escritos uma vez e executados em dois ambientes:
//  - Node, com o adaptador em memória (tests/storage.test.js)
//  - Navegador, com o IndexedDB real (tests/browser/idb-check.html)
//
// Cada ambiente fornece make(): Promise<{ repo, reopen(), cleanup() }>
//   reopen() simula fechar e reabrir o app, devolvendo um repositório novo sobre os mesmos dados.

import {
  createGame, registerScore, editScore, removeScore, finishGame, currentPlayerId,
  emptyCategories, computeResult,
} from '../src/core/index.js';

const players = (n, prefix = 'p') =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i + 1}`, name: `Jogador ${prefix}${i + 1}`, color: '#336699' }));

const newGame = (id, n = 2, startedAt = 1000, prefix = 'p') =>
  createGame({ id, players: players(n, prefix), now: startedAt });

function playAllAndFinish(game, now) {
  let g = game;
  while (currentPlayerId(g) !== null) {
    const pid = currentPlayerId(g);
    g = registerScore(g, pid, emptyCategories(g, pid)[0], 0);
  }
  return finishGame(g, { now });
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const helpers = {
  eq(actual, expected, msg = '') {
    if (!same(actual, expected)) {
      throw new Error(`${msg} esperado ${JSON.stringify(expected)}, recebido ${JSON.stringify(actual)}`);
    }
  },
  ok(cond, msg = 'condição falsa') {
    if (!cond) throw new Error(msg);
  },
  async rejectsWith(promise, code) {
    try {
      await promise;
    } catch (e) {
      if (e.code === code) return;
      throw new Error(`esperado erro ${code}, recebido ${e.code ?? e.message}`);
    }
    throw new Error(`esperado erro ${code}, mas a operação funcionou`);
  },
};

export const tests = [
  {
    name: 'banco vazio: sem partida ativa, sem último grupo, sem histórico',
    async run({ repo }, { eq }) {
      eq(await repo.getActiveGame(), null);
      eq(await repo.getLastPlayers(), []);
      eq(await repo.listHistory(), []);
    },
  },
  {
    name: 'startGame grava a partida, marca como ativa e guarda o último grupo',
    async run({ repo }, { eq }) {
      const g = newGame('g1', 3);
      await repo.startGame(g);
      eq(await repo.getActiveGame(), g);
      eq(await repo.getLastPlayers(), g.players);
    },
  },
  {
    name: 'saveGame a cada lançamento: a partida sobrevive a fechar e reabrir o app',
    async run(env, { eq }) {
      let g = newGame('g1');
      await env.repo.startGame(g);
      g = registerScore(g, 'p1', 'as', 4);
      await env.repo.saveGame(g);
      g = registerScore(g, 'p2', 'general', 40);
      await env.repo.saveGame(g);
      g = editScore(g, 'p1', 'as', 5);
      await env.repo.saveGame(g);
      g = removeScore(g, 'p2', 'general');
      await env.repo.saveGame(g);

      const reopened = await env.reopen();
      eq(await reopened.getActiveGame(), g);
    },
  },
  {
    name: 'startGame com partida ativa e sem confirmação: recusa e não altera nada',
    async run({ repo }, { eq, rejectsWith }) {
      const first = newGame('g1', 2, 1000, 'a');
      await repo.startGame(first);
      await rejectsWith(repo.startGame(newGame('g2', 2, 2000, 'b')), 'ACTIVE_GAME_EXISTS');
      eq(await repo.getActiveGame(), first);
      eq(await repo.getLastPlayers(), first.players);
      eq(await repo.getGame('g2'), null);
    },
  },
  {
    name: 'abandonar e iniciar nova: a anterior some, a nova vira ativa e o último grupo é o novo',
    async run({ repo }, { eq }) {
      await repo.startGame(newGame('g1', 2, 1000, 'a'));
      const second = newGame('g2', 3, 2000, 'b');
      await repo.startGame(second, { abandonPrevious: true });
      eq(await repo.getActiveGame(), second);
      eq(await repo.getGame('g1'), null);
      eq(await repo.listHistory(), []);
      eq(await repo.getLastPlayers(), second.players);
    },
  },
  {
    name: 'abandonActiveGame: descarta a partida, mantém o último grupo, não vai para o histórico',
    async run({ repo }, { eq, ok }) {
      const g = newGame('g1', 2, 1000, 'a');
      await repo.startGame(g);
      ok((await repo.abandonActiveGame()) === true);
      eq(await repo.getActiveGame(), null);
      eq(await repo.getGame('g1'), null);
      eq(await repo.listHistory(), []);
      eq(await repo.getLastPlayers(), g.players);
      ok((await repo.abandonActiveGame()) === false);
    },
  },
  {
    name: 'encerrar: sai da ativa e entra no histórico na mesma operação',
    async run({ repo }, { eq, ok }) {
      let g = newGame('g1');
      await repo.startGame(g);
      g = playAllAndFinish(g, 5000);
      await repo.saveGame(g);
      eq(await repo.getActiveGame(), null);
      const history = await repo.listHistory();
      eq(history.length, 1);
      eq(history[0], g);
      ok(computeResult(history[0]).entries.length === 2);
    },
  },
  {
    name: 'histórico: mais recente primeiro, por data de conclusão',
    async run({ repo }) {
      const finishAt = [3000, 9000, 6000];
      for (let i = 0; i < finishAt.length; i += 1) {
        const g = playAllAndFinish(newGame(`g${i + 1}`, 2, 1000 + i), finishAt[i]);
        await repo.startGame(newGame(`g${i + 1}`, 2, 1000 + i));
        await repo.saveGame(g);
      }
      const ids = (await repo.listHistory()).map((g) => g.id);
      if (!same(ids, ['g2', 'g3', 'g1'])) throw new Error(`ordem errada: ${ids}`);
    },
  },
  {
    name: 'General de boca é salvo e aparece no histórico com a causa do encerramento',
    async run({ repo }, { eq }) {
      let g = newGame('g1', 3);
      await repo.startGame(g);
      g = registerScore(g, 'p1', 'as', 2);
      g = registerScore(g, 'p2', 'as', 1);
      g = registerScore(g, 'p3', 'general', 45, { now: 7000 });
      await repo.saveGame(g);
      const [saved] = await repo.listHistory();
      eq(saved.endReason, 'general_de_boca');
      eq(saved.generalDeBocaPlayerId, 'p3');
      eq(await repo.getActiveGame(), null);
    },
  },
  {
    name: 'partida encerrada não pode ser sobrescrita',
    async run({ repo }, { rejectsWith }) {
      let g = newGame('g1');
      await repo.startGame(g);
      g = playAllAndFinish(g, 5000);
      await repo.saveGame(g);
      await rejectsWith(repo.saveGame(g), 'GAME_ALREADY_FINISHED');
    },
  },
  {
    name: 'saveGame recusa partida nunca iniciada e partida que deixou de ser a ativa',
    async run({ repo }, { rejectsWith }) {
      await rejectsWith(repo.saveGame(newGame('x')), 'UNKNOWN_GAME');

      const old = newGame('g1', 2, 1000, 'a');
      await repo.startGame(old);
      await repo.startGame(newGame('g2', 2, 2000, 'b'), { abandonPrevious: true });
      // "outra aba" ainda segura a partida antiga e tenta salvar
      await rejectsWith(repo.saveGame(registerScore(old, 'a1', 'as', 1)), 'UNKNOWN_GAME');
    },
  },
  {
    name: 'startGame recusa id repetido e partida que não está ativa',
    async run({ repo }, { rejectsWith }) {
      const g = newGame('g1');
      await repo.startGame(g);
      await rejectsWith(repo.startGame(g, { abandonPrevious: true }), 'GAME_EXISTS');
      await rejectsWith(repo.startGame(playAllAndFinish(newGame('g9'), 1)), 'INVALID_GAME');
    },
  },
  {
    name: 'os dados lidos são cópias: alterar o retorno não altera o que está salvo',
    async run({ repo }, { eq }) {
      const g = newGame('g1');
      await repo.startGame(g);
      const read = await repo.getActiveGame();
      read.scores.p1.as = 99;
      read.players[0].name = 'Alterado';
      eq(await repo.getActiveGame(), g);
    },
  },
  {
    name: 'depois de uma partida encerrada, dá para iniciar outra sem confirmação',
    async run({ repo }, { eq }) {
      let g = newGame('g1', 2, 1000, 'a');
      await repo.startGame(g);
      await repo.saveGame(playAllAndFinish(g, 5000));
      const next = newGame('g2', 3, 6000, 'b');
      await repo.startGame(next);
      eq(await repo.getActiveGame(), next);
      eq((await repo.listHistory()).length, 1);
      eq(await repo.getLastPlayers(), next.players);
    },
  },
];
