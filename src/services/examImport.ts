import { and, eq, inArray, max, sql } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import { badRequest } from "@/lib/http";
import { parseExamDocx, type ExamParseResult, type ParsedExamQuestion } from "@/lib/import/exam";
import { detectTerm } from "@/lib/terms";
import type { Ctx } from "./context";
import { upsertImages } from "./images";

const Q = schema.questions;
const T = schema.topics;

export const examImportOptions = z.object({
  chapterId: z.string().uuid(),
  level: z.coerce.number().int().min(1).max(4).default(2),
  durationMinutes: z.coerce.number().int().min(5).max(300).default(50),
  published: z.preprocess((v) => v === true || v === "true" || v === "on" || v === "1", z.boolean()).default(true),
});

/** Ten de hien cho hoc sinh: "Vat li 11 – De giua hoc ki 1 – So 01". */
const fullTitle = (grade: number, title: string) => `Vật lí ${grade} – ${title}`;

const answerText = (q: ParsedExamQuestion) =>
  q.answer.type === "mcq" ? "ABCD"[q.answer.correct]!
    : q.answer.type === "tf" ? q.answer.answers.map((v) => (v ? "Đ" : "S")).join("")
      : q.answerText;

async function chapterOf(ctx: Ctx, chapterId: string) {
  const [chapter] = await ctx.db.select().from(schema.chapters).where(eq(schema.chapters.id, chapterId));
  if (!chapter) throw badRequest("Không tìm thấy chương");
  return chapter;
}

/** Cau da co (cung anh de, cung dang) -> dung lai thay vi tao cau moi. */
async function existingByImage(db: Ctx["db"], parsed: ExamParseResult) {
  const shas = parsed.exams.flatMap((e) => e.questions.map((q) => q.image.sha256));
  const map = new Map<string, string>();
  if (!shas.length) return map;
  const rows = await db.select({ id: Q.id, type: Q.type, sha: schema.images.sha256 }).from(Q)
    .innerJoin(schema.images, sql`${Q.content}->>'image' = ${schema.images.id}::text and coalesce(${Q.content}->>'statement', '') = ''`)
    .where(inArray(schema.images.sha256, shas));
  for (const r of rows) map.set(`${r.sha}:${r.type}`, r.id);
  return map;
}

export interface ExamImportPreview {
  exams: {
    title: string; existing: boolean;
    counts: { mcq: number; tf: number; numeric: number };
    /** dap an de admin soat: Phan I dang chuoi chu cai, Phan II/III tung cau */
    answers: { mcq: string; tf: string[]; numeric: string[] };
    reused: number;
  }[];
  warnings: ExamParseResult["warnings"];
  total: number;
}

/** Xem truoc: khong ghi DB, khong gui anh (file nhieu de co the vai chuc MB anh). */
export async function previewExamImport(ctx: Ctx, buf: Buffer, chapterId: string): Promise<ExamImportPreview> {
  const chapter = await chapterOf(ctx, chapterId);
  const parsed = await parseExamDocx(buf);
  const titles = parsed.exams.map((e) => fullTitle(chapter.grade, e.title));
  const have = new Set(titles.length ? (await ctx.db.select({ title: schema.exams.title }).from(schema.exams).where(inArray(schema.exams.title, titles))).map((r) => r.title) : []);
  const reuse = await existingByImage(ctx.db, parsed);
  const exams = parsed.exams.map((e) => {
    const of = (p: ParsedExamQuestion["part"]) => e.questions.filter((q) => q.part === p);
    return {
      title: fullTitle(chapter.grade, e.title), existing: have.has(fullTitle(chapter.grade, e.title)),
      counts: { mcq: of("mcq").length, tf: of("tf").length, numeric: of("numeric").length },
      answers: { mcq: of("mcq").map(answerText).join(""), tf: of("tf").map(answerText), numeric: of("numeric").map(answerText) },
      reused: e.questions.filter((q) => reuse.has(`${q.image.sha256}:${q.answer.type}`)).length,
    };
  });
  return { exams, warnings: parsed.warnings, total: exams.reduce((s, e) => s + e.counts.mcq + e.counts.tf + e.counts.numeric, 0) };
}

/**
 * Nhap that: moi de -> mot nhom cau "De thi" trong chuong + mot de thi (giu thu tu Phan I, II, III).
 * De trung ten da co thi bo qua, nen nhap lai file khong tao de trung.
 */
export async function commitExamImport(ctx: Ctx, buf: Buffer, input: unknown, createdBy: string | null = null) {
  const opts = examImportOptions.parse(input);
  const chapter = await chapterOf(ctx, opts.chapterId);
  const parsed = await parseExamDocx(buf);
  if (parsed.exams.length === 0) throw badRequest("Không tìm thấy đề nào trong file");

  return ctx.db.transaction(async (tx) => {
    const db = tx as unknown as Ctx["db"];
    const titles = parsed.exams.map((e) => fullTitle(chapter.grade, e.title));
    const have = new Set((await tx.select({ title: schema.exams.title }).from(schema.exams).where(inArray(schema.exams.title, titles))).map((r) => r.title));
    const todo = parsed.exams.filter((e) => !have.has(fullTitle(chapter.grade, e.title)));
    const reuse = await existingByImage(db, parsed);
    const imageId = await upsertImages(db, todo.flatMap((e) => e.questions.filter((q) => !reuse.has(`${q.image.sha256}:${q.answer.type}`)).map((q) => q.image)));
    const [{ pos } = { pos: 0 }] = await tx.select({ pos: max(T.position) }).from(T).where(eq(T.chapterId, opts.chapterId)) as { pos: number | null }[];
    let nextPos = (pos ?? 0) + 1;
    let questionsInserted = 0, questionsReused = 0;

    for (const e of todo) {
      let [topic] = await tx.select().from(T).where(and(eq(T.chapterId, opts.chapterId), eq(T.kind, "exam"), eq(T.title, e.title)));
      topic ??= (await tx.insert(T).values({ chapterId: opts.chapterId, kind: "exam", title: e.title, position: nextPos++ }).returning())[0];
      const ids: string[] = [];
      const fresh: { at: number; q: ParsedExamQuestion }[] = [];
      e.questions.forEach((q, i) => {
        const old = reuse.get(`${q.image.sha256}:${q.answer.type}`);
        if (old && !ids.includes(old)) { ids.push(old); questionsReused++; } else { ids.push(""); fresh.push({ at: i, q }); }
      });
      if (fresh.length) {
        const rows = fresh.map(({ at, q }) => {
          const image = imageId.get(q.image.sha256)!;
          const base = { chapterId: opts.chapterId, topicId: topic!.id, topicPosition: at + 1, level: opts.level, explanation: q.explanation || null };
          const a = q.answer;
          if (a.type === "mcq") return { ...base, type: "mcq" as const, content: { type: "mcq" as const, statement: "", image, options: ["", "", "", ""] }, answerKey: { type: "mcq" as const, correct: a.correct } };
          if (a.type === "tf") return { ...base, type: "tf" as const, content: { type: "tf" as const, statement: "", image, statements: ["", "", "", ""] }, answerKey: { type: "tf" as const, answers: a.answers } };
          return {
            ...base, type: "numeric" as const,
            content: { type: "numeric" as const, statement: "", image, ...(a.unit ? { unit: a.unit } : {}) },
            answerKey: { type: "numeric" as const, answer: a.answer, tolerance: a.tolerance },
          };
        });
        const created = await tx.insert(Q).values(rows as (typeof Q.$inferInsert)[]).returning({ id: Q.id });
        created.forEach((c, k) => {
          const q = fresh[k]!.q;
          ids[fresh[k]!.at] = c.id;
          const key = `${q.image.sha256}:${q.answer.type}`;
          if (!reuse.has(key)) reuse.set(key, c.id); // de sau trong cung file trung cau -> dung lai
        });
        questionsInserted += created.length;
      }
      const [exam] = await tx.insert(schema.exams).values({
        title: fullTitle(chapter.grade, e.title), durationMinutes: opts.durationMinutes, published: opts.published, createdBy,
        grade: chapter.grade, term: detectTerm(e.title),
      }).returning({ id: schema.exams.id });
      await tx.insert(schema.examQuestions).values(ids.map((questionId, position) => ({ examId: exam!.id, questionId, position })));
    }
    return {
      examsCreated: todo.length,
      examsSkipped: parsed.exams.length - todo.length,
      questionsInserted, questionsReused,
      warnings: parsed.warnings.length,
    };
  });
}
