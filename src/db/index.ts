import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function cleanEnvUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed || undefined;
}

function normalizePgConnection(rawUrl: string): {
  connectionString: string;
  ssl: false | { rejectUnauthorized: boolean };
} {
  const disableSsl =
    rawUrl.includes('sslmode=disable') ||
    rawUrl.includes('localhost') ||
    rawUrl.includes('127.0.0.1');

  if (disableSsl) {
    return { connectionString: rawUrl, ssl: false };
  }

  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.delete('sslmode');
    return {
      connectionString: parsed.toString(),
      ssl: { rejectUnauthorized: false },
    };
  } catch {
    return {
      connectionString: rawUrl,
      ssl: { rejectUnauthorized: false },
    };
  }
}

export const createPool = () => {
  if (!global._postgresPool) {
    const rawConnectionString =
      cleanEnvUrl(process.env.DATABASE_URL) ||
      cleanEnvUrl(process.env.POSTGRES_URL) ||
      cleanEnvUrl(process.env.POSTGRES_PRISMA_URL) ||
      cleanEnvUrl(process.env.SUPABASE_DB_URL);

    if (rawConnectionString) {
      const { connectionString, ssl } = normalizePgConnection(rawConnectionString);

      global._postgresPool = new Pool({
        connectionString,
        ssl,
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    } else if (process.env.POSTGRES_HOST && process.env.POSTGRES_DATABASE) {
      global._postgresPool = new Pool({
        host: process.env.POSTGRES_HOST,
        user: process.env.POSTGRES_USER,
        password: process.env.POSTGRES_PASSWORD,
        database: process.env.POSTGRES_DATABASE,
        ssl: { rejectUnauthorized: false },
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    } else {
      global._postgresPool = new Pool({
        host: process.env.SQL_HOST,
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,
        database: process.env.SQL_DB_NAME,
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();

export const db = drizzle(pool, { schema });
