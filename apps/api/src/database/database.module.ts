import { Global, Module } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getDatabaseUrl } from '../config/env.js';
import {
  DATABASE_POOL,
  DRIZZLE_DB,
  DatabaseService,
} from './database.service.js';
import * as schema from './schema.js';

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_POOL,
      useFactory: (): Pool | null => {
        const connectionString = getDatabaseUrl();
        if (!connectionString) {
          return null;
        }
        return new Pool({
          connectionString,
          connectionTimeoutMillis: 3000,
        });
      },
    },
    {
      provide: DRIZZLE_DB,
      inject: [DATABASE_POOL],
      useFactory: (pool: Pool | null) => {
        if (!pool) {
          return null;
        }
        return drizzle(pool, { schema });
      },
    },
    DatabaseService,
  ],
  exports: [DATABASE_POOL, DRIZZLE_DB, DatabaseService],
})
export class DatabaseModule {}
