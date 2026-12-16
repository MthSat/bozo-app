// Regras da partida. Funções puras: nunca alteram o estado recebido,
// sempre devolvem um novo estado. Sem DOM, sem persistência.

import {
  CATEGORY_IDS, GENERAL_ID, GENERAL_DE_BOCA_VALUE, getCategory, isValidValue,
} from './categories.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 20;
export const TURNS_PER_PLAYER = CATEGORY_IDS.length; // 10

export class GameRuleError extends Error {
  constructor(code, message) {
    super(message ?? code);
    this.name = 'GameRuleError';
    this.code = code;
  }
}

/**
 * Estado da partida (serializável em JSON):
 * {
 *   id, status: 'active' | 'finished',
 *   players: [{ id, name, color }],      // na ordem de jogo
 *   scores: { [playerId]: { [categoryId]: number } },  // categoria ausente = vazia
 *   turnsTaken: number,                  // turnos já consumidos (global)
 *   startedAt, finishedAt,
 *   endReason: null | 'completed' | 'general_de_boca',
 *   generalDeBocaPlayerId: null | string
 * }
 */

export function createGame({ id, players, now = Date.now() }) {
  if (!Array.isArray(players) || players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new GameRuleError('INVALID_PLAYER_COUNT', `A partida precisa de ${MIN_PLAYERS} a ${MAX_PLAYERS} jogadores.`);
  }
  const ids = new Set();
  for (const p of players) {
    if (!p || typeof p.id !== 'string' || p.id === '') throw new GameRuleError('INVALID_PLAYER', 'Jogador sem id.');
    if (ids.has(p.id)) throw new GameRuleError('DUPLICATE_PLAYER', `Jogador repetido: ${p.id}`);
    ids.add(p.id);
    if (typeof p.name !== 'string' || p.name.trim() === '') throw new GameRuleError('INVALID_PLAYER', 'Jogador sem nome.');
    if (typeof p.color !== 'string' || p.color === '') throw new GameRuleError('INVALID_PLAYER', 'Jogador sem cor.');
  }
  return {
    id,
    status: 'active',
    players: players.map((p) => ({ id: p.id, name: p.name.trim(), color: p.color })),
    scores: Object.fromEntries(players.map((p) => [p.id, {}])),
    turnsTaken: 0,
    startedAt: now,
    finishedAt: null,
    endReason: null,
    generalDeBocaPlayerId: null,
  };
}

/** "Jogar novamente": mesmos jogadores, cores e ordem. */
export function createRematch(previousGame, { id, now = Date.now() }) {
  return createGame({ id, players: previousGame.players, now });
}

export function totalTurns(game) {
  return game.players.length * TURNS_PER_PLAYER;
}

/** Jogador da vez, ou null se todos os turnos já foram usados ou a partida acabou. */
export function currentPlayerId(game) {
  if (game.status !== 'active' || game.turnsTaken >= totalTurns(game)) return null;
  return game.players[game.turnsTaken % game.players.length].id;
}

/** Informações do turno atual (para "Sua vez" e contadores). */
export function turnInfo(game) {
  const playerId = currentPlayerId(game);
  if (playerId === null) return null;
  return {
    playerId,
    playerTurn: Math.floor(game.turnsTaken / game.players.length) + 1, // 1..10
    turnsPerPlayer: TURNS_PER_PLAYER,
  };
}

/** Todos os turnos foram usados e a partida ainda está aberta: pode encerrar. */
export function canFinish(game) {
  return game.status === 'active' && game.turnsTaken >= totalTurns(game);
}

export function getScore(game, playerId, categoryId) {
  const v = game.scores[playerId]?.[categoryId];
  return v === undefined ? null : v;
}

export function emptyCategories(game, playerId) {
  return CATEGORY_IDS.filter((c) => getScore(game, playerId, c) === null);
}

// ---------- operações ----------

function assertActive(game) {
  if (game.status !== 'active') throw new GameRuleError('GAME_FINISHED', 'A partida já foi encerrada.');
}

function assertPlayer(game, playerId) {
  if (!game.scores[playerId]) throw new GameRuleError('UNKNOWN_PLAYER', `Jogador desconhecido: ${playerId}`);
}

function assertCategory(categoryId) {
  if (!getCategory(categoryId)) throw new GameRuleError('UNKNOWN_CATEGORY', `Categoria desconhecida: ${categoryId}`);
}

function assertValue(categoryId, value) {
  if (!isValidValue(categoryId, value)) {
    throw new GameRuleError('INVALID_VALUE', `Valor ${value} não é permitido em ${categoryId}.`);
  }
}

function withScore(game, playerId, categoryId, value) {
  const next = structuredClone(game);
  if (value === null) delete next.scores[playerId][categoryId];
  else next.scores[playerId][categoryId] = value;
  return next;
}

function endByGeneralDeBoca(game, playerId, now) {
  game.status = 'finished';
  game.finishedAt = now;
  game.endReason = 'general_de_boca';
  game.generalDeBocaPlayerId = playerId;
  return game;
}

function isGeneralDeBoca(categoryId, value) {
  return categoryId === GENERAL_ID && value === GENERAL_DE_BOCA_VALUE;
}

/**
 * Registra uma pontuação nova para o jogador da vez. Consome um turno.
 * Se for General de boca (45), a partida termina na hora.
 * (A confirmação "Encerrar a partida agora?" é responsabilidade da interface.)
 */
export function registerScore(game, playerId, categoryId, value, { now = Date.now() } = {}) {
  assertActive(game);
  assertPlayer(game, playerId);
  assertCategory(categoryId);
  if (game.turnsTaken >= totalTurns(game)) {
    throw new GameRuleError('TURNS_COMPLETE', 'Todos os turnos já foram usados; encerre a partida.');
  }
  if (currentPlayerId(game) !== playerId) throw new GameRuleError('NOT_YOUR_TURN', 'Não é a vez deste jogador.');
  if (getScore(game, playerId, categoryId) !== null) {
    throw new GameRuleError('CATEGORY_FILLED', 'Esta categoria já está preenchida.');
  }
  assertValue(categoryId, value);

  const next = withScore(game, playerId, categoryId, value);
  next.turnsTaken += 1;
  return isGeneralDeBoca(categoryId, value) ? endByGeneralDeBoca(next, playerId, now) : next;
}

/** Edita um lançamento existente (qualquer jogador). Não consome turno. */
export function editScore(game, playerId, categoryId, value, { now = Date.now() } = {}) {
  assertActive(game);
  assertPlayer(game, playerId);
  assertCategory(categoryId);
  if (getScore(game, playerId, categoryId) === null) {
    throw new GameRuleError('CATEGORY_EMPTY', 'Não há lançamento para editar nesta categoria.');
  }
  assertValue(categoryId, value);

  const next = withScore(game, playerId, categoryId, value);
  return isGeneralDeBoca(categoryId, value) ? endByGeneralDeBoca(next, playerId, now) : next;
}

/**
 * Remove um lançamento (qualquer jogador). Não consome nem devolve turno.
 * TODO(backlog #1): permitir refazer em outra categoria depois de remover (ver docs/BACKLOG.md).
 */
export function removeScore(game, playerId, categoryId) {
  assertActive(game);
  assertPlayer(game, playerId);
  assertCategory(categoryId);
  if (getScore(game, playerId, categoryId) === null) {
    throw new GameRuleError('CATEGORY_EMPTY', 'Não há lançamento para remover nesta categoria.');
  }
  return withScore(game, playerId, categoryId, null);
}

/** Encerra a partida normalmente (após todos os turnos). */
export function finishGame(game, { now = Date.now() } = {}) {
  assertActive(game);
  if (!canFinish(game)) {
    throw new GameRuleError('NOT_COMPLETE', 'A partida só pode ser encerrada depois que todos os turnos forem usados.');
  }
  const next = structuredClone(game);
  next.status = 'finished';
  next.finishedAt = now;
  next.endReason = 'completed';
  return next;
}
