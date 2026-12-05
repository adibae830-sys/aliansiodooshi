import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const connectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.SUPABASE_DB_URL;

const dbCredentials = connectionString
  ? {
      url: connectionString,
    }
  : (() => {
      const sqlHost = process.env.SQL_HOST;
      const sqlDbName = process.env.SQL_DB_NAME;
      const user = process.env.SQL_ADMIN_USER || process.env.SQL_USER;
      const password = process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD;

      if (!sqlHost || !sqlDbName || !user || !password) {
        throw new Error(
          'DATABASE_URL atau SQL_HOST/SQL_DB_NAME/SQL_ADMIN_USER/SQL_ADMIN_PASSWORD wajib diatur.'
        );
      }

      return {
        host: sqlHost,
        user,
        password,
        database: sqlDbName,
        ssl: false as const,
      };
    })();

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials,
  verbose: true,
});
