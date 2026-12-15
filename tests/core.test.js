import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORY_IDS, createGame, createRematch, registerScore, editScore, removeScore,
  finishGame, canFinish, currentPlayerId, turnInfo, emptyCategories, getScore,
  computeResult, playerTotal, totalTurns, GameRuleError, isValidValue,
} from '../src/core/index.js';

const P = (id, name = id) => ({ id, name, color: '#123456' });
const newGame = (n = 2) => createGame({ id: 'g1', players: Array.from({ length: n }, (_, i) => P(`p${i + 1}`)), now: 1000 });
const code = (fn) => { try { fn(); } catch (e) { return e instanceof GameRuleError ? e.code : `OTHER:${e.message}`; } return null; };

// Joga a partida inteira: cada jogador preenche as categorias na ordem, sempre com o valor `pick(cat, playerIdx)`.
function playAll(game, pick) {
  let g = game;
  while (currentPlayerId(g) !== null) {
    const pid = currentPlayerId(g);
    const idx = g.players.findIndex((p) => p.id === pid);
    const cat = emptyCategories(g, pid)[0];
    g = registerScore(g, pid, cat, pick(cat, idx));
  }
  return g;
}

test('criação: limites de jogadores e validações', () => {
  assert.equal(code(() => createGame({ id: 'x', players: [P('a')] })), 'INVALID_PLAYER_COUNT');
  assert.equal(code(() => createGame({ id: 'x', players: Array.from({ length: 21 }, (_, i) => P(`p${i}`)) })), 'INVALID_PLAYER_COUNT');
  assert.equal(code(() => createGame({ id: 'x', players: Array.from({ length: 20 }, (_, i) => P(`p${i}`)) })), null);
  assert.equal(code(() => createGame({ id: 'x', players: [P('a'), P('a')] })), 'DUPLICATE_PLAYER');
  assert.equal(code(() => createGame({ id: 'x', players: [P('a', '  '), P('b')] })), 'INVALID_PLAYER');
});

test('o primeiro jogador começa e a vez avança em ordem fixa', () => {
  let g = newGame(3);
  assert.equal(currentPlayerId(g), 'p1');
  g = registerScore(g, 'p1', 'as', 3);
  assert.equal(currentPlayerId(g), 'p2');
  g = registerScore(g, 'p2', 'as', 0);
  g = registerScore(g, 'p3', 'as', 5);
  assert.equal(currentPlayerId(g), 'p1');
  assert.deepEqual(turnInfo(g), { playerId: 'p1', playerTurn: 2, turnsPerPlayer: 10 });
});

test('só o jogador da vez registra; categoria preenchida e valor inválido são recusados', () => {
  const g = newGame();
  assert.equal(code(() => registerScore(g, 'p2', 'as', 1)), 'NOT_YOUR_TURN');
  assert.equal(code(() => registerScore(g, 'p1', 'as', 7)), 'INVALID_VALUE');
  assert.equal(code(() => registerScore(g, 'p1', 'full', 5)), 'INVALID_VALUE');
  assert.equal(code(() => registerScore(g, 'p1', 'xyz', 1)), 'UNKNOWN_CATEGORY');
  const g2 = registerScore(registerScore(g, 'p1', 'as', 1), 'p2', 'as', 1);
  assert.equal(code(() => registerScore(g2, 'p1', 'as', 2)), 'CATEGORY_FILLED');
});

test('zero é pontuação válida e conta como categoria preenchida', () => {
  const g = registerScore(newGame(), 'p1', 'sena', 0);
  assert.equal(getScore(g, 'p1', 'sena'), 0);
  assert.ok(!emptyCategories(g, 'p1').includes('sena'));
});

test('as funções não alteram o estado recebido', () => {
  const g = newGame();
  const snapshot = JSON.stringify(g);
  registerScore(g, 'p1', 'as', 1);
  assert.equal(JSON.stringify(g), snapshot);
});

test('valores "de boca" aceitos: 15, 25, 35 e 45', () => {
  let g = newGame();
  g = registerScore(g, 'p1', 'full', 15);
  g = registerScore(g, 'p2', 'seguida', 25);
  g = registerScore(g, 'p1', 'quadrada', 35);
  assert.equal(g.status, 'active');
});

test('edição não consome turno, é livre entre jogadores e valida o valor', () => {
  let g = registerScore(newGame(), 'p1', 'quadra', 8);
  g = registerScore(g, 'p2', 'quadra', 4);
  const before = g.turnsTaken;
  g = editScore(g, 'p1', 'quadra', 20); // p1 edita fora da própria vez
  g = editScore(g, 'p2', 'quadra', 0);
  assert.equal(g.turnsTaken, before);
  assert.equal(getScore(g, 'p1', 'quadra'), 20);
  assert.equal(getScore(g, 'p2', 'quadra'), 0);
  assert.equal(code(() => editScore(g, 'p1', 'quadra', 5)), 'INVALID_VALUE');
  assert.equal(code(() => editScore(g, 'p1', 'as', 1)), 'CATEGORY_EMPTY');
});

test('remoção esvazia a categoria sem devolver turno', () => {
  let g = registerScore(newGame(), 'p1', 'as', 4);
  const before = g.turnsTaken;
  g = removeScore(g, 'p1', 'as');
  assert.equal(getScore(g, 'p1', 'as'), null);
  assert.equal(g.turnsTaken, before);
  assert.equal(currentPlayerId(g), 'p2'); // a vez não volta
  assert.equal(code(() => removeScore(g, 'p1', 'as')), 'CATEGORY_EMPTY');
});

test('remoção sem refazer: a categoria fica vazia, vale 0 e a partida ainda encerra', () => {
  let g = registerScore(newGame(), 'p1', 'as', 5); // p1 turno 1
  g = registerScore(g, 'p2', 'as', 1);
  g = removeScore(g, 'p1', 'as');
  // p1 e p2 jogam o resto; p1 não refaz o Às
  while (currentPlayerId(g) !== null) {
    const pid = currentPlayerId(g);
    const cat = emptyCategories(g, pid).filter((c) => !(pid === 'p1' && c === 'as'))[0];
    g = registerScore(g, pid, cat, 0);
  }
  assert.ok(canFinish(g));
  assert.deepEqual(emptyCategories(g, 'p1'), ['as']);
  g = finishGame(g, { now: 5 });
  assert.equal(playerTotal(g, 'p1'), 0);
  assert.equal(g.status, 'finished');
});

test('encerramento: só depois de todos os turnos; registro extra é recusado; ainda dá para corrigir', () => {
  let g = newGame();
  assert.equal(code(() => finishGame(g)), 'NOT_COMPLETE');
  g = playAll(g, () => 0);
  assert.equal(g.turnsTaken, totalTurns(g));
  assert.equal(currentPlayerId(g), null);
  assert.ok(canFinish(g));
  assert.equal(code(() => registerScore(g, 'p1', 'as', 1)), 'TURNS_COMPLETE');
  g = editScore(g, 'p1', 'as', 5); // cancelou o diálogo e corrigiu
  g = finishGame(g, { now: 9 });
  assert.equal(g.endReason, 'completed');
  assert.equal(g.finishedAt, 9);
  assert.ok(!canFinish(g));
});

test('partida encerrada é imutável', () => {
  const g = finishGame(playAll(newGame(), () => 0));
  assert.equal(code(() => editScore(g, 'p1', 'as', 1)), 'GAME_FINISHED');
  assert.equal(code(() => removeScore(g, 'p1', 'as')), 'GAME_FINISHED');
  assert.equal(code(() => registerScore(g, 'p1', 'as', 1)), 'GAME_FINISHED');
  assert.equal(code(() => finishGame(g)), 'GAME_FINISHED');
});

test('General de boca no registro: encerra na hora, vencedor 999, demais pela soma parcial', () => {
  let g = newGame(3);
  g = registerScore(g, 'p1', 'as', 2);
  g = registerScore(g, 'p2', 'sena', 30);
  g = registerScore(g, 'p3', 'quina', 10);
  g = registerScore(g, 'p1', 'general', 45);
  assert.equal(g.status, 'finished');
  assert.equal(g.endReason, 'general_de_boca');
  assert.equal(g.generalDeBocaPlayerId, 'p1');

  const r = computeResult(g);
  assert.equal(r.type, 'general_de_boca');
  assert.deepEqual(r.winnerIds, ['p1']);
  assert.equal(r.entries[0].displayTotal, 999);
  assert.equal(r.entries[0].total, 47); // soma real preservada (2 + 45)
  assert.deepEqual(r.entries.map((e) => [e.playerId, e.position]), [['p1', 1], ['p2', 2], ['p3', 3]]);
});

test('General de boca por edição também encerra', () => {
  let g = registerScore(newGame(), 'p1', 'general', 40);
  g = registerScore(g, 'p2', 'as', 1);
  g = editScore(g, 'p2', 'as', 5);
  assert.equal(g.status, 'active');
  g = registerScore(g, 'p1', 'as', 1);
  g = registerScore(g, 'p2', 'general', 0);
  g = editScore(g, 'p2', 'general', 45);
  assert.equal(g.status, 'finished');
  assert.equal(g.generalDeBocaPlayerId, 'p2');
});

test('General de boca: com os demais empatados, ficam todos em 2º', () => {
  let g = newGame(3);
  g = registerScore(g, 'p1', 'as', 1);
  g = registerScore(g, 'p2', 'as', 1);
  g = registerScore(g, 'p3', 'general', 45);
  const r = computeResult(g);
  assert.deepEqual(r.entries.map((e) => [e.playerId, e.position]), [['p3', 1], ['p1', 2], ['p2', 2]]);
});

test('resultado: vencedor único com margem sobre o 2º', () => {
  const g = finishGame(playAll(newGame(3), (cat, i) => (i === 0 && cat === 'general' ? 40 : 0)));
  const r = computeResult(g);
  assert.equal(r.type, 'win');
  assert.deepEqual(r.winnerIds, ['p1']);
  assert.equal(r.margin, 40);
  assert.equal(r.entries[0].displayTotal, 40);
});

test('classificação com empate no meio: 1º, 2º, 2º, 3º', () => {
  // p1=40, p2=10, p3=10, p4=0
  let open = playAll(newGame(4), (cat, i) => (cat === 'general' ? [40, 0, 0, 0][i] : 0));
  open = editScore(open, 'p2', 'full', 10);
  open = editScore(open, 'p3', 'full', 10);
  const r = computeResult(finishGame(open));
  assert.deepEqual(r.entries.map((e) => [e.playerId, e.position]), [['p1', 1], ['p2', 2], ['p3', 2], ['p4', 3]]);
});

test('empate no topo entre 3 de 4: três em 1º e o quarto em 2º', () => {
  const open = playAll(newGame(4), (cat, i) => (cat === 'general' ? [40, 40, 40, 0][i] : 0));
  const r = computeResult(finishGame(open));
  assert.equal(r.type, 'tie');
  assert.deepEqual(r.winnerIds, ['p1', 'p2', 'p3']);
  assert.equal(r.margin, null);
  assert.deepEqual(r.entries.map((e) => e.position), [1, 1, 1, 2]);
});

test('resultado só existe para partida encerrada', () => {
  assert.throws(() => computeResult(newGame()));
});

test('jogar novamente: mesmos jogadores, cores e ordem; zera o resto', () => {
  const finished = finishGame(playAll(newGame(3), () => 0));
  const again = createRematch(finished, { id: 'g2', now: 2000 });
  assert.deepEqual(again.players, finished.players);
  assert.equal(currentPlayerId(again), 'p1');
  assert.equal(again.turnsTaken, 0);
  assert.equal(again.status, 'active');
  assert.deepEqual(again.scores, { p1: {}, p2: {}, p3: {} });
});

test('partida completa de 20 jogadores percorre 200 turnos', () => {
  const g = playAll(createGame({ id: 'big', players: Array.from({ length: 20 }, (_, i) => P(`p${i}`)) }), () => 0);
  assert.equal(g.turnsTaken, 200);
  assert.ok(canFinish(g));
});

test('são 10 categorias e todas aceitam o zero', () => {
  assert.equal(CATEGORY_IDS.length, 10);
  for (const id of CATEGORY_IDS) assert.ok(isValidValue(id, 0), id);
});
