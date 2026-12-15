// Textos do resultado (usados na tela de resultados e no histórico).
// result = saída de computeResult().

import { joinNames, points } from './format.js';

/** Frase de destaque da tela de resultados. */
export function describeResult(result) {
  const winners = result.entries.filter((e) => e.isWinner);
  switch (result.type) {
    case 'general_de_boca':
      return { headline: `🎯 General de boca! ${winners[0].name} venceu na hora!`, detail: null };
    case 'tie':
      return { headline: '🤝 Empate!', detail: `Empate entre ${joinNames(winners.map((w) => w.name))}` };
    default:
      return { headline: `${winners[0].name} venceu por ${points(result.margin)}! 🏆`, detail: null };
  }
}

/** Resumo curto para os cartões do histórico. */
export function summarizeForHistory(result) {
  const winners = result.entries.filter((e) => e.isWinner);
  switch (result.type) {
    case 'general_de_boca':
      return { label: '🎯 General de boca', detail: winners[0].name, score: String(winners[0].displayTotal) };
    case 'tie':
      return { label: '🤝 Empate', detail: joinNames(winners.map((w) => w.name)), score: String(winners[0].displayTotal) };
    default:
      return { label: `🏆 ${winners[0].name} venceu`, detail: null, score: String(winners[0].displayTotal) };
  }
}
