// Totais, classificação e resultado final (spec seção 3 e 2.6).

import { GENERAL_DE_BOCA_DISPLAY } from './categories.js';

export function playerTotal(game, playerId) {
  return Object.values(game.scores[playerId] ?? {}).reduce((sum, v) => sum + v, 0);
}

// Posições consecutivas: 187, 164, 164, 120 => 1, 2, 2, 3 | 100, 100, 100, 50 => 1, 1, 1, 2
function assignPositions(rows, startPosition) {
  let position = startPosition;
  let previousTotal = null;
  for (const row of rows) {
    if (previousTotal !== null && row.total !== previousTotal) position += 1;
    row.position = position;
    previousTotal = row.total;
  }
}

const byTotalThenOrder = (a, b) => b.total - a.total || a.order - b.order;

/**
 * Resultado de uma partida encerrada.
 * @returns {{
 *   type: 'win' | 'tie' | 'general_de_boca',
 *   winnerIds: string[],
 *   margin: number | null,           // só em 'win': diferença para o 2º colocado
 *   entries: Array<{ playerId, name, color, total, displayTotal, position, isWinner, order }>
 * }}
 */
export function computeResult(game) {
  if (game.status !== 'finished') {
    throw new Error('O resultado só existe para partidas encerradas.');
  }

  const rows = game.players.map((p, order) => ({
    playerId: p.id,
    name: p.name,
    color: p.color,
    total: playerTotal(game, p.id), // soma real
    displayTotal: 0,
    position: 0,
    isWinner: false,
    order,
  }));

  let entries;
  if (game.endReason === 'general_de_boca') {
    const winner = rows.find((r) => r.playerId === game.generalDeBocaPlayerId);
    const others = rows.filter((r) => r !== winner).sort(byTotalThenOrder);
    winner.position = 1;
    assignPositions(others, 2);
    entries = [winner, ...others];
  } else {
    entries = [...rows].sort(byTotalThenOrder);
    assignPositions(entries, 1);
  }

  for (const e of entries) {
    e.isWinner = e.position === 1;
    e.displayTotal = e.playerId === game.generalDeBocaPlayerId ? GENERAL_DE_BOCA_DISPLAY : e.total;
  }

  const winnerIds = entries.filter((e) => e.isWinner).map((e) => e.playerId);
  let type;
  let margin = null;
  if (game.endReason === 'general_de_boca') {
    type = 'general_de_boca';
  } else if (winnerIds.length > 1) {
    type = 'tie';
  } else {
    type = 'win';
    margin = entries[0].total - entries[1].total;
  }

  return { type, winnerIds, margin, entries };
}
