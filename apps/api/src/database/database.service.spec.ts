import type { Pool } from 'pg';
import {
  DatabaseService,
  type DrizzleDatabase,
} from './database.service.js';

describe('DatabaseService', () => {
  it('returns not_configured when db is null', async () => {
    const service = new DatabaseService(null, null);

    await expect(service.checkHealth()).resolves.toBe('not_configured');
    await expect(service.onModuleDestroy()).resolves.toBeUndefined();
  });

  it('returns up when query succeeds and closes pool on destroy', async () => {
    let ended = false;
    const fakePool = {
      end: async () => {
        ended = true;
      },
    } as unknown as Pool;
    const fakeDb = {
      execute: async () => ({ rows: [{ '?column?': 1 }] }),
    } as unknown as DrizzleDatabase;

    const service = new DatabaseService(fakePool, fakeDb);

    await expect(service.checkHealth()).resolves.toBe('up');
    await service.onModuleDestroy();
    expect(ended).toBe(true);
  });

  it('returns down when query throws', async () => {
    const fakeDb = {
      execute: async () => {
        throw new Error('Connection refused');
      },
    } as unknown as DrizzleDatabase;

    const service = new DatabaseService(null, fakeDb);

    await expect(service.checkHealth()).resolves.toBe('down');
  });
});
