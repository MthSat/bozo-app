import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, byClass, buttonByText, find, findAll, hasClass, tap, text, flush } from './helpers/fake-dom.js';
import { scriptedDialogs } from './helpers/scripted-dialogs.js';

const body = installFakeDom();

const { createRepository, createMemoryAdapter } = await import('../src/storage/index.js');
const { createSession } = await import('../src/app/session.js');
const { renderSetup } = await import('../src/ui/setup-view.js');
const { renderGame, BOARD_LAYOUT } = await import('../src/ui/game-view.js');
const { renderResult } = await import('../src/ui/result-view.js');
const { renderHome } = await import('../src/ui/home-view.js');
const { PALETTE, validateNewPlayer, firstFreeColor } = await import('../src/app/player-rules.js');
const { currentPlayerId, getScore } = await import('../src/core/index.js');

let counter = 0;
function setup({ dialogAnswers = [] } = {}) {
  const adapter = createMemoryAdapter();
  const session = createSession({ repo: createRepository(adapter), newId: () => `id${++counter}` });
  const dialogs = scriptedDialogs(dialogAnswers);
  const navigations = [];
  const navigate = (hash) => navigations.push(hash);
  return { adapter, session, dialogs, navigate, navigations };
}

const players = (...names) => names.map((name, i) => ({ id: name.toLowerCase(), name, color: PALETTE[i].hex }));
const cardNames = (root) => byClass(root, 'player-card').map((b) => text(byClass(b, 'player-card-name')[0]));
const cellOf = (root, id) => byClass(root, `cell-${id}`)[0];
const valueButtons = (root) => byClass(root, 'btn-value').map((b) => text(b));
const pickValue = (root, v) => tap(find(root, (n) => hasClass(n, 'btn-value') && text(n) === String(v)));

// ---------- início ----------
test('início sem partida: botão Nova partida leva à seleção de jogadores', async () => {
  const { navigate, navigations } = setup();
  const root = renderHome({ navigate });
  await tap(buttonByText(root, 'Nova partida'));
  assert.deepEqual(navigations, ['#/jogar/nova']);
});

// ---------- seleção de jogadores ----------
test('seleção: sem histórico, abre o formulário e o botão Iniciar fica desabilitado', async () => {
  const { session, dialogs, navigate } = setup();
  await session.load();
  const root = renderSetup({ session, navigate, dialogs });
  assert.ok(find(root, (n) => n.tagName === 'FORM'));
  assert.ok(buttonByText(root, 'Iniciar partida').hasAttribute('disabled'));
});

test('seleção: adicionar jogadores, ordem pelos números, iniciar partida', async () => {
  const { session, dialogs, navigate, navigations } = setup();
  await session.load();
  const root = renderSetup({ session, navigate, dialogs, newId: (() => { let i = 0; return () => `n${++i}`; })() });

  for (const name of ['Ana', 'Bruno']) {
    find(root, (n) => n.tagName === 'INPUT').dispatch('input', { target: { value: name } });
    find(root, (n) => n.tagName === 'FORM').dispatch('submit');
  }
  assert.deepEqual(cardNames(root), ['Ana', 'Bruno']);
  assert.deepEqual(byClass(root, 'order-badge').map(text), ['1', '2']);

  // desmarcar e marcar de novo manda o jogador para o fim da ordem
  await tap(byClass(root, 'player-card')[0]);
  await tap(byClass(root, 'player-card')[0]);
  assert.deepEqual(byClass(root, 'order-badge').map(text), ['2', '1']);

  const start = buttonByText(root, 'Iniciar partida');
  assert.ok(!start.hasAttribute('disabled'));
  await tap(start);
  assert.deepEqual(navigations, ['#/jogar']);
  assert.deepEqual(session.state.game.players.map((p) => p.name), ['Bruno', 'Ana']);
});

test('seleção: cadastro recusa nome vazio, repetido e cor repetida', async () => {
  const { session, dialogs, navigate } = setup();
  await session.load();
  const root = renderSetup({ session, navigate, dialogs, newId: () => `x${++counter}` });
  const submit = () => find(root, (n) => n.tagName === 'FORM').dispatch('submit');
  const typeName = (v) => find(root, (n) => n.tagName === 'INPUT').dispatch('input', { target: { value: v } });

  submit();
  assert.match(text(byClass(root, 'form-error')[0]), /Digite o nome/);
  typeName('Ana'); submit();
  typeName('ana'); submit();
  assert.match(text(byClass(root, 'form-error')[0]), /mesmo nome|esse nome/);
  assert.equal(byClass(root, 'player-card').length, 1);
});

test('seleção: sugere os jogadores da última partida, já selecionados e na mesma ordem', async () => {
  const { session, dialogs, navigate } = setup();
  await session.startGame(players('Ana', 'Bruno', 'Carla'));
  await session.abandon();
  const root = renderSetup({ session, navigate, dialogs });
  assert.deepEqual(cardNames(root), ['Ana', 'Bruno', 'Carla']);
  assert.deepEqual(byClass(root, 'order-badge').map(text), ['1', '2', '3']);
  await tap(byClass(root, 'player-card')[1]); // desmarca Bruno
  await tap(byClass(root, 'player-card')[2]); // desmarca Carla
  assert.ok(buttonByText(root, 'Iniciar partida').hasAttribute('disabled'), 'só 1 jogador não inicia');
});

test('regras provisórias de jogador', () => {
  const existing = [{ name: 'Ana', color: PALETTE[0].hex }];
  assert.equal(validateNewPlayer({ name: ' Bia ', color: PALETTE[1].hex }, existing).name, 'Bia');
  assert.equal(validateNewPlayer({ name: 'x'.repeat(21), color: PALETTE[1].hex }, existing).ok, false);
  assert.equal(validateNewPlayer({ name: 'Bia', color: PALETTE[0].hex }, existing).ok, false);
  assert.equal(firstFreeColor(existing), PALETTE[1].hex);
  assert.equal(PALETTE.length, 20);
  assert.equal(new Set(PALETTE.map((c) => c.hex)).size, 20);
});

// ---------- partida ----------
async function startedGame(names = ['Ana', 'Bruno', 'Carla'], opts) {
  const ctx = setup(opts);
  await ctx.session.startGame(players(...names));
  const root = renderGame(ctx);
  return { ...ctx, root };
}

test('partida: layout 3x3 + General entre as setas, na ordem do documento', async () => {
  const { root } = await startedGame();
  assert.deepEqual(BOARD_LAYOUT, [['as', 'full', 'quadra'], ['duque', 'seguida', 'quina'], ['terno', 'quadrada', 'sena']]);
  const board = byClass(root, 'board')[0];
  const classes = board.children.map((c) => c.className.split(' ').find((k) => k.startsWith('cell-') || k === 'arrow'));
  assert.deepEqual(classes, ['cell-as', 'cell-full', 'cell-quadra', 'cell-duque', 'cell-seguida', 'cell-quina',
    'cell-terno', 'cell-quadrada', 'cell-sena', 'arrow', 'cell-general', 'arrow']);
});

test('partida: faixa mostra todos, destaca o da vez com "Sua vez"; nenhum total é exibido', async () => {
  const { root } = await startedGame();
  const chips = byClass(root, 'chip');
  assert.equal(chips.length, 3);
  assert.ok(hasClass(chips[0], 'is-current') && hasClass(chips[0], 'is-viewed'));
  assert.equal(byClass(root, 'chip-turn').length, 1);
  assert.match(text(chips[0]), /Sua vez/);
  assert.doesNotMatch(text(root), /total|ranking|pontos totais/i);
});

test('partida: tocar em categoria vazia mostra só os valores permitidos, abaixo do tabuleiro', async () => {
  const { root } = await startedGame();
  await tap(cellOf(root, 'full'));
  assert.deepEqual(valueButtons(root), ['0', '10', '15']);
  await tap(cellOf(root, 'general'));
  assert.deepEqual(valueButtons(root), ['0', '40', '45']);
  await tap(cellOf(root, 'general')); // toque de novo fecha
  assert.deepEqual(valueButtons(root), []);
});

test('partida: pontuar grava, mostra só o valor e passa ao tabuleiro do próximo', async () => {
  const { root, session } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  assert.equal(getScore(session.state.game, 'ana', 'quadra'), 12);
  assert.equal(session.state.viewedPlayerId, 'bruno');
  assert.match(text(byClass(root, 'status')[0]), /Bruno.*Sua vez/);
  assert.equal(text(byClass(cellOf(root, 'quadra'), 'cell-value')[0]), ''); // tabuleiro do Bruno
  // voltando ao da Ana, o valor aparece
  await tap(byClass(root, 'chip')[0]);
  assert.equal(text(byClass(cellOf(root, 'quadra'), 'cell-value')[0]), '12');
});

test('partida: valor zero é aceito e aparece no tabuleiro', async () => {
  const { root } = await startedGame();
  await tap(cellOf(root, 'sena'));
  await pickValue(root, 0);
  await tap(byClass(root, 'chip')[0]);
  assert.equal(text(byClass(cellOf(root, 'sena'), 'cell-value')[0]), '0');
});

test('partida: fora da vez não pontua e explica quem joga', async () => {
  const { root, session } = await startedGame();
  await tap(byClass(root, 'chip')[1]); // vê o tabuleiro do Bruno
  await tap(cellOf(root, 'as'));
  assert.match(text(byClass(root, 'notice')[0]), /Só Ana pode pontuar agora/);
  assert.deepEqual(valueButtons(root), []);
  assert.equal(session.state.game.turnsTaken, 0);
});

test('partida: setas navegam entre jogadores em círculo', async () => {
  const { root, session } = await startedGame();
  await tap(byClass(root, 'arrow-prev')[0]);
  assert.equal(session.state.viewedPlayerId, 'carla');
  await tap(byClass(root, 'arrow-next')[0]);
  await tap(byClass(root, 'arrow-next')[0]);
  assert.equal(session.state.viewedPlayerId, 'bruno');
});

test('partida: editar valor pede confirmação e não consome a vez', async () => {
  const { root, session, dialogs } = await startedGame();
  await tap(cellOf(root, 'quadra')); await pickValue(root, 8);
  await tap(byClass(root, 'chip')[0]);
  const turns = session.state.game.turnsTaken;
  await tap(cellOf(root, 'quadra'));
  await tap(buttonByText(root, 'Editar'));
  await pickValue(root, 20);
  assert.equal(getScore(session.state.game, 'ana', 'quadra'), 20);
  assert.equal(session.state.game.turnsTaken, turns);
  assert.equal(dialogs.shown.at(-1).title, 'Alterar lançamento');
  assert.match(dialogs.shown.at(-1).message, /de 8 para 20/);
});

test('partida: editar e cancelar a confirmação mantém o valor', async () => {
  const { root, session, dialogs } = await startedGame();
  await tap(cellOf(root, 'quadra')); await pickValue(root, 8);
  await tap(byClass(root, 'chip')[0]);
  dialogs.answer(false);
  await tap(cellOf(root, 'quadra'));
  await tap(buttonByText(root, 'Editar'));
  await pickValue(root, 20);
  assert.equal(getScore(session.state.game, 'ana', 'quadra'), 8);
});

test('partida: remover pede confirmação, esvazia a categoria e não devolve a vez', async () => {
  const { root, session, dialogs } = await startedGame();
  await tap(cellOf(root, 'as')); await pickValue(root, 5);
  await tap(byClass(root, 'chip')[0]);
  await tap(cellOf(root, 'as'));
  await tap(buttonByText(root, 'Remover'));
  assert.equal(dialogs.shown.at(-1).title, 'Remover lançamento');
  assert.equal(getScore(session.state.game, 'ana', 'as'), null);
  assert.equal(currentPlayerId(session.state.game), 'bruno');
});

test('partida: General de boca pede confirmação; cancelar não registra', async () => {
  const { root, session, dialogs, navigations } = await startedGame();
  const gameId = session.state.game.id;
  await tap(cellOf(root, 'general'));
  dialogs.answer(false);
  await pickValue(root, 45);
  assert.equal(session.state.game.turnsTaken, 0);
  assert.equal(dialogs.shown.at(-1).title, 'General de boca!');
  assert.deepEqual(navigations, []);

  await pickValue(root, 45); // agora confirma (resposta padrão: true)
  assert.equal(session.state.game, null);
  assert.deepEqual(navigations, [`#/resultado/${gameId}`]);
  const result = await renderResult({ session, navigate: () => {}, dialogs, params: { id: gameId }, mode: 'post' });
  assert.match(text(byClass(result, 'headline')[0]), /General de boca! Ana venceu na hora/);
  assert.equal(text(byClass(result, 'ranking-total')[0]), '999');
  assert.match(text(byClass(result, 'ranking-real')[0]), /soma real 45/);
});

test('partida: após o último lançamento, oferece encerrar; "Revisar" mantém o botão Encerrar', async () => {
  const { root, session, dialogs, navigations } = await startedGame(['Ana', 'Bia']);
  const gameId = session.state.game.id;
  const cats = ['as', 'full', 'quadra', 'duque', 'seguida', 'quina', 'terno', 'quadrada', 'sena', 'general'];
  for (let i = 0; i < cats.length * 2 - 1; i += 1) {
    await tap(cellOf(root, cats[Math.floor(i / 2)]));
    await pickValue(root, 0);
  }
  dialogs.answer(false); // "Revisar" no diálogo automático
  await tap(cellOf(root, 'general'));
  await pickValue(root, 0);
  assert.equal(dialogs.shown.at(-1).title, 'Encerrar partida?');
  assert.equal(session.state.game.status, 'active');
  assert.deepEqual(navigations, []);

  const finish = buttonByText(root, 'Encerrar partida');
  assert.ok(finish, 'botão de encerrar disponível depois de cancelar');
  await tap(finish);
  assert.deepEqual(navigations, [`#/resultado/${gameId}`]);
  assert.equal(session.state.game, null);
});

test('partida: erro de gravação mostra alerta e não quebra a tela', async () => {
  const { root, session, dialogs } = await startedGame();
  session.repo.saveGame = async () => { throw new Error('sem espaço'); };
  await tap(cellOf(root, 'as'));
  await pickValue(root, 1);
  assert.equal(dialogs.shown.at(-1).kind, 'alert');
  assert.match(dialogs.shown.at(-1).message, /sem espaço/);
  assert.equal(session.state.game.turnsTaken, 0);
});

test('partida: 20 jogadores renderizam na faixa', async () => {
  const names = Array.from({ length: 20 }, (_, i) => `J${i + 1}`);
  const { root } = await startedGame(names);
  assert.equal(byClass(root, 'chip').length, 20);
});
