import { drizzle } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import * as schema from "./schema";

/** Kieu chung cho postgres-js (chay that) va PGlite (test). */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const g = globalThis as unknown as { __db?: Db };

export function getDb(): Db {
  if (!g.__db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL chua duoc cau hinh");
    g.__db = drizzle(postgres(url, { max: 10 }), { schema }) as unknown as Db;
  }
  return g.__db;
}

export { schema };
