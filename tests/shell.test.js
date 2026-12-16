import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, byClass, buttonByText, find, tap, text, flush } from './helpers/fake-dom.js';
import { scriptedDialogs } from './helpers/scripted-dialogs.js';

const body = installFakeDom();
const { h } = await import('../src/ui/dom.js');
const { createRouter } = await import('../src/app/router.js');
const { buildRoutes, menuKeyFor, initialHash } = await import('../src/app/routes.js');
const { createSession } = await import('../src/app/session.js');
const { createRepository, createMemoryAdapter } = await import('../src/storage/index.js');
const dialogModule = await import('../src/ui/dialogs.js');

function fakeWindow(initialHash = '') {
  const listeners = [];
  const win = {
    location: {
      _hash: initialHash,
      get hash() { return this._hash; },
      set hash(v) { this._hash = v; queueMicrotask(() => listeners.forEach((fn) => fn())); },
    },
    addEventListener: (type, fn) => { if (type === 'hashchange') listeners.push(fn); },
  };
  return win;
}

async function app(hash = '') {
  const session = createSession({ repo: createRepository(createMemoryAdapter()) });
  await session.load();
  const dialogs = scriptedDialogs();
  const target = h('main');
  const win = fakeWindow(hash);
  const seen = [];
  const router = createRouter({ win, target, routes: buildRoutes({ session, dialogs }), onRoute: (p) => seen.push(p) });
  await router.start();
  return { session, dialogs, target, win, seen, router };
}
const settle = async () => { await flush(); await flush(); await flush(); };

test('rota inicial sem partida: tela Início com o botão Nova partida', async () => {
  const { target, seen } = await app();
  assert.ok(buttonByText(target, 'Nova partida'));
  assert.deepEqual(seen, ['/inicio']);
});

test('fluxo completo: Nova partida → seleção → iniciar → tabuleiro; recarregar volta à partida', async () => {
  const ctx = await app();
  await tap(buttonByText(ctx.target, 'Nova partida'));
  await settle();
  assert.ok(find(ctx.target, (n) => n.tagName === 'FORM'), 'formulário de jogador');
  assert.equal(ctx.win.location.hash, '#/jogar/nova');

  for (const name of ['Ana', 'Bruno']) {
    find(ctx.target, (n) => n.tagName === 'INPUT').dispatch('input', { target: { value: name } });
    find(ctx.target, (n) => n.tagName === 'FORM').dispatch('submit');
  }
  await tap(buttonByText(ctx.target, 'Iniciar partida'));
  await settle();
  assert.equal(ctx.win.location.hash, '#/jogar');
  assert.equal(byClass(ctx.target, 'chip').length, 2);

  // "recarregar": novo app sobre os mesmos dados, na rota Início → abre a partida direto
  const session2 = createSession({ repo: ctx.session.repo });
  await session2.load();
  const target2 = h('main');
  const router2 = createRouter({ win: fakeWindow('#/jogar'), target: target2, routes: buildRoutes({ session: session2, dialogs: ctx.dialogs }) });
  await router2.start();
  assert.equal(byClass(target2, 'chip').length, 2);
});

test('Início com partida em andamento mostra o cartão; Jogar mostra o tabuleiro', async () => {
  const ctx = await app();
  await ctx.session.startGame([{ id: 'a', name: 'Ana', color: '#E53935' }, { id: 'b', name: 'Bia', color: '#FB8C00' }]);
  ctx.win.location.hash = '#/inicio'; await settle();
  assert.ok(buttonByText(ctx.target, 'Continuar partida'));
  assert.equal(byClass(ctx.target, 'board').length, 0);
  ctx.win.location.hash = '#/jogar'; await settle();
  assert.equal(byClass(ctx.target, 'board').length, 1);
});

test('abrir o app sem endereço: vai ao tabuleiro se há partida, ao Início se não há', async () => {
  const ctx = await app();
  assert.equal(initialHash(ctx.session), '#/inicio');
  await ctx.session.startGame([{ id: 'a', name: 'Ana', color: '#E53935' }, { id: 'b', name: 'Bia', color: '#FB8C00' }]);
  assert.equal(initialHash(ctx.session), '#/jogar');
});

test('roteador: ao sair de uma tela, ela é avisada para limpar temporizadores', async () => {
  const disposed = [];
  const view = (name) => { const el = h('section'); el.dispose = () => disposed.push(name); return el; };
  const win = fakeWindow('#/a');
  const router = createRouter({ win, target: h('main'), routes: { '/a': async () => view('a'), '/b': async () => view('b') } });
  await router.start();
  win.location.hash = '#/b'; await settle();
  assert.deepEqual(disposed, ['a']);
});

test('Jogar sem partida ativa redireciona para a seleção de jogadores', async () => {
  const { target, win } = await app('#/jogar');
  await settle();
  assert.equal(win.location.hash, '#/jogar/nova');
  assert.ok(buttonByText(target, 'Iniciar partida'));
});

test('nova partida com outra ativa: aviso com Continuar / Abandonar e iniciar nova', async () => {
  const ctx = await app();
  await ctx.session.startGame([{ id: 'a', name: 'Ana', color: '#E53935' }, { id: 'b', name: 'Bia', color: '#FB8C00' }]);

  // escolhe "Continuar partida"
  ctx.dialogs.answer('continue');
  ctx.win.location.hash = '#/jogar/nova';
  await settle();
  assert.equal(ctx.dialogs.shown[0].title, 'Há uma partida em andamento');
  assert.equal(ctx.win.location.hash, '#/jogar');
  assert.equal(ctx.session.state.game.players.length, 2);

  // escolhe "Abandonar" e confirma
  ctx.dialogs.answer('abandon', true);
  ctx.win.location.hash = '#/jogar/nova';
  await settle();
  assert.equal(ctx.session.state.game, null);
  assert.ok(buttonByText(ctx.target, 'Iniciar partida'));

});

test('abandonar e desistir na confirmação mantém a partida', async () => {
  const ctx = await app();
  await ctx.session.startGame([{ id: 'a', name: 'Ana', color: '#E53935' }, { id: 'b', name: 'Bia', color: '#FB8C00' }]);
  ctx.dialogs.answer('abandon', false);
  ctx.win.location.hash = '#/jogar/nova';
  await settle();
  assert.notEqual(ctx.session.state.game, null);
  assert.equal(ctx.win.location.hash, '#/jogar');
});

test('rota desconhecida volta ao início; menu destaca a seção certa', async () => {
  const { win, seen } = await app('#/qualquer-coisa');
  await settle();
  assert.equal(win.location.hash, '#/inicio');
  assert.equal(menuKeyFor('/jogar/nova'), 'jogar');
  assert.equal(menuKeyFor('/resultado'), 'jogar');
  assert.equal(menuKeyFor('/config'), 'config');
  assert.equal(menuKeyFor('/inicio'), 'inicio');
  assert.ok(seen.includes('/inicio'));
});

test('configurações: só informações sobre o Bozó e a versão', async () => {
  const { target } = await app('#/config');
  await settle();
  assert.match(text(target), /Sobre o Bozó/);
  assert.match(text(target), /Versão \d+\.\d+\.\d+/);
});

test('diálogos reais: confirmar, cancelar, Esc e devolução de foco', async () => {
  const root = h('div');
  const trigger = h('button'); root.append(trigger); trigger.focus();

  let p = dialogModule.confirm({ title: 'T', message: 'M', root });
  assert.equal(byClass(root, 'dialog').length, 1);
  assert.equal(document.activeElement.textContent, 'Cancelar', 'foco inicial no cancelar');
  buttonByText(root, 'Confirmar').click();
  assert.equal(await p, true);
  assert.equal(byClass(root, 'overlay').length, 0);
  assert.equal(document.activeElement, trigger);

  p = dialogModule.confirm({ title: 'T', root });
  byClass(root, 'overlay')[0].dispatch('keydown', { key: 'Escape' });
  assert.equal(await p, false);

  p = dialogModule.choose({ title: 'T', root, actions: [{ label: 'Voltar', value: 'v', cancel: true }, { label: 'Ir', value: 'i' }] });
  const first = buttonByText(root, 'Voltar');
  const second = buttonByText(root, 'Ir');
  first.focus();
  byClass(root, 'overlay')[0].dispatch('keydown', { key: 'Tab' });
  assert.equal(document.activeElement, second, 'Tab circula dentro do diálogo');
  second.click();
  assert.equal(await p, 'i');
});
