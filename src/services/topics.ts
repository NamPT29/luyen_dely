import { and, asc, eq, inArray, isNotNull, max, sql } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import { badRequest, notFound } from "@/lib/http";
import { parseTopicDocx, type WordParseResult } from "@/lib/import/word";
import type { Ctx } from "./context";
import { latestGraded } from "./attempts";

const Q = schema.questions;
const T = schema.topics;

// ---------------------------------------------------------------- anh

export async function getImage(ctx: Ctx, id: string) {
  if (!z.string().uuid().safeParse(id).success) throw notFound();
  const [img] = await ctx.db.select({ mime: schema.images.mime, data: schema.images.data }).from(schema.images).where(eq(schema.images.id, id));
  if (!img) throw notFound();
  return { mime: img.mime, data: Buffer.from(img.data) }; // PGlite tra Uint8Array
}

// ---------------------------------------------------------------- nhap Word

/** Anh da dung lam de cua cau nao trong chuyen de nao (de bao trung khi nhap lai). */
async function existingByHash(ctx: Ctx, hashes: string[]) {
  if (hashes.length === 0) return new Map<string, { questionId: string; topicTitle: string | null }>();
  const rows = await ctx.db.select({ sha: schema.images.sha256, questionId: Q.id, topicTitle: T.title })
    .from(schema.images)
    .innerJoin(Q, sql`${Q.content}->>'image' = ${schema.images.id}::text`)
    .leftJoin(T, eq(Q.topicId, T.id))
    .where(inArray(schema.images.sha256, hashes));
  return new Map(rows.map((r) => [r.sha, { questionId: r.questionId, topicTitle: r.topicTitle }]));
}

export interface TopicImportPreview {
  topics: { title: string; existing: boolean; questions: { number: number; answer: string; image: string; explanation: string; duplicate: boolean }[] }[];
  warnings: WordParseResult["warnings"];
  skippedNotes: number;
  total: number;
  duplicates: number;
}

/** Xem truoc: khong ghi DB. Anh tra ve dang data URL de admin soat. */
export const TOPIC_KINDS = ["qualitative", "quantitative"] as const;
export type TopicKind = (typeof TOPIC_KINDS)[number];

export async function previewTopicImport(ctx: Ctx, buf: Buffer, chapterId: string, kind: TopicKind = "quantitative"): Promise<TopicImportPreview> {
  const parsed = await parseTopicDocx(buf);
  const dup = await existingByHash(ctx, parsed.topics.flatMap((t) => t.questions.map((q) => q.image.sha256)));
  const have = new Set((await ctx.db.select({ title: T.title }).from(T).where(and(eq(T.chapterId, chapterId), eq(T.kind, kind)))).map((t) => t.title));
  const topics = parsed.topics.map((t) => ({
    title: t.title, existing: have.has(t.title),
    questions: t.questions.map((q) => ({
      number: q.number, answer: "ABCD"[q.answer]!, explanation: q.explanation, duplicate: dup.has(q.image.sha256),
      image: `data:${q.image.mime};base64,${q.image.data.toString("base64")}`,
    })),
  }));
  const all = topics.flatMap((t) => t.questions);
  return { topics, warnings: parsed.warnings, skippedNotes: parsed.skippedNotes, total: all.length, duplicates: all.filter((q) => q.duplicate).length };
}

export const topicImportOptions = z.object({
  chapterId: z.string().uuid(),
  level: z.coerce.number().int().min(1).max(4).default(2),
  kind: z.enum(TOPIC_KINDS).default("quantitative"),
});

/** Nhap that. Cau co anh de da co trong ngan hang thi bo qua (nhap lai file khong bi trung). */
export async function commitTopicImport(ctx: Ctx, buf: Buffer, input: unknown) {
  const opts = topicImportOptions.parse(input);
  const [chapter] = await ctx.db.select().from(schema.chapters).where(eq(schema.chapters.id, opts.chapterId));
  if (!chapter) throw badRequest("Không tìm thấy chương");
  const parsed = await parseTopicDocx(buf);
  if (parsed.topics.length === 0) throw badRequest("Không tìm thấy câu hỏi nào trong file");

  return ctx.db.transaction(async (tx) => {
    const dup = await existingByHash({ ...ctx, db: tx as unknown as Ctx["db"] }, parsed.topics.flatMap((t) => t.questions.map((q) => q.image.sha256)));
    let inserted = 0, duplicates = 0, topicsCreated = 0;
    const [{ pos } = { pos: 0 }] = await tx.select({ pos: max(T.position) }).from(T).where(eq(T.chapterId, opts.chapterId)) as { pos: number | null }[];
    let nextPos = (pos ?? 0) + 1;

    for (const t of parsed.topics) {
      let [topic] = await tx.select().from(T).where(and(eq(T.chapterId, opts.chapterId), eq(T.kind, opts.kind), eq(T.title, t.title)));
      if (!topic) {
        [topic] = await tx.insert(T).values({ chapterId: opts.chapterId, kind: opts.kind, title: t.title, position: nextPos++ }).returning();
        topicsCreated++;
      }
      for (const q of t.questions) {
        if (dup.has(q.image.sha256)) { duplicates++; continue; }
        await tx.insert(schema.images).values({ sha256: q.image.sha256, mime: q.image.mime, data: q.image.data }).onConflictDoNothing();
        const [img] = await tx.select({ id: schema.images.id }).from(schema.images).where(eq(schema.images.sha256, q.image.sha256));
        await tx.insert(Q).values({
          chapterId: opts.chapterId, topicId: topic!.id, topicPosition: q.number, type: "mcq", level: opts.level,
          content: { type: "mcq", statement: "", image: img!.id, options: ["", "", "", ""] },
          answerKey: { type: "mcq", correct: q.answer },
          explanation: q.explanation || null,
        });
        dup.set(q.image.sha256, { questionId: "", topicTitle: t.title }); // anh trung trong cung file
        inserted++;
      }
    }
    return { inserted, duplicates, topicsCreated, warnings: parsed.warnings.length };
  });
}

// ---------------------------------------------------------------- chuyen de cho hoc sinh

export async function listTopics(ctx: Ctx, chapterId?: string) {
  return ctx.db.select({
    id: T.id, chapterId: T.chapterId, kind: T.kind, title: T.title, position: T.position,
    // ghi ro ten bang: Drizzle bo tien to bang cua cot bang chinh, "id" se bi hieu nham la questions.id
    questionCount: sql<number>`(select count(*)::int from ${Q} where ${Q.topicId} = "topics"."id" and ${Q.active})`,
  }).from(T).where(chapterId ? eq(T.chapterId, chapterId) : undefined).orderBy(asc(T.chapterId), asc(T.position));
}

/** Trang chuong: cac chuyen de + tien do cua hoc sinh + bai dang lam do. Khong chua dap an. */
export async function chapterOverview(ctx: Ctx, userId: string, chapterId: string) {
  const [chapter] = await ctx.db.select().from(schema.chapters).where(eq(schema.chapters.id, chapterId));
  if (!chapter) throw notFound("Không tìm thấy chương");
  const topics = (await listTopics(ctx, chapterId)).filter((t) => t.questionCount > 0);
  const qs = await ctx.db.select({ id: Q.id, topicId: Q.topicId }).from(Q)
    .where(and(eq(Q.chapterId, chapterId), eq(Q.active, true), isNotNull(Q.topicId)));
  const topicOf = new Map(qs.map((q) => [q.id, q.topicId!]));
  const graded = (await latestGraded(ctx, userId)).filter((g) => topicOf.has(g.questionId));
  const open = await ctx.db.select({ id: schema.attempts.id, topicId: schema.attempts.topicId }).from(schema.attempts)
    .where(and(eq(schema.attempts.userId, userId), eq(schema.attempts.status, "in_progress"), isNotNull(schema.attempts.topicId)));
  const looseCount = (await ctx.db.select({ n: sql<number>`count(*)::int` }).from(Q)
    .where(and(eq(Q.chapterId, chapterId), eq(Q.active, true))))[0]?.n ?? 0;
  return {
    chapter: { id: chapter.id, name: chapter.name },
    totalQuestions: looseCount,
    topics: topics.map((t) => {
      const mine = graded.filter((g) => topicOf.get(g.questionId) === t.id);
      return {
        id: t.id, kind: t.kind, title: t.title, total: t.questionCount, done: mine.length,
        correctCount: mine.filter((g) => g.item.result!.status === "correct").length,
        inProgressId: open.find((o) => o.topicId === t.id)?.id ?? null,
      };
    }),
  };
}
export type ChapterOverview = Awaited<ReturnType<typeof chapterOverview>>;
