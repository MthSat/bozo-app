// Adaptador em memória com a mesma interface do adaptador IndexedDB.
// Usado nos testes. Copia os dados na entrada e na saída, como o IndexedDB faz.

import { StorageError } from './errors.js';

const KEY_PATHS = { games: 'id', meta: 'key' };

export function createMemoryAdapter() {
  const stores = { games: new Map(), meta: new Map() };

  function storeOf(name) {
    if (!stores[name]) throw new StorageError('UNKNOWN_STORE', `Store desconhecido: ${name}`);
    return stores[name];
  }

  return {
    async get(store, key) {
      const v = storeOf(store).get(key);
      return v === undefined ? null : structuredClone(v);
    },
    async getAll(store) {
      return [...storeOf(store).values()].map((v) => structuredClone(v));
    },
    /** Executa todas as operações de forma atômica: ou todas valem, ou nenhuma. */
    async batch(ops) {
      for (const op of ops) {
        storeOf(op.store);
        if (op.type !== 'put' && op.type !== 'delete') throw new StorageError('INVALID_OP', `Operação inválida: ${op.type}`);
        if (op.type === 'put' && op.value?.[KEY_PATHS[op.store]] === undefined) {
          throw new StorageError('INVALID_OP', 'Registro sem chave.');
        }
      }
      for (const op of ops) {
        if (op.type === 'put') storeOf(op.store).set(op.value[KEY_PATHS[op.store]], structuredClone(op.value));
        else storeOf(op.store).delete(op.key);
      }
    },
    close() {},
  };
}
