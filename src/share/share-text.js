// Texto do resultado para compartilhar (formato aprovado, estilo WhatsApp).
// Não lista a matriz de pontuações por categoria.

import { computeResult } from '../core/index.js';
import { formatDate, joinNames, points } from '../app/format.js';

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

// Remove marcadores de formatação do WhatsApp dos nomes, para não quebrar negrito/itálico.
const clean = (name) => name.replace(/[*_~`]/g, '');
const bold = (s) => `*${s}*`;

export function buildShareText(game) {
  const result = computeResult(game);
  const winners = result.entries.filter((e) => e.isWinner);

  let headline;
  if (result.type === 'general_de_boca') {
    headline = `🎯 ${bold('GENERAL DE BOCA!')} ${clean(winners[0].name)} venceu na hora!`;
  } else if (result.type === 'tie') {
    headline = '🤝 Empate!';
  } else {
    headline = `${clean(winners[0].name)} venceu por ${points(result.margin)}! 🏆`;
  }

  const lines = result.entries.map((e) => {
    const medal = MEDALS[e.position] ?? `${e.position}º`;
    const name = e.isWinner ? bold(clean(e.name)) : clean(e.name);
    return `${medal} ${name} — ${e.displayTotal}`;
  });

  return [
    `🎲 ${bold('BOZÓ')} · ${formatDate(game.finishedAt)}`,
    headline,
    '',
    ...lines,
    '',
    'Marcado no Bozó',
  ].join('\n');
}

export { joinNames };
