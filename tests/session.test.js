import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRepository, createMemoryAdapter } from '../src/storage/index.js';
import { createSession } from '../src/app/session.js';
import { currentPlayerId } from '../src/core/index.js';

const P = (id) => ({ id, name: `Jogador ${id}`, color: `#00000${id.length}` });
let n = 0;
const make = () => {
  const adapter = createMemoryAdapter();
  const repo = createRepository(adapter);
  return { adapter, repo, session: createSession({ repo, newId: () => `g${++n}`, now: () => 1000 + n }) };
};

test('sessão: iniciar partida mostra o jogador da vez e guarda o último grupo', async () => {
  const { session, repo } = make();
  await session.load();
  assert.equal(session.state.game, null);
  await session.startGame([P('a'), P('b'), P('c')]);
  assert.equal(session.state.viewedPlayerId, 'a');
  assert.deepEqual((await repo.getLastPlayers()).map((p) => p.id), ['a', 'b', 'c']);
});

test('sessão: pontuar grava e avança a vez; o tabuleiro exibido só muda com followTurn()', async () => {
  const { session, repo } = make();
  await session.startGame([P('a'), P('b')]);
  const r = await session.register('as', 3);
  assert.equal(r.finished, false);
  assert.equal(session.state.viewedPlayerId, 'a', 'ainda exibindo quem acabou de pontuar');
  assert.equal(currentPlayerId(session.state.game), 'b');
  session.followTurn();
  assert.equal(session.state.viewedPlayerId, 'b');
  assert.equal((await repo.getActiveGame()).scores.a.as, 3);
});

test('sessão: se a gravação falha, o estado em memória não muda', async () => {
  const { session, repo } = make();
  await session.startGame([P('a'), P('b')]);
  repo.saveGame = async () => { throw new Error('disco cheio'); };
  await assert.rejects(session.register('as', 3), /disco cheio/);
  assert.equal(session.state.game.turnsTaken, 0);
});

test('sessão: recarregar recupera a partida e o tabuleiro da vez', async () => {
  const { session, adapter } = make();
  await session.startGame([P('a'), P('b')]);
  await session.register('as', 1);
  const reopened = createSession({ repo: createRepository(adapter) });
  await reopened.load();
  assert.equal(reopened.state.game.turnsTaken, 1);
  assert.equal(reopened.state.viewedPlayerId, 'b');
});

test('sessão: partida completa, encerramento e histórico', async () => {
  const { session, repo } = make();
  await session.startGame([P('a'), P('b')]);
  const cats = ['as', 'full', 'quadra', 'duque', 'seguida', 'quina', 'terno', 'quadrada', 'sena', 'general'];
  let last;
  for (const c of cats) { await session.register(c, 0); last = await session.register(c, 0); }
  assert.equal(last.canFinish, true);
  assert.equal(session.state.game.status, 'active');
  await session.finish();
  assert.equal(session.state.game, null);
  assert.equal((await repo.listHistory()).length, 1);
  assert.equal((await session.latestFinished()).endReason, 'completed');
});

test('sessão: General de boca encerra e vai para o histórico', async () => {
  const { session } = make();
  await session.startGame([P('a'), P('b')]);
  const r = await session.register('general', 45);
  assert.equal(r.finished, true);
  assert.equal(session.state.game, null);
  assert.equal((await session.latestFinished()).endReason, 'general_de_boca');
});

test('sessão: abandonar descarta a partida e mantém o último grupo', async () => {
  const { session } = make();
  await session.startGame([P('a'), P('b')]);
  await session.abandon();
  assert.equal(session.state.game, null);
  assert.equal(session.state.lastPlayers.length, 2);
  assert.equal(await session.latestFinished(), null);
});
