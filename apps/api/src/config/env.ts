import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';

let envLoaded = false;

export function loadWorkspaceEnv(): void {
  if (envLoaded) {
    return;
  }
  envLoaded = true;

  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(currentDir, '../../.env'),
    resolve(currentDir, '../../../../.env'),
  ];

  for (const envPath of candidates) {
    if (existsSync(envPath)) {
      loadDotenv({ path: envPath, quiet: true });
    }
  }
}

export function getDatabaseUrl(): string | undefined {
  loadWorkspaceEnv();
  const url = process.env.DATABASE_URL?.trim();
  return url ? url : undefined;
}
