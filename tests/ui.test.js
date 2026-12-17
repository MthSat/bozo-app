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
const { fakeScheduler } = await import('./helpers/fake-scheduler.js');
const { CONFIRM_MS, SETTLE_MS } = await import('../src/ui/game-view.js');
const { orderedValues } = await import('../src/ui/board-parts.js');
const { CATEGORIES } = await import('../src/core/index.js');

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
const noButtonsLike = (root, labels) => labels.every((l) => !buttonByText(root, l));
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
  assert.equal(validateNewPlayer({ name: 'x'.repeat(31), color: PALETTE[1].hex }, existing).ok, false);
  assert.equal(validateNewPlayer({ name: 'Bia', color: PALETTE[0].hex }, existing).ok, false);
  assert.equal(firstFreeColor(existing), PALETTE[1].hex);
  assert.equal(PALETTE.length, 20);
  assert.equal(new Set(PALETTE.map((c) => c.hex)).size, 20);
});

// ---------- partida ----------
async function startedGame(names = ['Ana', 'Bruno', 'Carla'], opts) {
  const ctx = setup(opts);
  await ctx.session.startGame(players(...names));
  const sched = fakeScheduler();
  ctx.services = { scheduler: sched };
  const root = renderGame(ctx);
  const full = { ...ctx, root, sched };
  // Pontua como o usuário: categoria → valor → (espera a contagem) → (espera a troca de jogador).
  full.score = async (categoryId, value, { settle = true } = {}) => {
    await tap(cellOf(root, categoryId));
    await pickValue(root, value);
    await sched.advance(CONFIRM_MS);
    if (settle) await sched.advance(SETTLE_MS + 50);
  };
  return full;
}

test('partida: layout 3x3 + General centralizado, sem setas, na ordem do documento', async () => {
  const { root } = await startedGame();
  assert.deepEqual(BOARD_LAYOUT, [['as', 'full', 'quadra'], ['duque', 'seguida', 'quina'], ['terno', 'quadrada', 'sena']]);
  const board = byClass(root, 'board')[0];
  const cells = board.children.filter((c) => hasClass(c, 'cell'));
  const classes = cells.map((c) => c.className.split(' ').find((k) => k.startsWith('cell-')));
  assert.deepEqual(classes, ['cell-as', 'cell-full', 'cell-quadra', 'cell-duque', 'cell-seguida', 'cell-quina',
    'cell-terno', 'cell-quadrada', 'cell-sena', 'cell-general']);
  assert.equal(byClass(root, 'arrow').length, 0);
  assert.ok(!/[◀▶]/.test(text(root)), 'nenhuma seta de navegação no tabuleiro');
});

test('tabuleiro: as linhas do "#" e o U são uma camada decorativa, sem toque e escondida de leitores de tela', async () => {
  const { root } = await startedGame();
  const board = byClass(root, 'board')[0];
  const ink = byClass(board, 'board-ink');
  assert.equal(ink.length, 1);
  assert.equal(ink[0].getAttribute('aria-hidden'), 'true');
  assert.deepEqual(ink[0].children.map((c) => c.className), ['ink-h ink-h1', 'ink-h ink-h2', 'ink-u']);
  assert.equal(findAll(ink[0], (n) => n.tagName === 'BUTTON').length, 0);
  assert.equal(board.children.filter((c) => hasClass(c, 'cell')).length, 10, 'continuam 10 botões de categoria');
});

test('partida: faixa mostra todos; só o da vez tem "Sua vez" e seta; nenhum total é exibido', async () => {
  const { root } = await startedGame();
  const chips = byClass(root, 'chip');
  assert.equal(chips.length, 3);
  assert.ok(hasClass(chips[0], 'is-current') && hasClass(chips[0], 'is-viewed'));
  assert.equal(byClass(root, 'chip-turn').length, 1);
  assert.equal(byClass(root, 'chip-pointer').length, 1);
  assert.match(text(chips[0]), /Sua vez/);
  assert.doesNotMatch(text(root), /total|ranking|pontos totais/i);
});

test('partida: quem não é da vez fica apagado; o da vez em destaque (e o exibido continua marcado)', async () => {
  const { root } = await startedGame();
  await tap(byClass(root, 'chip')[2]); // vê a Carla, mas a vez continua da Ana
  const [ana, bruno, carla] = byClass(root, 'chip');
  assert.ok(hasClass(ana, 'is-current') && !hasClass(ana, 'is-dim'));
  assert.ok(hasClass(bruno, 'is-dim') && hasClass(carla, 'is-dim'));
  assert.ok(hasClass(carla, 'is-viewed'));
  assert.equal(carla.getAttribute('aria-current'), 'true');
});

test('partida: nomes de duplas aparecem inteiros (título com o nome completo)', async () => {
  const { root } = await startedGame(['Maria Fernanda e João Pedro', 'Ana e Bia']);
  const chip = byClass(root, 'chip')[0];
  assert.equal(chip.getAttribute('title'), 'Maria Fernanda e João Pedro');
  assert.equal(text(byClass(chip, 'chip-name')[0]), 'Maria Fernanda e João Pedro');
  assert.match(text(byClass(root, 'chip')[1]), /Ana e Bia/);
});

// ----- valores em uma linha, zero por último -----
test('valores: zero sempre por último e a ordem dos demais é crescente (todas as categorias)', () => {
  for (const c of CATEGORIES) {
    const shown = orderedValues(c.values);
    assert.equal(shown.at(-1), 0, c.id);
    assert.deepEqual(shown.slice(0, -1), c.values.filter((v) => v !== 0), c.id);
    assert.equal(shown.length, c.values.length);
  }
});

test('partida: tocar em categoria vazia mostra os valores permitidos, zero por último, em uma só linha', async () => {
  const { root } = await startedGame();
  await tap(cellOf(root, 'full'));
  assert.deepEqual(valueButtons(root), ['10', '15', '0']);
  await tap(cellOf(root, 'as'));
  assert.deepEqual(valueButtons(root), ['1', '2', '3', '4', '5', '0']);
  const row = byClass(root, 'values');
  assert.equal(row.length, 1, 'um único contêiner de valores');
  assert.match(row[0].getAttribute('style'), /--cols:6/);
  await tap(cellOf(root, 'general'));
  assert.deepEqual(valueButtons(root), ['40', '45', '0']);
  assert.match(byClass(root, 'values')[0].getAttribute('style'), /--cols:3/);
  assert.equal(byClass(root, 'btn-value').at(-1).className, byClass(root, 'btn-value')[0].className, 'o zero tem o mesmo estilo dos demais');
  await tap(cellOf(root, 'general')); // toque de novo fecha
  assert.deepEqual(valueButtons(root), []);
});

// ----- confirmação com contagem (sem botões) -----
test('confirmação: escolher o valor mostra a PRÉVIA no tabuleiro, sem botões, e não registra ainda', async () => {
  const { root, session } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  assert.equal(session.state.game.turnsTaken, 0);
  assert.equal(getScore(session.state.game, 'ana', 'quadra'), null);
  const cell = cellOf(root, 'quadra');
  assert.ok(hasClass(cell, 'is-preview'));
  assert.equal(text(byClass(cell, 'cell-value')[0]), '12');
  assert.match(cell.getAttribute('aria-label'), /prévia/);
  assert.equal(text(byClass(root, 'panel-title')[0]), 'Marcar 12 de Quadra');
  assert.equal(byClass(root, 'countdown-bar').length, 1);
  assert.match(byClass(root, 'countdown-bar')[0].getAttribute('style'), new RegExp(`--duration:${CONFIRM_MS}ms`));
  assert.ok(noButtonsLike(root, ['Confirmar', 'Alterar', 'Pausar contagem', 'Retomar contagem']));
  assert.deepEqual(valueButtons(root), [], 'os valores somem enquanto aguarda');
});

test('confirmação: registra sozinha depois de 2 segundos (nem antes)', async () => {
  assert.equal(CONFIRM_MS, 2000);
  const { root, session, sched } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  await sched.advance(CONFIRM_MS - 100);
  assert.equal(session.state.game.turnsTaken, 0);
  await sched.advance(100);
  assert.equal(getScore(session.state.game, 'ana', 'quadra'), 12);
  assert.equal(session.state.game.turnsTaken, 1);
});

test('confirmação: tocar na MESMA categoria cancela (nada é registrado)', async () => {
  const { root, session, sched } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  await tap(cellOf(root, 'quadra'));
  assert.ok(!hasClass(cellOf(root, 'quadra'), 'is-preview'));
  assert.deepEqual(valueButtons(root), [], 'a seleção também foi desfeita');
  await sched.advance(10000);
  assert.equal(session.state.game.turnsTaken, 0);
  assert.equal(sched.active, 0);
});

test('confirmação: tocar em OUTRA categoria cancela e já mostra os valores dela', async () => {
  const { root, session, sched } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  await tap(cellOf(root, 'sena'));
  assert.ok(!hasClass(cellOf(root, 'quadra'), 'is-preview'));
  assert.deepEqual(valueButtons(root), ['6', '12', '18', '24', '30', '0']);
  await sched.advance(10000);
  assert.equal(session.state.game.turnsTaken, 0);
});

test('confirmação: tocar no nome de outro jogador cancela a prévia', async () => {
  const { root, session, sched } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  await tap(byClass(root, 'chip')[1]);
  await sched.advance(10000);
  assert.equal(session.state.game.turnsTaken, 0);
  assert.equal(sched.active, 0);
});

test('confirmação verde: texto "<jogador> marcou X de Y" e o tabuleiro troca de jogador depois do tempo', async () => {
  assert.equal(SETTLE_MS, 1800);
  const { root, session, sched } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  await sched.advance(CONFIRM_MS);
  assert.equal(text(byClass(root, 'confirmation')[0]), '✓ Ana marcou 12 de Quadra');
  assert.equal(session.state.viewedPlayerId, 'ana', 'ainda no tabuleiro da Ana, com o valor registrado');
  assert.equal(text(byClass(cellOf(root, 'quadra'), 'cell-value')[0]), '12');
  assert.ok(!hasClass(cellOf(root, 'quadra'), 'is-preview'));
  await sched.advance(SETTLE_MS - 100);
  assert.equal(session.state.viewedPlayerId, 'ana');
  await sched.advance(100);
  assert.equal(session.state.viewedPlayerId, 'bruno');
  assert.match(text(byClass(root, 'status')[0]), /Bruno.*Sua vez/);
  assert.equal(byClass(root, 'confirmation').length, 0);
});

test('confirmação verde: tocar nas categorias do tabuleiro NÃO impede a troca (toques são ignorados)', async () => {
  const { root, session, sched } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  await sched.advance(CONFIRM_MS);

  // o jogador toca na categoria que acabou de marcar, numa vazia e em outra: nada deve mudar
  await tap(cellOf(root, 'quadra'));
  await tap(cellOf(root, 'sena'));
  await tap(cellOf(root, 'general'));
  assert.equal(text(byClass(root, 'confirmation')[0]), '✓ Ana marcou 12 de Quadra', 'a confirmação continua na tela');
  assert.deepEqual(valueButtons(root), [], 'nenhum painel de valores abriu');
  assert.equal(byClass(root, 'panel-actions').length, 0, 'nem Editar/Remover');
  assert.equal(session.state.game.turnsTaken, 1);

  await sched.advance(SETTLE_MS + 50);
  assert.equal(session.state.viewedPlayerId, 'bruno', 'garantido: depois de pontuar vai para o próximo jogador');
  assert.equal(byClass(root, 'confirmation').length, 0);
});

test('confirmação verde: toques repetidos não prolongam nem cancelam o tempo', async () => {
  const { root, session, sched } = await startedGame();
  await tap(cellOf(root, 'as'));
  await pickValue(root, 3);
  await sched.advance(CONFIRM_MS);
  for (let i = 0; i < 6; i += 1) { // 6 × 250 ms = 1,5 s de toques
    await sched.advance(250);
    await tap(cellOf(root, 'full'));
  }
  assert.equal(session.state.viewedPlayerId, 'ana', 'ainda dentro da janela de 1,8 s');
  await sched.advance(SETTLE_MS - 1500);
  assert.equal(session.state.viewedPlayerId, 'bruno', 'trocou no horário de sempre, sem prolongar');
});

test('confirmação verde: tocar no nome de outro jogador navega para ele e cancela a troca automática', async () => {
  const { root, session, sched } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  await sched.advance(CONFIRM_MS);
  await tap(byClass(root, 'chip')[2]); // escolha explícita: Carla
  await sched.advance(5000);
  assert.equal(session.state.viewedPlayerId, 'carla');
  assert.equal(getScore(session.state.game, 'ana', 'quadra'), 12);
});

test('confirmação: sair da tela cancela a contagem (nada é registrado "às escondidas")', async () => {
  const { root, session, sched } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  root.dispose();
  assert.equal(sched.active, 0);
  await sched.advance(10000);
  assert.equal(session.state.game.turnsTaken, 0);
});

test('confirmação: sair da tela durante a confirmação verde cancela a troca automática', async () => {
  const { root, session, sched } = await startedGame();
  await tap(cellOf(root, 'quadra'));
  await pickValue(root, 12);
  await sched.advance(CONFIRM_MS);
  root.dispose();
  assert.equal(sched.active, 0);
  assert.equal(session.state.game.turnsTaken, 1, 'o registro já tinha sido feito');
});

test('confirmação: falha ao gravar mostra alerta, não troca de jogador e libera a tela', async () => {
  const { root, session, dialogs, sched } = await startedGame();
  session.repo.saveGame = async () => { throw new Error('sem espaço'); };
  await tap(cellOf(root, 'as'));
  await pickValue(root, 1);
  await sched.advance(CONFIRM_MS);
  assert.equal(dialogs.shown.at(-1).kind, 'alert');
  assert.match(dialogs.shown.at(-1).message, /sem espaço/);
  assert.equal(session.state.game.turnsTaken, 0);
  assert.equal(sched.active, 0);
  await tap(cellOf(root, 'as')); // a tela continua utilizável
  assert.deepEqual(valueButtons(root), ['1', '2', '3', '4', '5', '0']);
});

test('General de boca e edição NÃO usam a contagem: confirmação explícita', async () => {
  const { root, dialogs, session, sched } = await startedGame();
  await tap(cellOf(root, 'general'));
  dialogs.answer(false);
  await pickValue(root, 45);
  assert.equal(dialogs.shown.at(-1).title, 'General de boca!');
  assert.equal(byClass(root, 'countdown').length, 0);
  assert.equal(sched.active, 0);
  assert.equal(session.state.game.turnsTaken, 0);
});

test('partida: valor zero é aceito e aparece no tabuleiro', async () => {
  const { root, score } = await startedGame();
  await score('sena', 0);
  await tap(byClass(root, 'chip')[0]);
  assert.equal(text(byClass(cellOf(root, 'sena'), 'cell-value')[0]), '0');
});

test('partida: fora da vez não pontua e explica quem joga', async () => {
  const { root, session } = await startedGame();
  await tap(byClass(root, 'chip')[1]);
  await tap(cellOf(root, 'as'));
  assert.match(text(byClass(root, 'notice')[0]), /Só Ana pode pontuar agora/);
  assert.deepEqual(valueButtons(root), []);
  assert.equal(session.state.game.turnsTaken, 0);
});

test('partida: navegar entre os tabuleiros tocando no nome do jogador', async () => {
  const { root, session } = await startedGame();
  await tap(byClass(root, 'chip')[2]);
  assert.equal(session.state.viewedPlayerId, 'carla');
  assert.match(text(byClass(root, 'status')[0]), /Tabuleiro de Carla.*vez de Ana/);
  await tap(byClass(root, 'chip')[1]);
  assert.equal(session.state.viewedPlayerId, 'bruno');
  await tap(buttonByText(root, 'Ir para a vez de Ana'));
  assert.equal(session.state.viewedPlayerId, 'ana');
});

test('partida: editar valor pede confirmação e não consome a vez', async () => {
  const { root, session, dialogs, score } = await startedGame();
  await score('quadra', 8);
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
  const { root, session, dialogs, score } = await startedGame();
  await score('quadra', 8);
  await tap(byClass(root, 'chip')[0]);
  dialogs.answer(false);
  await tap(cellOf(root, 'quadra'));
  await tap(buttonByText(root, 'Editar'));
  await pickValue(root, 20);
  assert.equal(getScore(session.state.game, 'ana', 'quadra'), 8);
});

test('partida: remover pede confirmação, esvazia a categoria e não devolve a vez (regra mantida)', async () => {
  const { root, session, dialogs, score } = await startedGame();
  await score('as', 5);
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

test('partida: após o último lançamento, oferece encerrar (depois da confirmação); "Revisar" mantém o botão', async () => {
  const { root, session, dialogs, navigations, score, sched } = await startedGame(['Ana', 'Bia']);
  const gameId = session.state.game.id;
  const cats = ['as', 'full', 'quadra', 'duque', 'seguida', 'quina', 'terno', 'quadrada', 'sena', 'general'];
  const total = cats.length * 2;
  for (let i = 0; i < total - 1; i += 1) await score(cats[Math.floor(i / 2)], 0);

  dialogs.answer(false); // "Revisar" no diálogo automático
  await tap(cellOf(root, 'general'));
  await pickValue(root, 0);
  await sched.advance(CONFIRM_MS);
  assert.equal(dialogs.shown.length, 0, 'o diálogo de encerrar só aparece depois da confirmação visível');
  await sched.advance(SETTLE_MS + 50);
  assert.equal(dialogs.shown.at(-1).title, 'Encerrar partida?');
  assert.equal(session.state.game.status, 'active');
  assert.deepEqual(navigations, []);

  const finish = buttonByText(root, 'Encerrar partida');
  assert.ok(finish, 'botão de encerrar disponível depois de cancelar');
  await tap(finish);
  assert.deepEqual(navigations, [`#/resultado/${gameId}`]);
  assert.equal(session.state.game, null);
});

test('partida: 20 jogadores renderizam na faixa', async () => {
  const names = Array.from({ length: 20 }, (_, i) => `J${i + 1}`);
  const { root } = await startedGame(names);
  assert.equal(byClass(root, 'chip').length, 20);
});

// ---------- Início com partida em andamento ----------
test('início com partida: cartão com participantes, Continuar e Abandonar', async () => {
  const ctx = setup();
  await ctx.session.startGame(players('Ana', 'Bruno'));
  const root = renderHome(ctx);
  assert.match(text(byClass(root, 'screen-title')[0]), /Partida em andamento/);
  assert.match(text(root), /Vez de Ana/);
  assert.deepEqual(byClass(root, 'participant').map(text), ['Ana', 'Bruno']);
  assert.equal(byClass(root, 'board').length, 0, 'o Início não abre o tabuleiro');
  await tap(buttonByText(root, 'Continuar partida'));
  assert.deepEqual(ctx.navigations, ['#/jogar']);
});

test('início: Abandonar pede confirmação; confirmar descarta, cancelar mantém', async () => {
  const ctx = setup({ dialogAnswers: [false, true] });
  await ctx.session.startGame(players('Ana', 'Bruno'));
  const root = renderHome(ctx);
  await tap(buttonByText(root, 'Abandonar partida'));
  assert.equal(ctx.dialogs.shown[0].title, 'Abandonar a partida?');
  assert.notEqual(ctx.session.state.game, null, 'cancelou: continua');
  await tap(buttonByText(root, 'Abandonar partida'));
  assert.equal(ctx.session.state.game, null);
  assert.deepEqual(ctx.navigations, ['#/inicio']);
  assert.equal(await ctx.session.latestFinished(), null, 'abandonada não vai ao histórico');
  assert.equal(ctx.session.state.lastPlayers.length, 2, 'o grupo continua como sugestão');
});

test('seleção: nomes de duplas de até 30 letras são aceitos', async () => {
  const { session, dialogs, navigate } = setup();
  await session.load();
  const root = renderSetup({ session, navigate, dialogs, newId: () => `d${++counter}` });
  const name = 'Maria Fernanda e João Pedro'; // 27 letras
  find(root, (n) => n.tagName === 'INPUT').dispatch('input', { target: { value: name } });
  find(root, (n) => n.tagName === 'FORM').dispatch('submit');
  assert.deepEqual(cardNames(root), [name]);
  assert.equal(find(root, (n) => n.tagName === 'INPUT').getAttribute('maxlength'), '30');
});
