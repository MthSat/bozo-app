import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, byClass, buttonByText, tap, text } from './helpers/fake-dom.js';
import { scriptedDialogs } from './helpers/scripted-dialogs.js';

installFakeDom();

const core = await import('../src/core/index.js');
const { buildShareText } = await import('../src/share/share-text.js');
const { createSharing } = await import('../src/share/sharing.js');
const { buildCardOps, paintOps, renderCardBlob, cardFileName, CARD_WIDTH, CARD_HEIGHT } = await import('../src/share/card.js');
const { createToast } = await import('../src/ui/toast.js');
const { createRepository, createMemoryAdapter } = await import('../src/storage/index.js');
const { createSession } = await import('../src/app/session.js');
const { renderResult } = await import('../src/ui/result-view.js');
const { PALETTE } = await import('../src/app/player-rules.js');

// ---------- jogos de apoio ----------
const FIN = Date.UTC(2026, 11, 12, 15, 0);
const mk = (names) => names.map((name, i) => ({ id: `p${i}`, name, color: PALETTE[i].hex }));

function played(names, pick, { finishedAt = FIN } = {}) {
  let g = core.createGame({ id: 'g1', players: mk(names), now: 1 });
  while (core.currentPlayerId(g) !== null) {
    const pid = core.currentPlayerId(g);
    const idx = g.players.findIndex((p) => p.id === pid);
    g = core.registerScore(g, pid, core.emptyCategories(g, pid)[0], pick(core.emptyCategories(g, pid)[0], idx));
  }
  return core.finishGame(g, { now: finishedAt });
}
const generalDeBoca = (names) => {
  let g = core.createGame({ id: 'g1', players: mk(names), now: 1 });
  g = core.registerScore(g, 'p0', 'as', 2, { now: FIN });
  g = core.registerScore(g, 'p1', 'sena', 12, { now: FIN });
  return core.registerScore(g, 'p2', 'general', 45, { now: FIN });
};
// Ana=187-like: Ana 43, Bruno 5, Carla 1
const winGame = () => played(['Ana', 'Bruno', 'Carla'], (c, i) => (c === 'general' ? [40, 0, 0][i] : c === 'as' ? [3, 5, 1][i] : 0));
const date = new Date(FIN).toLocaleDateString('pt-BR');

// ---------- texto ----------
test('texto: vencedor único, medalhas e totais (formato aprovado)', () => {
  assert.equal(buildShareText(winGame()), [
    `🎲 *BOZÓ* · ${date}`,
    'Ana venceu por 38 pontos! 🏆',
    '',
    '🥇 *Ana* — 43',
    '🥈 Bruno — 5',
    '🥉 Carla — 1',
    '',
    'Marcado no Bozó',
  ].join('\n'));
});

test('texto: empate no topo vira "Empate!" e posições consecutivas (3 de 4)', () => {
  const g = played(['Ana', 'Bruno', 'Carla', 'Davi'], (c, i) => (c === 'general' ? [40, 40, 40, 0][i] : 0));
  const lines = buildShareText(g).split('\n');
  assert.equal(lines[1], '🤝 Empate!');
  assert.deepEqual(lines.slice(3, 7), ['🥇 *Ana* — 40', '🥇 *Bruno* — 40', '🥇 *Carla* — 40', '🥈 Davi — 0']);
});

test('texto: empate no meio compartilha a medalha', () => {
  const g = played(['Ana', 'Bruno', 'Carla', 'Davi'], (c, i) => (c === 'general' ? [40, 0, 0, 0][i] : c === 'full' ? [0, 10, 10, 0][i] : 0));
  assert.deepEqual(buildShareText(g).split('\n').slice(3, 7), ['🥇 *Ana* — 40', '🥈 Bruno — 10', '🥈 Carla — 10', '🥉 Davi — 0']);
});

test('texto: General de boca com 999 e os demais pela soma parcial', () => {
  const lines = buildShareText(generalDeBoca(['Ana', 'Bruno', 'Carla'])).split('\n');
  assert.equal(lines[1], '🎯 *GENERAL DE BOCA!* Carla venceu na hora!');
  assert.deepEqual(lines.slice(3, 6), ['🥇 *Carla* — 999', '🥈 Bruno — 12', '🥉 Ana — 2']);
});

test('texto: posições a partir do 4º usam número; não lista a matriz por categoria', () => {
  const g = played(['A', 'B', 'C', 'D', 'E'], (c, i) => (c === 'as' ? [5, 4, 3, 2, 1][i] : 0));
  const out = buildShareText(g);
  assert.match(out, /4º D — 2/);
  assert.match(out, /5º E — 1/);
  assert.doesNotMatch(out, /quadra|sena|\[/i);
});

test('texto: marcadores de formatação nos nomes são removidos', () => {
  const g = played(['*Ana*', 'B_ia'], (c, i) => (c === 'as' ? [5, 1][i] : 0));
  const out = buildShareText(g);
  assert.match(out, /\*Ana\* — 5/);
  assert.match(out, /Bia — 1/);
});

// ---------- cartão (lista de desenho) ----------
const texts = (ops) => ops.filter((o) => o.type === 'text').map((o) => o.text);

test('cartão: proporção 4:5, logotipo, data, ranking completo e rodapé', () => {
  const { width, height, ops } = buildCardOps(winGame());
  assert.equal(width * 5, height * 4);
  assert.equal(`${width}x${height}`, `${CARD_WIDTH}x${CARD_HEIGHT}`);
  const t = texts(ops);
  for (const expected of ['BOZÓ', date, 'VENCEDOR', 'venceu por 38 pontos', '1º', '2º', '3º', '43', '5', '1', 'Marcado no Bozó']) {
    assert.ok(t.includes(expected), `falta "${expected}"`);
  }
  assert.deepEqual(t.filter((x) => ['Ana', 'Bruno', 'Carla'].includes(x)).sort(), ['Ana', 'Ana', 'Bruno', 'Carla']); // Ana: destaque + linha
  assert.ok(ops.filter((o) => o.type === 'circle').length >= 5 + 3, 'pips do dado + uma cor por jogador');
  const colors = ops.filter((o) => o.type === 'circle' && o.stroke).map((o) => o.fill);
  for (const p of mk(['Ana', 'Bruno', 'Carla'])) assert.ok(colors.includes(p.color), `cor de ${p.name}`);
});

test('cartão: vencedor com destaque (linha dourada, borda grossa)', () => {
  const rows = buildCardOps(winGame()).ops.filter((o) => o.type === 'rect' && o.h <= 150 && o.y >= 500);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].lineWidth, 5);
  assert.ok(rows.slice(1).every((r) => r.lineWidth === 2));
  assert.notEqual(rows[0].fill, rows[1].fill);
});

test('cartão: empate identificado, com todos os empatados destacados', () => {
  const g = played(['Ana', 'Bruno', 'Carla'], (c, i) => (c === 'general' ? [40, 40, 0][i] : 0));
  const { ops } = buildCardOps(g);
  assert.ok(texts(ops).includes('EMPATE'));
  assert.ok(texts(ops).includes('Ana e Bruno'));
  assert.equal(ops.filter((o) => o.type === 'rect' && o.lineWidth === 5).length, 2);
});

test('cartão: General de boca identificado e vencedor com 999', () => {
  const { ops } = buildCardOps(generalDeBoca(['Ana', 'Bruno', 'Carla']));
  const t = texts(ops);
  assert.ok(t.includes('GENERAL DE BOCA'));
  assert.ok(t.includes('venceu na hora!'));
  assert.ok(t.includes('999'));
});

test('cartão: 2, 10 e 20 jogadores cabem na área e sem sobreposição', () => {
  for (const n of [2, 10, 11, 20]) {
    const names = Array.from({ length: n }, (_, i) => `Jogador ${i + 1}`);
    const g = played(names, (c, i) => (c === 'as' ? i % 6 : 0));
    const { ops, width, height } = buildCardOps(g);
    const rows = ops.filter((o) => o.type === 'rect' && o.y >= 500 && o.y < 1240);
    assert.equal(rows.length, n, `${n} linhas`);
    for (const r of rows) {
      assert.ok(r.x >= 0 && r.x + r.w <= width && r.y + r.h <= 1240, `linha dentro da área (${n})`);
    }
    for (let i = 0; i < rows.length; i += 1) {
      for (let j = i + 1; j < rows.length; j += 1) {
        const a = rows[i]; const b = rows[j];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        assert.ok(!overlap, `linhas ${i} e ${j} sobrepostas (${n})`);
      }
    }
    for (const o of ops) assert.ok(o.type !== 'text' || (o.x >= 0 && o.x <= width && o.y >= 0 && o.y <= height));
    // tamanho de fonte legível mesmo com 20 jogadores
    const nameOps = ops.filter((o) => o.type === 'text' && o.text.startsWith('Jogador'));
    assert.ok(nameOps.every((o) => o.size >= 20), `fonte legível (${n})`);
  }
});

test('pintor: executa a lista e reduz a fonte de nomes longos até caber', () => {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (t, k) => (k === 'measureText'
      ? (str) => ({ width: str.length * parseInt(t.font, 10) * 0 + str.length * Number(/(\d+)px/.exec(t.font)[1]) * 0.55 })
      : (typeof t[k] === 'function' || k in t ? t[k] : (...args) => { calls.push([k, ...args]); })),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  ctx.font = '';
  const long = { type: 'text', text: 'Nome extremamente comprido de jogador', x: 10, y: 10, size: 80, weight: 700, align: 'left', color: '#000', maxWidth: 400, minSize: 14 };
  paintOps(ctx, [long, { type: 'rect', x: 0, y: 0, w: 50, h: 50, radius: 8, fill: '#fff', stroke: '#000', lineWidth: 2 }, { type: 'circle', x: 5, y: 5, r: 3, fill: '#f00' }]);
  const sizeUsed = Number(/(\d+)px/.exec(ctx.font)[1]);
  assert.ok(sizeUsed < 80 && sizeUsed >= 14);
  const fill = calls.find((c) => c[0] === 'fillText');
  assert.equal(fill[1], long.text);
  assert.ok(calls.some((c) => c[0] === 'arcTo') && calls.some((c) => c[0] === 'arc'));
});

test('renderCardBlob: define 1080×1350, pinta e devolve o PNG; erro vira rejeição', async () => {
  const canvas = {
    getContext: () => new Proxy({ measureText: () => ({ width: 10 }) }, { get: (t, k) => t[k] ?? (() => {}), set: (t, k, v) => { t[k] = v; return true; } }),
    toBlob: (cb, type) => cb(new Blob(['png'], { type })),
  };
  const blob = await renderCardBlob(winGame(), { createCanvas: () => canvas });
  assert.equal(canvas.width, 1080);
  assert.equal(canvas.height, 1350);
  assert.equal(blob.type, 'image/png');
  await assert.rejects(renderCardBlob(winGame(), { createCanvas: () => ({ ...canvas, toBlob: (cb) => cb(null) }) }), /gerar a imagem/);
  assert.equal(cardFileName(winGame()), `bozo-resultado-${new Date(FIN).getFullYear()}-12-12.png`);
});

// ---------- serviço de compartilhamento ----------
const abort = () => Object.assign(new Error('cancelado'), { name: 'AbortError' });

test('sharing.text: usa o compartilhamento do aparelho; cancelar não é erro', async () => {
  const sent = [];
  assert.equal(await createSharing({ nav: { share: async (d) => { sent.push(d); } } }).text('oi'), 'shared');
  assert.deepEqual(sent, [{ text: 'oi' }]);
  assert.equal(await createSharing({ nav: { share: async () => { throw abort(); } } }).text('oi'), 'cancelled');
});

test('sharing.text: sem share, copia; falha de share cai para a cópia; sem nada, "unsupported"', async () => {
  const copied = [];
  const clipboard = { writeText: async (t) => { copied.push(t); } };
  assert.equal(await createSharing({ nav: { clipboard } }).text('oi'), 'copied');
  assert.equal(await createSharing({ nav: { share: async () => { throw new Error('NotAllowed'); }, clipboard } }).text('oi2'), 'copied');
  assert.deepEqual(copied, ['oi', 'oi2']);
  assert.equal(await createSharing({ nav: {} }).text('x'), 'unsupported');
  assert.equal(await createSharing({ nav: { clipboard: { writeText: async () => { throw new Error('negado'); } } } }).text('x'), 'unsupported');
});

function fakeDownloadEnv() {
  const clicks = [];
  const revoked = [];
  const doc = {
    body: { append: () => {} },
    createElement: () => { const a = { click() { clicks.push({ href: a.href, download: a.download }); }, remove() {} }; return a; },
  };
  const urlApi = { createObjectURL: () => 'blob:fake', revokeObjectURL: (u) => revoked.push(u) };
  const timers = [];
  return { clicks, revoked, doc, urlApi, timers, setTimer: (fn) => timers.push(fn) };
}

test('sharing.image: compartilha o arquivo PNG quando o aparelho permite', async () => {
  const shared = [];
  const env = fakeDownloadEnv();
  const nav = { canShare: () => true, share: async (d) => { shared.push(d); } };
  const out = await createSharing({ nav, ...env }).image(new Blob(['x']), 'r.png');
  assert.equal(out, 'shared');
  assert.equal(shared[0].files[0].name, 'r.png');
  assert.equal(shared[0].files[0].type, 'image/png');
  assert.equal(env.clicks.length, 0);
});

test('sharing.image: sem suporte a arquivos (ou erro), baixa o arquivo; cancelar não baixa', async () => {
  const env = fakeDownloadEnv();
  assert.equal(await createSharing({ nav: {}, ...env }).image(new Blob(['x']), 'r.png'), 'downloaded');
  assert.deepEqual(env.clicks, [{ href: 'blob:fake', download: 'r.png' }]);
  env.timers[0]();
  assert.deepEqual(env.revoked, ['blob:fake']);

  const env2 = fakeDownloadEnv();
  const failing = { canShare: () => true, share: async () => { throw new Error('falhou'); } };
  assert.equal(await createSharing({ nav: failing, ...env2 }).image(new Blob(['x']), 'r.png'), 'downloaded');

  const env3 = fakeDownloadEnv();
  const cancel = { canShare: () => true, share: async () => { throw abort(); } };
  assert.equal(await createSharing({ nav: cancel, ...env3 }).image(new Blob(['x']), 'r.png'), 'cancelled');
  assert.equal(env3.clicks.length, 0);
});

// ---------- aviso rápido ----------
test('toast: mostra a mensagem e some sozinho; nova mensagem reinicia o tempo', () => {
  const root = { className: 'toast', textContent: '' };
  const timers = new Map(); let id = 0;
  const notify = createToast(root, { setTimer: (fn) => { timers.set(++id, fn); return id; }, clearTimer: (t) => timers.delete(t) });
  notify('Copiado');
  assert.equal(root.textContent, 'Copiado');
  assert.match(root.className, /is-visible/);
  notify('Outro');
  assert.equal(timers.size, 1, 'só o último temporizador fica ativo');
  [...timers.values()][0]();
  assert.equal(root.className, 'toast');
  assert.equal(root.textContent, '');
});

// ---------- na tela de resultados ----------
async function resultScreen({ answers, sharing, renderCard, notify } = {}) {
  const repo = createRepository(createMemoryAdapter());
  const session = createSession({ repo });
  const finished = winGame();
  await repo.startGame(core.createGame({ id: 'g1', players: finished.players, now: 1 }));
  await repo.saveGame(finished);
  const dialogs = scriptedDialogs(answers);
  const messages = [];
  const services = { sharing, renderCard, notify: (m) => messages.push(m) };
  const root = await renderResult({ session, dialogs, navigate: () => {}, params: { id: 'g1' }, services, mode: 'post' });
  return { root, dialogs, messages, finished };
}

test('tela: compartilhar como texto envia o texto aprovado', async () => {
  const sent = [];
  const { root, finished } = await resultScreen({ answers: ['text'], sharing: { text: async (t) => { sent.push(t); return 'shared'; } } });
  await tap(buttonByText(root, 'Compartilhar resultado'));
  assert.deepEqual(sent, [buildShareText(finished)]);
});

test('tela: texto copiado avisa; sem suporte mostra o texto para copiar manualmente', async () => {
  let a = await resultScreen({ answers: ['text'], sharing: { text: async () => 'copied' } });
  await tap(buttonByText(a.root, 'Compartilhar resultado'));
  assert.match(a.messages[0], /copiado/i);

  a = await resultScreen({ answers: ['text'], sharing: { text: async () => 'unsupported' } });
  await tap(buttonByText(a.root, 'Compartilhar resultado'));
  const last = a.dialogs.shown.at(-1);
  assert.equal(last.title, 'Copie o resultado');
  assert.match(last.message, /Ana venceu por 38 pontos/);
});

test('tela: compartilhar como imagem gera o cartão e entrega o arquivo', async () => {
  const calls = [];
  const blob = new Blob(['png']);
  const { root, messages, finished } = await resultScreen({
    answers: ['image'],
    renderCard: async (g) => { calls.push(['render', g.id]); return blob; },
    sharing: { image: async (b, name) => { calls.push(['image', b === blob, name]); return 'downloaded'; } },
  });
  await tap(buttonByText(root, 'Compartilhar resultado'));
  assert.deepEqual(calls, [['render', 'g1'], ['image', true, cardFileName(finished)]]);
  assert.match(messages[0], /salva/i);
});

test('tela: cancelar o diálogo ou o compartilhamento não faz nada; falhas viram alerta', async () => {
  let called = 0;
  let a = await resultScreen({ answers: [null], sharing: { text: async () => { called += 1; } } });
  await tap(buttonByText(a.root, 'Compartilhar resultado'));
  assert.equal(called, 0);

  a = await resultScreen({ answers: ['text'], sharing: { text: async () => 'cancelled' } });
  await tap(buttonByText(a.root, 'Compartilhar resultado'));
  assert.equal(a.messages.length, 0);

  a = await resultScreen({ answers: ['image'], renderCard: async () => { throw new Error('canvas quebrou'); }, sharing: { image: async () => 'shared' } });
  await tap(buttonByText(a.root, 'Compartilhar resultado'));
  assert.equal(a.dialogs.shown.at(-1).kind, 'alert');
  assert.match(a.dialogs.shown.at(-1).message, /canvas quebrou/);
});
