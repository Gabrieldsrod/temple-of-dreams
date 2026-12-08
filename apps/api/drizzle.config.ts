import { defineConfig } from 'drizzle-kit';
import { getDatabaseUrl } from './src/config/env.js';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url:
      getDatabaseUrl() ??
      'postgresql://temple:temple_dev_password@localhost:5432/temple_of_dreams',
  },
});
