import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, byClass, buttonByText, find, findAll, hasClass, tap, text, flush } from './helpers/fake-dom.js';
import { scriptedDialogs } from './helpers/scripted-dialogs.js';

installFakeDom();

const { createRepository, createMemoryAdapter } = await import('../src/storage/index.js');
const { createSession } = await import('../src/app/session.js');
const { createRouter, matchRoute } = await import('../src/app/router.js');
const { buildRoutes } = await import('../src/app/routes.js');
const { renderResult } = await import('../src/ui/result-view.js');
const { renderHistory } = await import('../src/ui/history-view.js');
const { renderFinishedBoard } = await import('../src/ui/finished-board-view.js');
const { h } = await import('../src/ui/dom.js');
const { PALETTE } = await import('../src/app/player-rules.js');
const core = await import('../src/core/index.js');

let seq = 0;
function env({ answers = [] } = {}) {
  const repo = createRepository(createMemoryAdapter());
  const session = createSession({ repo, newId: () => `new${++seq}` });
  const dialogs = scriptedDialogs(answers);
  const navigations = [];
  return { repo, session, dialogs, navigations, navigate: (hash) => navigations.push(hash) };
}

const mkPlayers = (...names) => names.map((name, i) => ({ id: name.toLowerCase(), name, color: PALETTE[i].hex }));

/** Cria e grava uma partida encerrada. pick(cat, playerIndex) define os valores lançados. */
async function seedFinished(repo, { id, names, pick = () => 0, finishedAt, generalDeBoca = false }) {
  let g = core.createGame({ id, players: mkPlayers(...names), now: finishedAt - 5000 });
  await repo.startGame(g);
  if (generalDeBoca) {
    g = core.registerScore(g, g.players[0].id, 'general', 45, { now: finishedAt });
  } else {
    while (core.currentPlayerId(g) !== null) {
      const pid = core.currentPlayerId(g);
      const idx = g.players.findIndex((p) => p.id === pid);
      const cat = core.emptyCategories(g, pid)[0];
      g = core.registerScore(g, pid, cat, pick(cat, idx));
    }
    g = core.finishGame(g, { now: finishedAt });
  }
  await repo.saveGame(g);
  return g;
}
const winGame = (repo, id, finishedAt) =>
  seedFinished(repo, { id, names: ['Ana', 'Bruno'], finishedAt, pick: (c, i) => (c === 'general' && i === 0 ? 40 : 0) });

const rowsOf = (root) => byClass(root, 'ranking-row');
const rowText = (row) => text(row);

// ---------- resultado ----------
test('resultado: vencedor único com margem, ranking em lista e vencedor destacado', async () => {
  const e = env();
  await seedFinished(e.repo, { id: 'g1', names: ['Ana', 'Bruno', 'Carla'], finishedAt: 5000,
    pick: (c, i) => (c === 'general' ? [40, 0, 0][i] : (c === 'as' ? [3, 5, 1][i] : 0)) });
  const root = await renderResult({ ...e, params: { id: 'g1' }, mode: 'post' });
  assert.match(text(byClass(root, 'headline')[0]), /Ana venceu por 38 pontos/);
  const rows = rowsOf(root);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => text(byClass(r, 'ranking-pos')[0])), ['1º', '2º', '3º']);
  assert.ok(hasClass(rows[0], 'is-winner') && !hasClass(rows[1], 'is-winner'));
  assert.equal(text(byClass(rows[0], 'ranking-total')[0]), '43');
  assert.match(rowText(rows[0]), /Ana/);
});

test('resultado: empate no topo aparece como empate e usa posições consecutivas', async () => {
  const e = env();
  await seedFinished(e.repo, { id: 'g1', names: ['Ana', 'Bruno', 'Carla', 'Davi'], finishedAt: 5000,
    pick: (c, i) => (c === 'general' ? [40, 40, 40, 0][i] : 0) });
  const root = await renderResult({ ...e, params: { id: 'g1' } });
  assert.match(text(byClass(root, 'headline')[0]), /Empate!/);
  assert.match(text(root), /Empate entre Ana, Bruno e Carla/);
  assert.deepEqual(rowsOf(root).map((r) => text(byClass(r, 'ranking-pos')[0])), ['1º', '1º', '1º', '2º']);
  assert.equal(rowsOf(root).filter((r) => hasClass(r, 'is-winner')).length, 3);
});

test('resultado: General de boca mostra 999 e a soma real em tamanho menor', async () => {
  const e = env();
  await seedFinished(e.repo, { id: 'g1', names: ['Ana', 'Bruno'], finishedAt: 5000, generalDeBoca: true });
  const root = await renderResult({ ...e, params: { id: 'g1' } });
  assert.match(text(byClass(root, 'headline')[0]), /General de boca! Ana venceu na hora/);
  const first = rowsOf(root)[0];
  assert.equal(text(byClass(first, 'ranking-total')[0]), '999');
  assert.match(text(byClass(first, 'ranking-real')[0]), /soma real 45/);
});

test('resultado: quatro ações após a partida; três na consulta do histórico', async () => {
  const e = env();
  await winGame(e.repo, 'g1', 5000);
  const post = await renderResult({ ...e, params: { id: 'g1' }, mode: 'post' });
  assert.deepEqual(byClass(post, 'result-actions')[0].children.map(text),
    ['Jogar novamente', 'Compartilhar resultado', 'Ver tabuleiro completo', 'Voltar ao início']);
  const hist = await renderResult({ ...e, params: { id: 'g1' }, mode: 'history' });
  assert.deepEqual(byClass(hist, 'result-actions')[0].children.map(text),
    ['Ver tabuleiro completo', 'Compartilhar resultado', 'Voltar ao histórico']);
});

test('resultado: navegação das ações e id inexistente', async () => {
  const e = env();
  await winGame(e.repo, 'g1', 5000);
  const root = await renderResult({ ...e, params: { id: 'g1' }, mode: 'post' });
  await tap(buttonByText(root, 'Ver tabuleiro completo'));
  await tap(buttonByText(root, 'Voltar ao início'));
  assert.deepEqual(e.navigations, ['#/resultado/g1/tabuleiro', '#/inicio']);

  assert.deepEqual(await renderResult({ ...e, params: { id: 'nao-existe' } }), { redirect: '#/historico' });
});

test('resultado: partida ainda em andamento não tem tela de resultado', async () => {
  const e = env();
  await e.session.startGame(mkPlayers('Ana', 'Bia'));
  const id = e.session.state.game.id;
  assert.deepEqual(await renderResult({ ...e, params: { id } }), { redirect: '#/historico' });
});

// ---------- jogar novamente ----------
test('jogar novamente: mesmos jogadores, cores e ordem; histórico preservado', async () => {
  const e = env();
  const finished = await winGame(e.repo, 'g1', 5000);
  await e.session.load();
  const root = await renderResult({ ...e, params: { id: 'g1' }, mode: 'post' });
  await tap(buttonByText(root, 'Jogar novamente'));
  const next = e.session.state.game;
  assert.deepEqual(next.players, finished.players);
  assert.equal(core.currentPlayerId(next), 'ana');
  assert.equal(next.turnsTaken, 0);
  assert.notEqual(next.id, 'g1');
  assert.deepEqual(e.navigations, ['#/jogar']);
  assert.equal((await e.repo.listHistory()).length, 1);
});

test('jogar novamente com partida ativa: pergunta antes; "Continuar" não cria outra', async () => {
  const e = env({ answers: ['continue'] });
  await winGame(e.repo, 'g1', 5000);
  await e.session.startGame(mkPlayers('Xis', 'Zê')); // outra partida em andamento
  const activeId = e.session.state.game.id;
  const root = await renderResult({ ...e, params: { id: 'g1' }, mode: 'post' });
  await tap(buttonByText(root, 'Jogar novamente'));
  assert.equal(e.dialogs.shown[0].title, 'Há uma partida em andamento');
  assert.equal(e.session.state.game.id, activeId);
  assert.deepEqual(e.navigations, ['#/jogar']);
});

test('jogar novamente com partida ativa: "Abandonar" + confirmar troca pela revanche', async () => {
  const e = env({ answers: ['abandon', true] });
  await winGame(e.repo, 'g1', 5000);
  await e.session.startGame(mkPlayers('Xis', 'Zê'));
  const root = await renderResult({ ...e, params: { id: 'g1' }, mode: 'post' });
  await tap(buttonByText(root, 'Jogar novamente'));
  assert.deepEqual(e.session.state.game.players.map((p) => p.name), ['Ana', 'Bruno']);
});

// ---------- histórico ----------
test('histórico vazio: mensagem e nenhum cartão', async () => {
  const e = env();
  const root = await renderHistory(e);
  assert.match(text(root), /Nenhuma partida concluída/);
  assert.equal(byClass(root, 'history-card').length, 0);
});

test('histórico: cartões do mais recente para o mais antigo, com data, participantes e resultado', async () => {
  const e = env();
  await winGame(e.repo, 'g1', Date.UTC(2026, 11, 10, 15, 30));
  await seedFinished(e.repo, { id: 'g2', names: ['Carla', 'Davi'], finishedAt: Date.UTC(2026, 11, 12, 18, 0), generalDeBoca: true });
  await seedFinished(e.repo, { id: 'g3', names: ['Eva', 'Fábio'], finishedAt: Date.UTC(2026, 11, 11, 12, 0), pick: (c) => (c === 'as' ? 1 : 0) });
  const root = await renderHistory(e);
  const cards = byClass(root, 'history-card');
  assert.equal(cards.length, 3);
  assert.match(text(cards[0]), /General de boca/);
  assert.equal(text(byClass(cards[0], 'history-score')[0]), '999');
  assert.equal(text(byClass(cards[0], 'history-detail')[0]), 'Carla');
  assert.match(text(cards[1]), /Empate/);
  assert.equal(text(byClass(cards[1], 'history-score')[0]), '1');
  assert.equal(text(byClass(cards[1], 'history-detail')[0]), 'Eva e Fábio');
  assert.match(text(cards[2]), /Ana venceu/);
  assert.equal(text(byClass(cards[2], 'history-score')[0]), '40');
  assert.match(text(byClass(cards[2], 'history-date')[0]), /\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/);
  assert.deepEqual(byClass(cards[2], 'participant').map(text), ['Ana', 'Bruno']);
  assert.equal(byClass(cards[2], 'swatch-sm').length, 2);
});

test('histórico: sem filtros e sem exclusão', async () => {
  const e = env();
  await winGame(e.repo, 'g1', 5000);
  const root = await renderHistory(e);
  assert.equal(findAll(root, (n) => ['INPUT', 'SELECT'].includes(n.tagName)).length, 0);
  assert.ok(!/excluir|apagar|limpar|remover/i.test(text(root)));
});

test('histórico: tocar no cartão abre o resumo do resultado', async () => {
  const e = env();
  await winGame(e.repo, 'g1', 5000);
  await tap(byClass(await renderHistory(e), 'history-card')[0]);
  assert.deepEqual(e.navigations, ['#/historico/g1']);
});

// ---------- tabuleiro completo (somente consulta) ----------
test('tabuleiro completo: mostra as pontuações de cada jogador e navega pela faixa (sem setas)', async () => {
  const e = env();
  await seedFinished(e.repo, { id: 'g1', names: ['Ana', 'Bruno'], finishedAt: 5000,
    pick: (c, i) => (c === 'quadra' ? [16, 4][i] : 0) });
  const root = await renderFinishedBoard({ ...e, params: { id: 'g1' }, mode: 'history' });
  const quadra = () => text(byClass(byClass(root, 'cell-quadra')[0], 'cell-value')[0]);
  assert.equal(quadra(), '16');
  assert.match(text(byClass(root, 'status')[0]), /Tabuleiro de Ana/);
  await tap(byClass(root, 'chip')[1]);
  assert.equal(quadra(), '4');
  assert.match(text(byClass(root, 'status')[0]), /Tabuleiro de Bruno/);
  await tap(byClass(root, 'chip')[0]);
  assert.equal(quadra(), '16');
  assert.equal(byClass(root, 'arrow').length, 0, 'a consulta também não tem setas');
  assert.equal(byClass(root, 'chip-turn').length, 0, 'sem "Sua vez" em partida encerrada');
});

test('tabuleiro completo: categorias inertes, sem painel de edição ou remoção', async () => {
  const e = env();
  await winGame(e.repo, 'g1', 5000);
  const root = await renderFinishedBoard({ ...e, params: { id: 'g1' }, mode: 'history' });
  const cells = byClass(root, 'cell');
  assert.equal(cells.length, 10);
  assert.ok(cells.every((c) => c.hasAttribute('disabled')));
  for (const c of cells) await tap(c);
  assert.equal(byClass(root, 'panel').length, 0);
  assert.ok(!buttonByText(root, 'Editar') && !buttonByText(root, 'Remover'));
  assert.equal(e.dialogs.shown.length, 0);
});

test('tabuleiro completo: o voltar leva ao resultado do contexto de origem', async () => {
  const e = env();
  await winGame(e.repo, 'g1', 5000);
  await tap(buttonByText(await renderFinishedBoard({ ...e, params: { id: 'g1' }, mode: 'post' }), 'Voltar ao resultado'));
  await tap(buttonByText(await renderFinishedBoard({ ...e, params: { id: 'g1' }, mode: 'history' }), 'Voltar ao resultado'));
  assert.deepEqual(e.navigations, ['#/resultado/g1', '#/historico/g1']);
});

test('partida encerrada continua imutável pelo repositório (consulta não altera dados)', async () => {
  const e = env();
  const g = await winGame(e.repo, 'g1', 5000);
  const before = JSON.stringify(await e.repo.getGame('g1'));
  const root = await renderFinishedBoard({ ...e, params: { id: 'g1' } });
  for (const c of byClass(root, 'cell')) await tap(c);
  assert.equal(JSON.stringify(await e.repo.getGame('g1')), before);
  assert.equal(g.status, 'finished');
});

// ---------- rotas com parâmetro ----------
test('roteador: casa padrões com :id e prioriza rotas exatas', () => {
  const a = () => 'a'; const b = () => 'b'; const c = () => 'c';
  const routes = { '/historico': a, '/historico/:id': b, '/historico/:id/tabuleiro': c };
  assert.deepEqual(matchRoute(routes, '/historico'), { handler: a, params: {} });
  assert.deepEqual(matchRoute(routes, '/historico/abc-1'), { handler: b, params: { id: 'abc-1' } });
  assert.deepEqual(matchRoute(routes, '/historico/abc-1/tabuleiro'), { handler: c, params: { id: 'abc-1' } });
  assert.equal(matchRoute(routes, '/historico/a/b/c'), null);
  assert.equal(matchRoute(routes, '/outra'), null);
});

test('app: encerrar leva ao resultado da partida; histórico e consulta funcionam pelas rotas', async () => {
  const e = env();
  await e.session.load();
  const listeners = [];
  const win = {
    location: { _h: '#/inicio', get hash() { return this._h; }, set hash(v) { this._h = v; queueMicrotask(() => listeners.forEach((f) => f())); } },
    addEventListener: (t, f) => listeners.push(f),
  };
  const target = h('main');
  const router = createRouter({ win, target, routes: buildRoutes({ session: e.session, dialogs: e.dialogs }) });
  await router.start();
  const settle = async () => { for (let i = 0; i < 4; i += 1) await flush(); };

  await e.session.startGame(mkPlayers('Ana', 'Bia'));
  const id = e.session.state.game.id;
  const cats = ['as', 'full', 'quadra', 'duque', 'seguida', 'quina', 'terno', 'quadrada', 'sena', 'general'];
  for (const c of cats) { await e.session.register(c, 0); await e.session.register(c, 0); }
  await e.session.finish();

  win.location.hash = `#/resultado/${id}`; await settle();
  assert.match(text(byClass(target, 'headline')[0]), /Empate!/);

  win.location.hash = '#/historico'; await settle();
  assert.equal(byClass(target, 'history-card').length, 1);

  win.location.hash = `#/historico/${id}/tabuleiro`; await settle();
  assert.ok(byClass(target, 'board').length === 1 && byClass(target, 'chip').length === 2);

  win.location.hash = '#/historico/id-que-nao-existe'; await settle();
  assert.equal(win.location.hash, '#/historico');
});
