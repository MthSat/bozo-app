import { createRepository } from './repository.js';
import { openIndexedDbAdapter } from './indexeddb-adapter.js';

export { StorageError } from './errors.js';
export { createRepository } from './repository.js';
export { createMemoryAdapter } from './memory-adapter.js';
export { openIndexedDbAdapter, requestPersistentStorage } from './indexeddb-adapter.js';

/** Abre o banco real do navegador e devolve o repositório pronto para uso. */
export async function openRepository(options) {
  return createRepository(await openIndexedDbAdapter(options));
}
