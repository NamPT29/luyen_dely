import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import { schema, type Db } from "@/db";
import { DEFAULT_CHAPTERS } from "@/db/chapters";
import { makeCtx, type Ctx } from "@/services/context";
import { seedChapters, createQuestion, listChapters } from "@/services/questions";
import type { AnswerKey, PublicContent } from "@/lib/types";

/** DB Postgres that (PGlite, trong bo nho) voi dung migration cua du an. */
export async function testCtx(over: Partial<Ctx> = {}) {
  const client = new PGlite();
  const db = drizzle(client, { schema }) as unknown as Db;
  await migrate(db as never, { migrationsFolder: path.resolve(__dirname, "../drizzle") });
  const clock = { t: new Date("2026-01-01T08:00:00Z") };
  const ctx = makeCtx(db, { now: () => new Date(clock.t), ...over });
  await seedChapters(ctx, DEFAULT_CHAPTERS);
  const chapters = await listChapters(ctx);
  const [student] = await db.insert(schema.users).values({ email: "hs@x.vn", name: "HS", passwordHash: "x" }).returning();
  const [other] = await db.insert(schema.users).values({ email: "hs2@x.vn", name: "HS2", passwordHash: "x" }).returning();
  return {
    ctx, chapters, clock, studentId: student!.id, otherId: other!.id,
    advance: (ms: number) => { clock.t = new Date(clock.t.getTime() + ms); },
  };
}

export const SECRET_EXPL = "LOI-GIAI-BI-MAT-12345";

export async function addQ(ctx: Ctx, chapterId: string, content: PublicContent, answerKey: AnswerKey, level = 1) {
  return createQuestion(ctx, { chapterId, level, content, answerKey, explanation: SECRET_EXPL });
}

export const mcq = (s = "Câu?"): PublicContent => ({ type: "mcq", statement: s, options: ["A1", "B1", "C1", "D1"] });
export const tf = (s = "Nhận định?"): PublicContent => ({ type: "tf", statement: s, statements: ["y1", "y2", "y3", "y4"] });
export const num = (s = "Tính?"): PublicContent => ({ type: "numeric", statement: s, unit: "m" });
