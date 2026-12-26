import { sql } from "drizzle-orm";
import type { Ctx } from "./context";

/** Gioi han dung luong goi Neon mien phi (0,5 GB moi project). */
export const STORAGE_LIMIT_BYTES = 512 * 1024 * 1024;

export interface StorageStats {
  /** tong dung luong CSDL (bang + chi muc + TOAST) */
  databaseBytes: number;
  tables: { name: string; bytes: number; rows: number }[];
  images: { count: number; bytes: number };
}

type Row = Record<string, unknown>;
// postgres-js tra ve mang, PGlite tra ve { rows }
const rowsOf = (r: unknown): Row[] => (Array.isArray(r) ? r : ((r as { rows?: Row[] }).rows ?? []));

/** So lieu dung luong cho trang quan tri (chi doc, khong ghi gi). */
export async function storageStats(ctx: Ctx): Promise<StorageStats> {
  const [db] = rowsOf(await ctx.db.execute(sql`select pg_database_size(current_database())::bigint as bytes`));
  const tables = rowsOf(await ctx.db.execute(sql`
    select c.relname as name, pg_total_relation_size(c.oid)::bigint as bytes, greatest(c.reltuples, 0)::bigint as rows
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and n.nspname = 'public'
    order by pg_total_relation_size(c.oid) desc`));
  const [img] = rowsOf(await ctx.db.execute(sql`select count(*)::bigint as count, coalesce(sum(octet_length(data)), 0)::bigint as bytes from images`));
  return {
    databaseBytes: Number(db?.bytes ?? 0),
    tables: tables.map((t) => ({ name: String(t.name), bytes: Number(t.bytes), rows: Number(t.rows) })),
    images: { count: Number(img?.count ?? 0), bytes: Number(img?.bytes ?? 0) },
  };
}

export const formatBytes = (n: number) =>
  n >= 1024 * 1024 * 1024 ? `${(n / 1024 ** 3).toFixed(2).replace(".", ",")} GB`
    : n >= 1024 * 1024 ? `${(n / 1024 ** 2).toFixed(1).replace(".", ",")} MB`
      : `${Math.round(n / 1024)} KB`;

/** Vung dat CSDL (doc tu ten may chu trong DATABASE_URL, khong lo mat khau) va vung chay may chu web. */
export function serverRegions() {
  let host = "";
  try { host = new URL(process.env.DATABASE_URL ?? "").hostname; } catch { /* bo qua */ }
  const db = host.match(/\.((?:[a-z]{2,}-)+\d)\.(?:aws|azure)\.neon\.tech$/)?.[1] ?? (host === "localhost" || host === "127.0.0.1" ? "local" : null);
  return { db, server: process.env.VERCEL_REGION ?? null };
}

/** Thoi gian 1 luot hoi-dap toi CSDL (ms), lay nho nhat cua 3 lan cho on dinh. */
export async function dbRoundTripMs(ctx: Ctx): Promise<number> {
  await ctx.db.execute(sql`select 1`);
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const t = performance.now();
    await ctx.db.execute(sql`select 1`);
    best = Math.min(best, performance.now() - t);
  }
  return Math.round(best);
}
