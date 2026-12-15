import { and, count, desc, eq, ilike, inArray, sql } from "drizzle-orm";
import { schema } from "@/db";
import { notFound } from "@/lib/http";
import { questionInputSchema, type QuestionInput } from "@/lib/schemas";
import type { Ctx } from "./context";

const q = schema.questions;

/** Cac ham trong file nay tra ve CA dap an: chi goi tu route admin. */
export async function createQuestion(ctx: Ctx, input: unknown) {
  const d = questionInputSchema.parse(input);
  return insertQuestions(ctx, [d]).then((ids) => ids[0]!);
}

export async function insertQuestions(ctx: Ctx, items: QuestionInput[]): Promise<string[]> {
  if (items.length === 0) return [];
  const rows = await ctx.db.insert(q).values(items.map((d) => ({
    chapterId: d.chapterId, type: d.content.type, level: d.level, content: d.content,
    answerKey: d.answerKey, explanation: d.explanation ?? null,
  }))).returning({ id: q.id });
  return rows.map((r) => r.id);
}

export async function updateQuestion(ctx: Ctx, id: string, input: unknown) {
  const d = questionInputSchema.parse(input);
  const rows = await ctx.db.update(q).set({
    chapterId: d.chapterId, type: d.content.type, level: d.level, content: d.content,
    answerKey: d.answerKey, explanation: d.explanation ?? null,
    version: sql`${q.version} + 1`, updatedAt: ctx.now(),
  }).where(eq(q.id, id)).returning({ id: q.id });
  if (rows.length === 0) throw notFound("Không tìm thấy câu hỏi");
}

/** An/hien cau hoi (khong xoa de giu lich su lam bai). */
export async function setQuestionActive(ctx: Ctx, id: string, active: boolean) {
  const rows = await ctx.db.update(q).set({ active, updatedAt: ctx.now() }).where(eq(q.id, id)).returning({ id: q.id });
  if (rows.length === 0) throw notFound("Không tìm thấy câu hỏi");
}

export async function getQuestion(ctx: Ctx, id: string) {
  const [row] = await ctx.db.select().from(q).where(eq(q.id, id));
  if (!row) throw notFound("Không tìm thấy câu hỏi");
  return row;
}

export interface QuestionFilter {
  chapterId?: string; level?: number; type?: "mcq" | "tf" | "numeric"; active?: boolean; limit?: number; offset?: number;
  /** Tim trong de bai. */
  search?: string;
}

export async function listQuestions(ctx: Ctx, f: QuestionFilter = {}) {
  const conds = [
    f.chapterId ? eq(q.chapterId, f.chapterId) : undefined,
    f.level ? eq(q.level, f.level) : undefined,
    f.type ? eq(q.type, f.type) : undefined,
    f.active === undefined ? undefined : eq(q.active, f.active),
    f.search?.trim() ? ilike(sql`${q.content}->>'statement'`, `%${f.search.trim().replace(/[%_\\]/g, (m) => "\\" + m)}%`) : undefined,
  ].filter((c) => c !== undefined);
  return ctx.db.select().from(q).where(and(...conds)).orderBy(desc(q.createdAt))
    .limit(Math.min(f.limit ?? 50, 200)).offset(f.offset ?? 0);
}

export async function listChapters(ctx: Ctx) {
  return ctx.db.select().from(schema.chapters).orderBy(schema.chapters.position);
}

export async function seedChapters(ctx: Ctx, chapters: readonly { slug: string; name: string }[]) {
  const existing = await ctx.db.select({ slug: schema.chapters.slug }).from(schema.chapters);
  const have = new Set(existing.map((c) => c.slug));
  const missing = chapters.map((c, i) => ({ ...c, position: i + 1 })).filter((c) => !have.has(c.slug));
  if (missing.length) await ctx.db.insert(schema.chapters).values(missing);
}

export async function activeIdsByIds(ctx: Ctx, ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await ctx.db.select({ id: q.id }).from(q).where(and(inArray(q.id, ids), eq(q.active, true)));
  return rows.map((r) => r.id);
}

/** So cau theo chuong x muc x dang x trang thai (cho admin: thong ke va ma tran de). */
export async function questionCounts(ctx: Ctx) {
  return ctx.db.select({ chapterId: q.chapterId, level: q.level, type: q.type, active: q.active, n: count() })
    .from(q).groupBy(q.chapterId, q.level, q.type, q.active);
}
