import { and, asc, count, desc, eq, ilike, inArray, isNull, max, sql, type SQL } from "drizzle-orm";
import { QueryBuilder } from "drizzle-orm/pg-core";
import { z } from "zod";
import { schema } from "@/db";
import { badRequest, notFound } from "@/lib/http";
import { questionInputSchema, type QuestionInput } from "@/lib/schemas";
import type { Ctx } from "./context";

const q = schema.questions;
/** tao subquery khong can ket noi DB */
const ctxFree = new QueryBuilder();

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

export type KindFilter = "qualitative" | "quantitative" | "exam" | "none";
export interface QuestionFilter {
  chapterId?: string; topicId?: string;
  /** dinh tinh / dinh luong (theo chuyen de) hoac "none" = cau le khong thuoc chuyen de */
  kind?: KindFilter;
  level?: number; type?: "mcq" | "tf" | "numeric"; active?: boolean; limit?: number; offset?: number;
  /** Tim trong de bai. */
  search?: string;
}

function filterWhere(f: QuestionFilter): SQL | undefined {
  return and(...[
    f.chapterId ? eq(q.chapterId, f.chapterId) : undefined,
    f.topicId ? eq(q.topicId, f.topicId) : undefined,
    f.kind === "none" ? isNull(q.topicId)
      : f.kind ? inArray(q.topicId, ctxFree.select({ id: schema.topics.id }).from(schema.topics).where(eq(schema.topics.kind, f.kind))) : undefined,
    f.level ? eq(q.level, f.level) : undefined,
    f.type ? eq(q.type, f.type) : undefined,
    f.active === undefined ? undefined : eq(q.active, f.active),
    f.search?.trim() ? ilike(sql`${q.content}->>'statement'`, `%${f.search.trim().replace(/[%_\\]/g, (m) => "\\" + m)}%`) : undefined,
  ].filter((c) => c !== undefined));
}

export async function listQuestions(ctx: Ctx, f: QuestionFilter = {}) {
  // trong mot chuong/chuyen de: theo thu tu tai lieu (chuyen de -> Cau 1, 2, 3...); con lai: moi nhat truoc
  const ordered = f.chapterId || f.topicId || f.kind;
  const order = ordered
    ? [sql`(select ${schema.topics.position} from ${schema.topics} where ${schema.topics.id} = ${q.topicId}) asc nulls last`, asc(q.topicPosition), desc(q.createdAt)]
    : [desc(q.createdAt), asc(q.topicPosition)];
  return ctx.db.select().from(q).where(filterWhere(f)).orderBy(...order)
    .limit(Math.min(f.limit ?? 50, 200)).offset(f.offset ?? 0);
}

export async function countQuestions(ctx: Ctx, f: QuestionFilter = {}) {
  const [r] = await ctx.db.select({ n: count() }).from(q).where(filterWhere(f));
  return r?.n ?? 0;
}

const selectionSchema = z.union([
  z.object({ ids: z.array(z.string().uuid()).min(1).max(5000) }),
  z.object({
    filter: z.object({
      chapterId: z.string().uuid().optional(), topicId: z.string().uuid().optional(),
      kind: z.enum(["qualitative", "quantitative", "exam", "none"]).optional(),
      level: z.number().int().min(1).max(4).optional(), type: z.enum(["mcq", "tf", "numeric"]).optional(),
      active: z.boolean().optional(), search: z.string().max(200).optional(),
    }),
  }),
]);

export const deleteInputSchema = selectionSchema;
type Selection = z.infer<typeof selectionSchema>;
const selectionWhere = (d: Selection) => ("ids" in d ? inArray(q.id, d.ids) : filterWhere(d.filter));

/**
 * Xoa cau hoi. Cau da co hoc sinh lam hoac nam trong de thi KHONG xoa (giu lich su, diem) ma chuyen sang an.
 * Don ca anh khong con dung va chuyen de da trong.
 */
export async function deleteQuestions(ctx: Ctx, input: unknown) {
  const d = deleteInputSchema.parse(input);
  return ctx.db.transaction(async (tx) => {
    const where = selectionWhere(d);
    if (!where) throw badRequest("Cần chọn câu hoặc đặt bộ lọc trước khi xoá");
    const rows = await tx.select({ id: q.id, topicId: q.topicId, image: sql<string | null>`${q.content}->>'image'` }).from(q).where(where);
    if (rows.length === 0) return { deleted: 0, hidden: 0 };
    const ids = rows.map((r) => r.id);
    const used = new Set([
      ...(await tx.selectDistinct({ id: schema.attemptItems.questionId }).from(schema.attemptItems).where(inArray(schema.attemptItems.questionId, ids))).map((r) => r.id),
      ...(await tx.selectDistinct({ id: schema.examQuestions.questionId }).from(schema.examQuestions).where(inArray(schema.examQuestions.questionId, ids))).map((r) => r.id),
    ]);
    const del = rows.filter((r) => !used.has(r.id));
    const keep = rows.filter((r) => used.has(r.id)).map((r) => r.id);
    if (keep.length) await tx.update(q).set({ active: false, updatedAt: ctx.now() }).where(inArray(q.id, keep));
    if (del.length) {
      await tx.delete(q).where(inArray(q.id, del.map((r) => r.id)));
      const imgs = [...new Set(del.map((r) => r.image).filter((x): x is string => !!x))];
      if (imgs.length) await tx.execute(sql`
        delete from ${schema.images} i where i.id::text in (${sql.join(imgs.map((x) => sql`${x}`), sql`, `)})
          and not exists (select 1 from ${q} where ${q.content}->>'image' = i.id::text)
          and not exists (select 1 from ${schema.questionVersions} where ${schema.questionVersions.content}->>'image' = i.id::text)`);
      const topics = [...new Set(del.map((r) => r.topicId).filter((x): x is string => !!x))];
      if (topics.length) await tx.execute(sql`
        delete from ${schema.topics} t where t.id::text in (${sql.join(topics.map((x) => sql`${x}`), sql`, `)})
          and not exists (select 1 from ${q} where ${q.topicId} = t.id)
          and not exists (select 1 from ${schema.attempts} where ${schema.attempts.topicId} = t.id)`);
    }
    return { deleted: del.length, hidden: keep.length };
  });
}

export async function listChapters(ctx: Ctx) {
  return ctx.db.select().from(schema.chapters).orderBy(schema.chapters.grade, schema.chapters.position);
}

export async function seedChapters(ctx: Ctx, chapters: readonly { slug: string; name: string; grade?: number }[]) {
  const existing = await ctx.db.select({ slug: schema.chapters.slug }).from(schema.chapters);
  const have = new Set(existing.map((c) => c.slug));
  const pos = new Map<number, number>();
  const withPos = chapters.map((c) => {
    const grade = c.grade ?? 10;
    pos.set(grade, (pos.get(grade) ?? 0) + 1);
    return { slug: c.slug, name: c.name, grade, position: pos.get(grade)! };
  });
  const missing = withPos.filter((c) => !have.has(c.slug));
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

// ---------------------------------------------------------------- chuyen chuong

export const moveInputSchema = z.intersection(selectionSchema, z.object({ toChapterId: z.string().uuid() }));

/**
 * Chuyen cau hoi sang chuong khac. Chuyen de di theo: neu chuong dich da co chuyen de cung ten + cung loai
 * thi gop vao do, chua co thi chuyen nguyen chuyen de (hoac tao moi khi chi chuyen mot phan).
 * Bai da lam khong bi anh huong (da chup lai noi dung luc lam).
 */
export async function moveQuestions(ctx: Ctx, input: unknown) {
  const d = moveInputSchema.parse(input);
  const T = schema.topics;
  return ctx.db.transaction(async (tx) => {
    const [target] = await tx.select().from(schema.chapters).where(eq(schema.chapters.id, d.toChapterId));
    if (!target) throw badRequest("Không tìm thấy chương đích");
    const where = selectionWhere(d);
    if (!where) throw badRequest("Cần chọn câu hoặc đặt bộ lọc trước khi chuyển");
    const rows = await tx.select({ id: q.id, chapterId: q.chapterId, topicId: q.topicId }).from(q).where(where);
    const moving = rows.filter((r) => r.chapterId !== d.toChapterId);
    if (moving.length === 0) return { moved: 0, topicsMoved: 0, topicsMerged: 0 };

    let topicsMoved = 0, topicsMerged = 0;
    const [{ pos } = { pos: 0 }] = await tx.select({ pos: max(T.position) }).from(T).where(eq(T.chapterId, d.toChapterId)) as { pos: number | null }[];
    let nextPos = (pos ?? 0) + 1;
    const ids0 = [...new Set(moving.map((r) => r.topicId).filter((x): x is string => !!x))];
    const srcTopics = ids0.length ? await tx.select().from(T).where(inArray(T.id, ids0)).orderBy(asc(T.position)) : [];
    const srcTopicIds = srcTopics.map((t) => t.id);
    const dest = new Map<string, string>();
    for (const src of srcTopics) {
      const tid = src.id;
      if (src.chapterId === d.toChapterId) continue;
      const [same] = await tx.select().from(T).where(and(eq(T.chapterId, d.toChapterId), eq(T.kind, src.kind), eq(T.title, src.title)));
      const movingHere = moving.filter((r) => r.topicId === tid).length;
      const [{ n } = { n: 0 }] = await tx.select({ n: count() }).from(q).where(eq(q.topicId, tid));
      if (same) { dest.set(tid, same.id); topicsMerged++; }
      else if (movingHere === n) {
        await tx.update(T).set({ chapterId: d.toChapterId, position: nextPos++ }).where(eq(T.id, tid));
        dest.set(tid, tid); topicsMoved++;
      } else {
        const [created] = await tx.insert(T).values({ chapterId: d.toChapterId, kind: src.kind, title: src.title, position: nextPos++ }).returning();
        dest.set(tid, created!.id); topicsMoved++;
      }
    }
    const byDest = new Map<string | null, string[]>();
    for (const r of moving) {
      const k = r.topicId ? dest.get(r.topicId) ?? r.topicId : null;
      byDest.set(k, [...(byDest.get(k) ?? []), r.id]);
    }
    for (const [topicId, ids] of byDest) {
      await tx.update(q).set({ chapterId: d.toChapterId, topicId, updatedAt: ctx.now() }).where(inArray(q.id, ids));
    }
    // chuyen de nguon da trong (va chua co bai luyen nao gan vao) thi xoa
    const emptied = srcTopicIds.filter((t) => dest.get(t) !== t);
    if (emptied.length) await tx.execute(sql`
      delete from ${T} t where t.id::text in (${sql.join(emptied.map((x) => sql`${x}`), sql`, `)})
        and not exists (select 1 from ${q} where ${q.topicId} = t.id)
        and not exists (select 1 from ${schema.attempts} where ${schema.attempts.topicId} = t.id)`);
    return { moved: moving.length, topicsMoved, topicsMerged };
  });
}
