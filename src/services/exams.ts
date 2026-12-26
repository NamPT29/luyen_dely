import { and, eq, inArray, desc, sql } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import { badRequest, notFound } from "@/lib/http";
import { scoringSchema } from "@/lib/schemas";
import type { Scoring } from "@/lib/types";
import { TERM_KEYS, type Term } from "@/lib/terms";
import { shuffle, type Ctx } from "./context";

const baseExam = {
  title: z.string().trim().min(1).max(200),
  durationMinutes: z.number().int().min(1).max(600),
  scoring: scoringSchema.nullable().optional(),
  grade: z.number().int().min(10).max(12).nullable().optional(),
  term: z.enum(TERM_KEYS).nullable().optional(),
};
type ExamMeta = { title: string; durationMinutes: number; scoring?: Scoring | null; grade?: number | null; term?: Term | null };

export const manualExamSchema = z.object({
  ...baseExam,
  questionIds: z.array(z.string().uuid()).min(1).max(200),
});

export const matrixExamSchema = z.object({
  ...baseExam,
  matrix: z.array(z.object({
    /** Bo trong = lay tu moi chuong. */
    chapterId: z.string().uuid().optional(),
    level: z.number().int().min(1).max(4).optional(),
    type: z.enum(["mcq", "tf", "numeric"]).optional(),
    count: z.number().int().min(1).max(100),
  })).min(1).max(50),
});

async function insertExam(ctx: Ctx, meta: ExamMeta, questionIds: string[], createdBy: string | null) {
  return ctx.db.transaction(async (tx) => {
    const [exam] = await tx.insert(schema.exams).values({
      title: meta.title, durationMinutes: meta.durationMinutes, scoring: meta.scoring ?? null, createdBy,
      grade: meta.grade ?? null, term: meta.term ?? null,
    }).returning({ id: schema.exams.id });
    await tx.insert(schema.examQuestions).values(questionIds.map((questionId, i) => ({ examId: exam!.id, questionId, position: i })));
    return exam!.id;
  });
}

export async function createManualExam(ctx: Ctx, input: unknown, createdBy: string | null = null) {
  const d = manualExamSchema.parse(input);
  if (new Set(d.questionIds).size !== d.questionIds.length) throw badRequest("Có câu hỏi bị trùng trong đề");
  const found = await ctx.db.select({ id: schema.questions.id, active: schema.questions.active })
    .from(schema.questions).where(inArray(schema.questions.id, d.questionIds));
  const byId = new Map(found.map((f) => [f.id, f.active]));
  const missing = d.questionIds.filter((id) => !byId.has(id));
  if (missing.length) throw badRequest(`Không tìm thấy câu hỏi: ${missing.join(", ")}`);
  const hidden = d.questionIds.filter((id) => byId.get(id) === false);
  if (hidden.length) throw badRequest(`Câu hỏi đang bị ẩn: ${hidden.join(", ")}`);
  return insertExam(ctx, d as ExamMeta, d.questionIds, createdBy);
}

/** Tao de theo ma tran chuong x muc do x dang. Thieu cau -> bao loi ro rang, khong tao de thieu. */
export async function createMatrixExam(ctx: Ctx, input: unknown, createdBy: string | null = null) {
  const d = matrixExamSchema.parse(input);
  const chosen: string[] = [];
  const used = new Set<string>();
  for (const [i, cell] of d.matrix.entries()) {
    const conds = [
      cell.chapterId ? eq(schema.questions.chapterId, cell.chapterId) : undefined,
      eq(schema.questions.active, true),
      cell.level ? eq(schema.questions.level, cell.level) : undefined,
      cell.type ? eq(schema.questions.type, cell.type) : undefined,
    ].filter((c) => c !== undefined);
    const pool = (await ctx.db.select({ id: schema.questions.id }).from(schema.questions).where(and(...conds)))
      .map((r) => r.id).filter((id) => !used.has(id));
    if (pool.length < cell.count) {
      throw badRequest(`Dòng ${i + 1} của ma trận cần ${cell.count} câu nhưng chỉ còn ${pool.length} câu phù hợp`);
    }
    for (const id of shuffle(pool, ctx.rng).slice(0, cell.count)) { used.add(id); chosen.push(id); }
  }
  return insertExam(ctx, d as ExamMeta, chosen, createdBy);
}

export async function setExamPublished(ctx: Ctx, id: string, published: boolean) {
  return updateExam(ctx, id, { published });
}

export const examPatchSchema = z.object({
  published: z.boolean().optional(),
  grade: baseExam.grade,
  term: baseExam.term,
}).refine((v) => Object.keys(v).length > 0, "Không có gì để sửa");

/** Cong bo / go, doi lop va ki thi (de xep vao muc Luyen de). */
export async function updateExam(ctx: Ctx, id: string, input: unknown) {
  const d = examPatchSchema.parse(input);
  const rows = await ctx.db.update(schema.exams).set(d).where(eq(schema.exams.id, id)).returning({ id: schema.exams.id });
  if (rows.length === 0) throw notFound("Không tìm thấy đề");
}

export async function listExams(ctx: Ctx, opts: { publishedOnly: boolean }) {
  const rows = await ctx.db.select({
    id: schema.exams.id, title: schema.exams.title, durationMinutes: schema.exams.durationMinutes,
    published: schema.exams.published, createdAt: schema.exams.createdAt, grade: schema.exams.grade, term: schema.exams.term,
    questionCount: sql<number>`(select count(*)::int from ${schema.examQuestions} where ${schema.examQuestions.examId} = "exams"."id")`,
  }).from(schema.exams).where(opts.publishedOnly ? eq(schema.exams.published, true) : undefined).orderBy(desc(schema.exams.createdAt));
  return rows;
}
