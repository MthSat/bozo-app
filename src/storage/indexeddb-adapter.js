// Adaptador IndexedDB. É a única parte do app que conhece a API do IndexedDB.
// Interface: get(store, key) · getAll(store) · batch(ops) · close()

import { StorageError } from './errors.js';

export const DB_NAME = 'bozo';
export const DB_VERSION = 1;

function promisifyRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new StorageError('READ_FAILED', 'Falha ao ler os dados.', request.error));
  });
}

function wrap(db) {
  // Se outra aba precisar atualizar o banco, libera a conexão.
  db.onversionchange = () => db.close();

  return {
    async get(store, key) {
      const tx = db.transaction(store, 'readonly');
      const value = await promisifyRequest(tx.objectStore(store).get(key));
      return value === undefined ? null : value;
    },

    async getAll(store) {
      const tx = db.transaction(store, 'readonly');
      return promisifyRequest(tx.objectStore(store).getAll());
    },

    /** Todas as operações numa única transação: ou todas valem, ou nenhuma. */
    batch(ops) {
      return new Promise((resolve, reject) => {
        const names = [...new Set(ops.map((o) => o.store))];
        if (names.length === 0) return resolve();
        let tx;
        try {
          tx = db.transaction(names, 'readwrite');
          for (const op of ops) {
            const os = tx.objectStore(op.store);
            if (op.type === 'put') os.put(op.value);
            else if (op.type === 'delete') os.delete(op.key);
            else throw new StorageError('INVALID_OP', `Operação inválida: ${op.type}`);
          }
        } catch (err) {
          try { tx?.abort(); } catch { /* já abortada */ }
          return reject(err instanceof StorageError ? err : new StorageError('WRITE_FAILED', 'Falha ao gravar os dados.', err));
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(new StorageError('WRITE_FAILED', 'Falha ao gravar os dados.', tx.error));
        tx.onabort = () => reject(new StorageError('WRITE_FAILED', 'Gravação cancelada.', tx.error));
      });
    },

    close() {
      db.close();
    },
  };
}

export function openIndexedDbAdapter({ name = DB_NAME, version = DB_VERSION, factory = globalThis.indexedDB } = {}) {
  return new Promise((resolve, reject) => {
    if (!factory) return reject(new StorageError('UNAVAILABLE', 'IndexedDB não está disponível neste navegador.'));

    let request;
    try {
      request = factory.open(name, version);
    } catch (err) {
      return reject(new StorageError('UNAVAILABLE', 'Não foi possível abrir o banco local.', err));
    }

    // Migrações: cada versão nova do banco ganha um bloco aqui.
    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (event.oldVersion < 1) {
        db.createObjectStore('games', { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(wrap(request.result));
    request.onerror = () => reject(new StorageError('UNAVAILABLE', 'Não foi possível abrir o banco local.', request.error));
    request.onblocked = () => reject(new StorageError('BLOCKED', 'O banco está bloqueado por outra aba aberta.'));
  });
}

/** Pede ao navegador que não apague os dados por falta de espaço. Falha silenciosa. */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch { /* ignora */ }
  return false;
}
