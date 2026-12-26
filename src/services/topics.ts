import { and, asc, eq, inArray, isNotNull, max, sql } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import { badRequest, notFound } from "@/lib/http";
import { imageKey, parseTopicDocx, textKey, type WordParseResult } from "@/lib/import/word";
import type { Ctx } from "./context";
import { upsertImages } from "./images";
import { latestGraded } from "./attempts";
import { notExamQuestion } from "./filters";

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

/**
 * Cau da co trong ngan hang (de bao trung khi nhap lai), theo dau van tay:
 * "img:<sha256>" cho de la anh chup, "txt:<hash noi dung>" cho de go chu.
 */
async function existingKeys(ctx: Ctx, parsed: WordParseResult) {
  const keys = new Set<string>();
  const qs = parsed.topics.flatMap((t) => t.questions);
  const hashes = qs.filter((q) => q.key.startsWith("img:")).map((q) => q.image!.sha256);
  if (hashes.length) {
    const rows = await ctx.db.select({ sha: schema.images.sha256 }).from(schema.images)
      .innerJoin(Q, sql`${Q.content}->>'image' = ${schema.images.id}::text and coalesce(${Q.content}->>'statement', '') = ''`)
      .where(inArray(schema.images.sha256, hashes));
    for (const r of rows) keys.add(imageKey(r.sha));
  }
  if (qs.some((q) => q.key.startsWith("txt:"))) {
    const rows = await ctx.db.select({ content: Q.content }).from(Q)
      .where(and(isNotNull(Q.topicId), sql`coalesce(${Q.content}->>'statement', '') <> ''`));
    for (const r of rows) if (r.content.type === "mcq") keys.add(textKey(r.content.statement, r.content.options));
  }
  return keys;
}

export interface TopicImportPreview {
  topics: { title: string; existing: boolean; questions: {
    number: number; answer: string; type: "mcq" | "tf" | "numeric"; statement: string; options: string[];
    /** data URL de admin soat, null neu de khong co hinh */
    image: string | null;
    explanation: string; duplicate: boolean;
  }[] }[];
  warnings: WordParseResult["warnings"];
  skippedNotes: number;
  total: number;
  duplicates: number;
}

/** Xem truoc: khong ghi DB. Anh tra ve dang data URL de admin soat. */
export const TOPIC_KINDS = ["qualitative", "quantitative"] as const;
export type TopicKind = (typeof TOPIC_KINDS)[number];
/** Nhom "De thi": cau cua de thi nhap tu Word, khong hien o trang luyen chuyen de. */
export const TREE_KINDS = [...TOPIC_KINDS, "exam"] as const;
export { notExamQuestion } from "./filters";

export async function previewTopicImport(ctx: Ctx, buf: Buffer, chapterId: string, kind: TopicKind = "quantitative"): Promise<TopicImportPreview> {
  const parsed = await parseTopicDocx(buf);
  const dup = await existingKeys(ctx, parsed);
  const have = new Set((await ctx.db.select({ title: T.title }).from(T).where(and(eq(T.chapterId, chapterId), eq(T.kind, kind)))).map((t) => t.title));
  const topics = parsed.topics.map((t) => ({
    title: t.title, existing: have.has(t.title),
    questions: t.questions.map((q) => ({
      number: q.number, statement: q.statement, options: q.options,
      answer: q.tf ? q.tf.map((v) => (v ? "Đ" : "S")).join("") : q.numeric ? `${String(q.numeric.answer).replace(".", ",")}${q.numeric.unit ? ` ${q.numeric.unit}` : ""}` : "ABCD"[q.answer]!,
      type: q.tf ? ("tf" as const) : q.numeric ? ("numeric" as const) : ("mcq" as const),
      explanation: q.explanation, duplicate: dup.has(q.key),
      image: q.image ? `data:${q.image.mime};base64,${q.image.data.toString("base64")}` : null,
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

/** Nhap that. Cau da co trong ngan hang (cung anh de / cung noi dung chu) thi bo qua: nhap lai file khong bi trung. */
export async function commitTopicImport(ctx: Ctx, buf: Buffer, input: unknown) {
  const opts = topicImportOptions.parse(input);
  const [chapter] = await ctx.db.select().from(schema.chapters).where(eq(schema.chapters.id, opts.chapterId));
  if (!chapter) throw badRequest("Không tìm thấy chương");
  const parsed = await parseTopicDocx(buf);
  if (parsed.topics.length === 0) throw badRequest("Không tìm thấy câu hỏi nào trong file");

  return ctx.db.transaction(async (tx) => {
    const dup = await existingKeys({ ...ctx, db: tx as unknown as Ctx["db"] }, parsed);
    let inserted = 0, duplicates = 0, topicsCreated = 0;
    const [{ pos } = { pos: 0 }] = await tx.select({ pos: max(T.position) }).from(T).where(eq(T.chapterId, opts.chapterId)) as { pos: number | null }[];
    let nextPos = (pos ?? 0) + 1;

    // Gop lenh ghi: CSDL o xa may chu nen moi luot goi ton thoi gian; file 250 cau van nhap kip.
    type Row = typeof Q.$inferInsert;
    const pending: { q: (typeof parsed.topics)[number]["questions"][number]; topicId: string }[] = [];
    for (const t of parsed.topics) {
      let [topic] = await tx.select().from(T).where(and(eq(T.chapterId, opts.chapterId), eq(T.kind, opts.kind), eq(T.title, t.title)));
      if (!topic) {
        [topic] = await tx.insert(T).values({ chapterId: opts.chapterId, kind: opts.kind, title: t.title, position: nextPos++ }).returning();
        topicsCreated++;
      }
      for (const q of t.questions) {
        if (dup.has(q.key)) { duplicates++; continue; }
        dup.add(q.key); // cau trung trong cung file
        pending.push({ q, topicId: topic!.id });
      }
    }

    const imageId = await upsertImages(tx as unknown as Ctx["db"], pending.flatMap((p) => (p.q.image ? [p.q.image] : [])));

    const rows: Row[] = pending.map(({ q, topicId }) => {
      const img = q.image ? { image: imageId.get(q.image.sha256)! } : {};
      return {
        chapterId: opts.chapterId, topicId, topicPosition: q.number, type: q.tf ? "tf" : q.numeric ? "numeric" : "mcq", level: opts.level,
        ...(q.tf
          ? { content: { type: "tf", statement: q.statement, ...img, statements: ["", "", "", ""] }, answerKey: { type: "tf", answers: q.tf } }
          : q.numeric
            ? {
              content: { type: "numeric", statement: q.statement, ...img, ...(q.numeric.unit ? { unit: q.numeric.unit } : {}) },
              answerKey: { type: "numeric", answer: q.numeric.answer, tolerance: q.numeric.tolerance },
            }
            : { content: { type: "mcq", statement: q.statement, ...img, options: q.options }, answerKey: { type: "mcq", correct: q.answer } }),
        explanation: q.explanation || null,
      } as Row;
    });
    for (let i = 0; i < rows.length; i += 200) await tx.insert(Q).values(rows.slice(i, i + 200));
    inserted = rows.length;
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
  const topics = (await listTopics(ctx, chapterId)).filter((t) => t.questionCount > 0 && t.kind !== "exam");
  const qs = await ctx.db.select({ id: Q.id, topicId: Q.topicId }).from(Q)
    .where(and(eq(Q.chapterId, chapterId), eq(Q.active, true), isNotNull(Q.topicId)));
  const topicOf = new Map(qs.map((q) => [q.id, q.topicId!]));
  const graded = (await latestGraded(ctx, userId)).filter((g) => topicOf.has(g.questionId));
  const open = await ctx.db.select({ id: schema.attempts.id, topicId: schema.attempts.topicId }).from(schema.attempts)
    .where(and(eq(schema.attempts.userId, userId), eq(schema.attempts.status, "in_progress"), isNotNull(schema.attempts.topicId)));
  const looseCount = (await ctx.db.select({ n: sql<number>`count(*)::int` }).from(Q)
    .where(and(eq(Q.chapterId, chapterId), eq(Q.active, true), notExamQuestion)))[0]?.n ?? 0;
  return {
    chapter: { id: chapter.id, name: chapter.name, grade: chapter.grade },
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

// ---------------------------------------------------------------- cay quan ly (admin)

/** Chuong -> dinh tinh / dinh luong -> chuyen de, kem so cau (ca cau dang an). */
export async function adminTree(ctx: Ctx) {
  const chapters = await ctx.db.select().from(schema.chapters).orderBy(asc(schema.chapters.grade), asc(schema.chapters.position));
  const topics = await ctx.db.select().from(T).orderBy(asc(T.position));
  const counts = await ctx.db.select({ chapterId: Q.chapterId, topicId: Q.topicId, n: sql<number>`count(*)::int` })
    .from(Q).groupBy(Q.chapterId, Q.topicId);
  const n = (pred: (c: (typeof counts)[number]) => boolean) => counts.filter(pred).reduce((s, c) => s + c.n, 0);
  return chapters.map((ch) => {
    const kinds = TREE_KINDS.map((kind) => {
      const ts = topics.filter((t) => t.chapterId === ch.id && t.kind === kind)
        .map((t) => ({ id: t.id, title: t.title, total: n((c) => c.topicId === t.id) }))
        .filter((t) => t.total > 0);
      return { kind, total: ts.reduce((s, t) => s + t.total, 0), topics: ts };
    }).filter((k) => k.kind !== "exam" || k.total > 0);
    return { id: ch.id, name: ch.name, grade: ch.grade, total: n((c) => c.chapterId === ch.id), loose: n((c) => c.chapterId === ch.id && !c.topicId), kinds };
  });
}
export type AdminTree = Awaited<ReturnType<typeof adminTree>>;
