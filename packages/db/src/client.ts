import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

export type RenderForgeDb = PostgresJsDatabase<typeof schema>;

export interface DbClientOptions {
  max?: number;
  ssl?: boolean;
}

export function createDbClient(
  url: string,
  opts: DbClientOptions = {}
): { db: RenderForgeDb; sql: postgres.Sql } {
  const needsSsl =
    opts.ssl === true ||
    process.env.DATABASE_SSL === 'true' ||
    url.includes('neon.tech') ||
    url.includes('sslmode=require');

  const sql = postgres(url, {
    prepare: false,
    max: opts.max ?? 10,
    ssl: needsSsl ? 'require' : undefined,
  });

  const db = drizzle(sql, { schema });
  return { db, sql };
}
