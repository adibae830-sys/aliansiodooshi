import { AsyncLocalStorage } from 'node:async_hooks';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { getCurrentPerfTracker, recordTiming } from '../server/perfTiming.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export type AppDb = NodePgDatabase<typeof schema>;

export interface CompanyDbContextParams {
  userId: number;
  activeCompanyId: number;
  allowedCompanyIds: number[];
  selectedCompanyIds?: number[];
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
    const isServerless = Boolean(
      process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
    );
    const poolLimits = {
      max: isServerless ? 5 : 10,
      idleTimeoutMillis: isServerless ? 10000 : 30000,
      connectionTimeoutMillis: 15000,
      allowExitOnIdle: isServerless,
    };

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
        ...poolLimits,
      });
    } else if (process.env.POSTGRES_HOST && process.env.POSTGRES_DATABASE) {
      global._postgresPool = new Pool({
        host: process.env.POSTGRES_HOST,
        user: process.env.POSTGRES_USER,
        password: process.env.POSTGRES_PASSWORD,
        database: process.env.POSTGRES_DATABASE,
        ssl: { rejectUnauthorized: false },
        ...poolLimits,
      });
    } else {
      global._postgresPool = new Pool({
        host: process.env.SQL_HOST,
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,
        database: process.env.SQL_DB_NAME,
        ...poolLimits,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();

export const rawDb: AppDb = drizzle(pool, { schema });

const dbContextStorage = new AsyncLocalStorage<AppDb>();

export function getDb(): AppDb {
  return dbContextStorage.getStore() ?? rawDb;
}

export function hasActiveCompanyDbContext(): boolean {
  return Boolean(dbContextStorage.getStore());
}

/**
 * Executes lazy query thunks sequentially when inside an active transaction context
 * (`tx` backed by a single checked-out pg.PoolClient) so `node-postgres` never receives
 * concurrent `client.query()` calls on the same client. Outside a transaction, runs
 * them in parallel across the connection pool.
 */
export async function runDbTasks<
  T extends readonly (() => unknown)[] | readonly [],
>(
  tasks: T
): Promise<{
  -readonly [P in keyof T]: T[P] extends () => infer R ? Awaited<R> : never;
}> {
  if (hasActiveCompanyDbContext()) {
    const results: unknown[] = [];
    for (const task of tasks) {
      results.push(await task());
    }
    return results as {
      -readonly [P in keyof T]: T[P] extends () => infer R ? Awaited<R> : never;
    };
  }
  return (await Promise.all(tasks.map((task) => task()))) as {
    -readonly [P in keyof T]: T[P] extends () => infer R ? Awaited<R> : never;
  };
}

/**
 * Executes `fn` inside a single PostgreSQL transaction with transaction-local
 * session GUCs (`set_config(..., true)`) so PostgreSQL RLS policies and
 * connection poolers (PgBouncer / Supabase Transaction Pooler) stay consistent
 * across all Drizzle queries using `getDb()` or `db`.
 */
export async function runWithCompanyDbContext<T>(
  ctx: CompanyDbContextParams,
  fn: () => Promise<T>
): Promise<T> {
  const existingStore = dbContextStorage.getStore();
  if (existingStore) {
    return fn();
  }

  const allowedCsv = Array.from(new Set(ctx.allowedCompanyIds))
    .filter((id) => Number.isInteger(id) && id > 0)
    .join(',');
  const selectedIds =
    ctx.selectedCompanyIds && ctx.selectedCompanyIds.length > 0
      ? ctx.selectedCompanyIds
      : [ctx.activeCompanyId];
  const selectedCsv = Array.from(new Set(selectedIds))
    .filter((id) => Number.isInteger(id) && id > 0)
    .join(',');

  const tracker = getCurrentPerfTracker();
  if (!tracker) {
    return rawDb.transaction(async (tx) => {
      await tx.execute(sql`
        SELECT
          set_config('app.current_user_id', ${String(ctx.userId)}, true),
          set_config('app.active_company_id', ${String(ctx.activeCompanyId)}, true),
          set_config('app.allowed_company_ids', ${allowedCsv}, true),
          set_config('app.selected_company_ids', ${selectedCsv}, true)
      `);
      return dbContextStorage.run(tx as unknown as AppDb, fn);
    });
  }

  const connectStart = performance.now();
  const client = await pool.connect();
  recordTiming('tx_connect', performance.now() - connectStart);

  const origQuery = client.query.bind(client);
  const patchedQuery = ((...args: unknown[]) => {
    const first = args[0];
    const text =
      typeof first === 'string'
        ? first
        : first && typeof first === 'object' && 'text' in first && typeof (first as { text?: unknown }).text === 'string'
          ? (first as { text: string }).text
          : '';
    const trimmed = text.trim().toLowerCase();
    const lastArg = args[args.length - 1];
    const hasCallback = typeof lastArg === 'function';
    if (!hasCallback && (trimmed === 'begin' || trimmed === 'commit' || trimmed === 'rollback')) {
      const t0 = performance.now();
      const result = (origQuery as (...a: unknown[]) => unknown)(...args);
      if (result && typeof (result as Promise<unknown>).finally === 'function') {
        return (result as Promise<unknown>).finally(() => {
          recordTiming(`tx_${trimmed}`, performance.now() - t0);
        });
      }
      recordTiming(`tx_${trimmed}`, performance.now() - t0);
      return result;
    }
    return (origQuery as (...a: unknown[]) => unknown)(...args);
  }) as typeof client.query;

  client.query = patchedQuery;
  let releaseError: Error | undefined;
  try {
    const clientDb = drizzle(client, { schema });
    return await clientDb.transaction(async (tx) => {
      const setCfgStart = performance.now();
      await tx.execute(sql`
        SELECT
          set_config('app.current_user_id', ${String(ctx.userId)}, true),
          set_config('app.active_company_id', ${String(ctx.activeCompanyId)}, true),
          set_config('app.allowed_company_ids', ${allowedCsv}, true),
          set_config('app.selected_company_ids', ${selectedCsv}, true)
      `);
      recordTiming('tx_set_config', performance.now() - setCfgStart);

      const queryStart = performance.now();
      try {
        return await dbContextStorage.run(tx as unknown as AppDb, fn);
      } finally {
        recordTiming('tx_query', performance.now() - queryStart);
      }
    });
  } catch (err) {
    if (err instanceof Error) releaseError = err;
    throw err;
  } finally {
    client.query = origQuery;
    client.release(releaseError && /connection|terminated|closed/i.test(releaseError.message) ? releaseError : undefined);
  }
}

/**
 * Context-aware Drizzle instance: automatically resolves to the request's active
 * company transaction (`tx` with `set_config`) when inside `runWithCompanyDbContext`,
 * falling back to `rawDb` outside of company-scoped requests (e.g. login/bootstrap).
 */
export const db: AppDb = new Proxy(rawDb, {
  get(target, prop) {
    const active = dbContextStorage.getStore() ?? target;
    const value = Reflect.get(active, prop, active);
    return typeof value === 'function' ? value.bind(active) : value;
  },
});
