// Cartão de resultado em imagem, retrato 4:5 (1080 × 1350).
//   buildCardOps(game)   → lista de desenho (pura, testável em Node)
//   paintOps(ctx, ops)   → executa a lista em um contexto 2D de canvas
//   renderCardBlob(game) → PNG pronto para compartilhar
// Cores da paleta provisória (trocadas na etapa de identidade visual).

import { computeResult } from '../core/index.js';
import { formatDate, joinNames, points, isoDate } from '../app/format.js';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const C = {
  paper: '#FFF8EC', ink: '#2B2118', soft: '#6B5D50', line: '#D9CDBB',
  primary: '#D7263D', gold: '#FFF3D6', white: '#FFFFFF',
};
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const HEADER_HEIGHT = 200;
const LIST_TOP = 500;
const LIST_BOTTOM = 1235;
const SIDE = 60;

const rect = (x, y, w, h, o = {}) => ({ type: 'rect', x, y, w, h, radius: 0, ...o });
const circle = (x, y, r, o = {}) => ({ type: 'circle', x, y, r, ...o });
const text = (t, x, y, o = {}) => ({ type: 'text', text: String(t), x, y, weight: 700, align: 'left', color: C.ink, minSize: 14, ...o });

/** Logotipo provisório: um dado de face 5. */
export function logoOps(x, y, size) {
  const pip = (fx, fy) => circle(x + size * fx, y + size * fy, size * 0.09, { fill: C.primary });
  return [
    rect(x, y, size, size, { radius: size * 0.2, fill: C.white, stroke: C.ink, lineWidth: size * 0.05 }),
    pip(0.28, 0.28), pip(0.72, 0.28), pip(0.5, 0.5), pip(0.28, 0.72), pip(0.72, 0.72),
  ];
}

function headlineOps(result) {
  const winners = result.entries.filter((e) => e.isWinner);
  const centerX = CARD_WIDTH / 2;
  const maxWidth = CARD_WIDTH - 2 * SIDE;
  const ops = [];

  if (result.type === 'general_de_boca') {
    ops.push(rect(centerX - 260, 238, 520, 68, { radius: 34, fill: C.primary }));
    ops.push(text('GENERAL DE BOCA', centerX, 272, { size: 38, color: C.white, align: 'center', weight: 800 }));
    ops.push(text(winners[0].name, centerX, 365, { size: 100, align: 'center', weight: 800, maxWidth, minSize: 40 }));
    ops.push(text('venceu na hora!', centerX, 440, { size: 46, align: 'center', color: C.soft }));
  } else if (result.type === 'tie') {
    ops.push(text('RESULTADO', centerX, 272, { size: 34, align: 'center', color: C.soft }));
    ops.push(text('EMPATE', centerX, 365, { size: 100, align: 'center', weight: 800, color: C.primary }));
    ops.push(text(joinNames(winners.map((w) => w.name)), centerX, 440, { size: 44, align: 'center', color: C.soft, maxWidth, minSize: 22 }));
  } else {
    ops.push(text('VENCEDOR', centerX, 272, { size: 34, align: 'center', color: C.soft }));
    ops.push(text(winners[0].name, centerX, 365, { size: 100, align: 'center', weight: 800, maxWidth, minSize: 40 }));
    ops.push(text(`venceu por ${points(result.margin)}`, centerX, 440, { size: 46, align: 'center', color: C.soft }));
  }
  return ops;
}

function rankingOps(result) {
  const n = result.entries.length;
  const columns = n > 10 ? 2 : 1;
  const perColumn = Math.ceil(n / columns);
  const gap = 10;
  const colGap = 20;
  const areaWidth = CARD_WIDTH - 2 * SIDE;
  const rowW = columns === 1 ? areaWidth : (areaWidth - colGap) / 2;
  const available = LIST_BOTTOM - LIST_TOP;
  // Poucos jogadores: linhas mais altas. Muitos: só o que couber.
  const maxRowH = n <= 3 ? 150 : n <= 6 ? 120 : 104;
  const rowH = Math.min(maxRowH, Math.floor((available - gap * (perColumn - 1)) / perColumn));
  const usedHeight = perColumn * rowH + (perColumn - 1) * gap;
  const top = LIST_TOP + Math.floor((available - usedHeight) / 2); // centraliza a lista na área
  const ops = [];

  result.entries.forEach((e, i) => {
    const col = Math.floor(i / perColumn);
    const row = i % perColumn;
    const x = SIDE + col * (rowW + colGap);
    const y = top + row * (rowH + gap);
    const r = rowH * 0.26;
    const circleX = x + (columns === 1 ? 110 + r : 100);
    const nameX = circleX + r + 18;
    const scoreX = x + rowW - 24;
    const scoreSize = rowH * 0.52;
    const nameMax = scoreX - scoreSize * 2.1 - nameX;

    ops.push(rect(x, y, rowW, rowH, {
      radius: Math.min(18, rowH / 3),
      fill: e.isWinner ? C.gold : C.white,
      stroke: e.isWinner ? C.ink : C.line,
      lineWidth: e.isWinner ? 5 : 2,
    }));
    ops.push(text(`${e.position}º`, x + 24, y + rowH / 2, { size: rowH * 0.42, weight: 800, color: e.isWinner ? C.primary : C.soft }));
    ops.push(circle(circleX, y + rowH / 2, r, { fill: e.color, stroke: C.ink, lineWidth: 2 }));
    ops.push(text(e.name, nameX, y + rowH / 2, { size: rowH * 0.44, maxWidth: nameMax, minSize: 14 }));
    ops.push(text(e.displayTotal, scoreX, y + rowH / 2, { size: scoreSize, weight: 800, align: 'right', color: e.isWinner ? C.primary : C.ink }));
  });
  return ops;
}

export function buildCardOps(game) {
  const result = computeResult(game);
  const ops = [
    rect(0, 0, CARD_WIDTH, CARD_HEIGHT, { fill: C.paper }),
    rect(0, 0, CARD_WIDTH, HEADER_HEIGHT, { fill: C.primary }),
    ...logoOps(SIDE + 10, 40, 120),
    text('BOZÓ', 225, 100, { size: 100, weight: 800, color: C.white }),
    text(formatDate(game.finishedAt), CARD_WIDTH - SIDE - 10, 100, { size: 46, color: C.white, align: 'right', maxWidth: 340 }),
    ...headlineOps(result),
    ...rankingOps(result),
    text('Marcado no Bozó', CARD_WIDTH / 2, 1292, { size: 34, align: 'center', color: C.soft }),
  ];
  return { width: CARD_WIDTH, height: CARD_HEIGHT, ops };
}

// ---------- pintor ----------

function roundedRectPath(ctx, x, y, w, h, radius) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fillAndStroke(ctx, op) {
  if (op.fill) { ctx.fillStyle = op.fill; ctx.fill(); }
  if (op.stroke) { ctx.strokeStyle = op.stroke; ctx.lineWidth = op.lineWidth ?? 1; ctx.stroke(); }
}

export function paintOps(ctx, ops) {
  for (const op of ops) {
    if (op.type === 'rect') {
      roundedRectPath(ctx, op.x, op.y, op.w, op.h, op.radius);
      fillAndStroke(ctx, op);
    } else if (op.type === 'circle') {
      ctx.beginPath();
      ctx.arc(op.x, op.y, op.r, 0, Math.PI * 2);
      fillAndStroke(ctx, op);
    } else if (op.type === 'text') {
      let size = Math.round(op.size);
      const setFont = () => { ctx.font = `${op.weight} ${size}px ${FONT}`; };
      setFont();
      // Nomes longos: reduz a fonte até caber na largura disponível.
      if (op.maxWidth) {
        while (ctx.measureText(op.text).width > op.maxWidth && size > op.minSize) {
          size -= 2;
          setFont();
        }
      }
      ctx.textAlign = op.align;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = op.color;
      if (op.maxWidth) ctx.fillText(op.text, op.x, op.y, op.maxWidth); // último recurso: comprime
      else ctx.fillText(op.text, op.x, op.y);
    }
  }
}

export function cardFileName(game) {
  return `bozo-resultado-${isoDate(game.finishedAt)}.png`;
}

/** Gera o PNG do cartão. createCanvas é injetável para teste. */
export function renderCardBlob(game, { createCanvas = () => document.createElement('canvas') } = {}) {
  const { width, height, ops } = buildCardOps(game);
  const canvas = createCanvas();
  canvas.width = width;
  canvas.height = height;
  paintOps(canvas.getContext('2d'), ops);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Não foi possível gerar a imagem.'))), 'image/png');
  });
}
