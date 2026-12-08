import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import * as schema from './schema.js';

export const DATABASE_POOL = Symbol('DATABASE_POOL');
export const DRIZZLE_DB = Symbol('DRIZZLE_DB');

export type DrizzleDatabase = NodePgDatabase<typeof schema>;

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  constructor(
    @Inject(DATABASE_POOL) private readonly pool: Pool | null,
    @Inject(DRIZZLE_DB) public readonly db: DrizzleDatabase | null,
  ) {}

  async checkHealth(): Promise<'up' | 'down' | 'not_configured'> {
    if (!this.db) {
      return 'not_configured';
    }

    try {
      await this.db.execute(sql`SELECT 1`);
      return 'up';
    } catch {
      return 'down';
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
    }
  }
}
