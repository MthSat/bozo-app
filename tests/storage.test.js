import { test } from 'node:test';
import { createRepository, createMemoryAdapter } from '../src/storage/index.js';
import { tests, helpers } from './storage-contract.js';

for (const t of tests) {
  test(`storage (memória): ${t.name}`, async () => {
    const adapter = createMemoryAdapter();
    const env = {
      repo: createRepository(adapter),
      reopen: async () => createRepository(adapter),
    };
    await t.run(env, helpers);
  });
}
