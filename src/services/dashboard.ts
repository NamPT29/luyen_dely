import { and, count, eq, inArray, ne, sql } from "drizzle-orm";
import { GRADES } from "@/db/chapters";
import { notExamQuestion } from "./filters";
import { schema } from "@/db";
import type { Ctx } from "./context";
import { latestGraded, SAVE_GRACE_MS, submitAttempt } from "./attempts";

const A = schema.attempts;
const Q = schema.questions;

const to10 = (score: number | null, max: number | null) => (score == null || !max ? null : Math.round((score / max) * 100) / 10);

/** So lieu trang chu hoc sinh. Khong chua dap an. */
export async function studentDashboard(ctx: Ctx, userId: string) {
  const [chapters, perChapter, graded, attempts, exams, examQ, topicCounts] = await Promise.all([
    ctx.db.select().from(schema.chapters).orderBy(schema.chapters.grade, schema.chapters.position),
    ctx.db.select({ chapterId: Q.chapterId, n: count() }).from(Q).where(and(eq(Q.active, true), notExamQuestion)).groupBy(Q.chapterId),
    latestGraded(ctx, userId),
    ctx.db.select({
      id: A.id, mode: A.mode, status: A.status, examId: A.examId, startedAt: A.startedAt, deadlineAt: A.deadlineAt,
      score: A.score, maxScore: A.maxScore, chapterId: A.chapterId, topicId: A.topicId,
    }).from(A).where(eq(A.userId, userId)),
    ctx.db.select({ id: schema.exams.id, title: schema.exams.title, durationMinutes: schema.exams.durationMinutes, createdAt: schema.exams.createdAt, grade: schema.exams.grade, term: schema.exams.term })
      .from(schema.exams).where(eq(schema.exams.published, true)),
    ctx.db.select({ examId: schema.examQuestions.examId, n: count() }).from(schema.examQuestions)
      .innerJoin(schema.exams, eq(schema.exams.id, schema.examQuestions.examId)).where(eq(schema.exams.published, true))
      .groupBy(schema.examQuestions.examId),
    ctx.db.select({ chapterId: schema.topics.chapterId, n: count() }).from(schema.topics).where(ne(schema.topics.kind, "exam")).groupBy(schema.topics.chapterId),
  ]);

  // bai thi het gio ma chua nop: nop truoc roi tinh lai (hiem khi xay ra, nen khong chan duong nhanh)
  const now = ctx.now().getTime();
  const expired = attempts.filter((a) => a.status === "in_progress" && a.mode === "exam" && a.deadlineAt && now >= a.deadlineAt.getTime() + SAVE_GRACE_MS);
  if (expired.length) {
    for (const a of expired) await submitAttempt(ctx, userId, a.id);
    return studentDashboard(ctx, userId);
  }

  const openTopicIds = attempts.filter((a) => a.status === "in_progress" && a.topicId).map((a) => a.topicId!);
  const [qChapter, topicRows] = await Promise.all([
    graded.length === 0 ? [] : ctx.db.select({ id: Q.id, chapterId: Q.chapterId }).from(Q).where(and(inArray(Q.id, graded.map((g) => g.questionId)), notExamQuestion)),
    openTopicIds.length ? ctx.db.select({ id: schema.topics.id, title: schema.topics.title }).from(schema.topics).where(inArray(schema.topics.id, openTopicIds)) : [],
  ]);
  const chapterOf = new Map(qChapter.map((q) => [q.id, q.chapterId]));
  const examCount = new Map(examQ.map((e) => [e.examId, e.n]));
  const activeCount = new Map(perChapter.map((p) => [p.chapterId, p.n]));

  const submitted = attempts.filter((a) => a.status === "submitted");
  const examScores = submitted.filter((a) => a.mode === "exam").map((a) => to10(a.score, a.maxScore)).filter((x): x is number => x != null);
  const examTitle = new Map(exams.map((e) => [e.id, e.title]));
  const topicTitle = new Map(topicRows.map((t) => [t.id, t.title]));

  return {
    stats: {
      attemptsDone: submitted.length,
      questionsDone: graded.length,
      correctRate: graded.length ? Math.round((graded.filter((g) => g.item.result!.status === "correct").length / graded.length) * 100) : null,
      avgExamScore10: examScores.length ? Math.round((examScores.reduce((s, x) => s + x, 0) / examScores.length) * 10) / 10 : null,
      wrongCount: graded.filter((g) => g.item.result!.status !== "correct").length,
    },
    inProgress: attempts.filter((a) => a.status === "in_progress")
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .map((a) => ({
        id: a.id, mode: a.mode, deadlineAt: a.deadlineAt?.toISOString() ?? null,
        title: a.examId ? (examTitle.get(a.examId) ?? "Đề thi")
          : a.topicId ? (topicTitle.get(a.topicId) ?? "Chuyên đề")
          : `Luyện ${chapters.find((c) => c.id === a.chapterId)?.name ?? "câu sai"}`,
      })),
    chapters: chapters.map((c) => {
      const mine = graded.filter((g) => chapterOf.get(g.questionId) === c.id);
      return {
        id: c.id, name: c.name, grade: c.grade, position: c.position,
        topics: topicCounts.find((t) => t.chapterId === c.id)?.n ?? 0,
        total: activeCount.get(c.id) ?? 0,
        done: mine.length,
        correctCount: mine.filter((g) => g.item.result!.status === "correct").length,
      };
    }),
    exams: exams.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map((e) => {
      const mine = attempts.filter((a) => a.examId === e.id);
      const best = mine.map((a) => to10(a.score, a.maxScore)).filter((x): x is number => x != null);
      return {
        id: e.id, title: e.title, durationMinutes: e.durationMinutes, questionCount: examCount.get(e.id) ?? 0, grade: e.grade, term: e.term,
        lastSubmittedId: mine.filter((a) => a.status === "submitted").sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0]?.id ?? null,
        last10: (() => { const l = mine.filter((a) => a.status === "submitted").sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0]; return l ? to10(l.score, l.maxScore) : null; })(),
        attempts: mine.filter((a) => a.status === "submitted").length,
        best10: best.length ? Math.max(...best) : null,
        inProgressId: mine.find((a) => a.status === "in_progress")?.id ?? null,
      };
    }),
  };
}

export type StudentDashboard = Awaited<ReturnType<typeof studentDashboard>>;

/** So chuong co cau, so chuyen de, so de da cong bo cua tung lop (cho thanh chon lop). */
export async function gradeCounts(ctx: Ctx) {
  const [qs, topics, exams] = await Promise.all([
    ctx.db.select({ grade: schema.chapters.grade, chapterId: Q.chapterId, n: count() }).from(Q)
      .innerJoin(schema.chapters, eq(schema.chapters.id, Q.chapterId))
      .where(and(eq(Q.active, true), notExamQuestion)).groupBy(schema.chapters.grade, Q.chapterId),
    ctx.db.select({ grade: schema.chapters.grade, n: count() }).from(schema.topics)
      .innerJoin(schema.chapters, eq(schema.chapters.id, schema.topics.chapterId))
      .where(and(ne(schema.topics.kind, "exam"), sql`exists (select 1 from questions q where q.topic_id = ${schema.topics.id} and q.active)`))
      .groupBy(schema.chapters.grade),
    ctx.db.select({ grade: schema.exams.grade, n: count() }).from(schema.exams).where(eq(schema.exams.published, true)).groupBy(schema.exams.grade),
  ]);
  return GRADES.map((grade) => ({
    grade,
    chapters: qs.filter((r) => r.grade === grade).length,
    questions: qs.filter((r) => r.grade === grade).reduce((s, r) => s + r.n, 0),
    topics: topics.find((r) => r.grade === grade)?.n ?? 0,
    exams: exams.find((r) => r.grade === grade)?.n ?? 0,
  }));
}
export type GradeCounts = Awaited<ReturnType<typeof gradeCounts>>;
