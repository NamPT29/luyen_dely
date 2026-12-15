import type { Db } from "@/db";

export interface Ctx {
  db: Db;
  now: () => Date;
  /** Nguon ngau nhien co the thay trong test. */
  rng: () => number;
}

export const makeCtx = (db: Db, over: Partial<Ctx> = {}): Ctx => ({ db, now: () => new Date(), rng: Math.random, ...over });

export function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
