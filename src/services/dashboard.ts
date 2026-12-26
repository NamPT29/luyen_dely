import { and, count, eq, inArray, ne } from "drizzle-orm";
import { notExamQuestion } from "./filters";
import { schema } from "@/db";
import type { Ctx } from "./context";
import { latestGraded, SAVE_GRACE_MS, submitAttempt } from "./attempts";

const A = schema.attempts;
const Q = schema.questions;

const to10 = (score: number | null, max: number | null) => (score == null || !max ? null : Math.round((score / max) * 100) / 10);

/** So lieu trang chu hoc sinh. Khong chua dap an. */
export async function studentDashboard(ctx: Ctx, userId: string) {
  // nop cac bai thi da het gio cua chinh hoc sinh truoc khi thong ke
  const open = await ctx.db.select().from(A).where(and(eq(A.userId, userId), eq(A.status, "in_progress")));
  const now = ctx.now().getTime();
  for (const a of open) {
    if (a.mode === "exam" && a.deadlineAt && now >= a.deadlineAt.getTime() + SAVE_GRACE_MS) await submitAttempt(ctx, userId, a.id);
  }

  const [chapters, perChapter, graded, attempts, exams] = await Promise.all([
    ctx.db.select().from(schema.chapters).orderBy(schema.chapters.grade, schema.chapters.position),
    ctx.db.select({ chapterId: Q.chapterId, n: count() }).from(Q).where(and(eq(Q.active, true), notExamQuestion)).groupBy(Q.chapterId),
    latestGraded(ctx, userId),
    ctx.db.select({
      id: A.id, mode: A.mode, status: A.status, examId: A.examId, startedAt: A.startedAt, deadlineAt: A.deadlineAt,
      score: A.score, maxScore: A.maxScore, chapterId: A.chapterId, topicId: A.topicId,
    }).from(A).where(eq(A.userId, userId)),
    ctx.db.select({ id: schema.exams.id, title: schema.exams.title, durationMinutes: schema.exams.durationMinutes, createdAt: schema.exams.createdAt })
      .from(schema.exams).where(eq(schema.exams.published, true)),
  ]);

  const qChapter = graded.length === 0 ? [] : await ctx.db.select({ id: Q.id, chapterId: Q.chapterId }).from(Q).where(inArray(Q.id, graded.map((g) => g.questionId)));
  const chapterOf = new Map(qChapter.map((q) => [q.id, q.chapterId]));
  const examQ = exams.length === 0 ? [] : await ctx.db.select({ examId: schema.examQuestions.examId, n: count() })
    .from(schema.examQuestions).where(inArray(schema.examQuestions.examId, exams.map((e) => e.id))).groupBy(schema.examQuestions.examId);
  const examCount = new Map(examQ.map((e) => [e.examId, e.n]));
  const activeCount = new Map(perChapter.map((p) => [p.chapterId, p.n]));

  const submitted = attempts.filter((a) => a.status === "submitted");
  const examScores = submitted.filter((a) => a.mode === "exam").map((a) => to10(a.score, a.maxScore)).filter((x): x is number => x != null);
  const examTitle = new Map(exams.map((e) => [e.id, e.title]));
  const openTopicIds = attempts.filter((a) => a.status === "in_progress" && a.topicId).map((a) => a.topicId!);
  const topicRows = openTopicIds.length ? await ctx.db.select({ id: schema.topics.id, title: schema.topics.title }).from(schema.topics).where(inArray(schema.topics.id, openTopicIds)) : [];
  const topicTitle = new Map(topicRows.map((t) => [t.id, t.title]));
  const topicCounts = await ctx.db.select({ chapterId: schema.topics.chapterId, n: count() }).from(schema.topics).where(ne(schema.topics.kind, "exam")).groupBy(schema.topics.chapterId);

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
        id: e.id, title: e.title, durationMinutes: e.durationMinutes, questionCount: examCount.get(e.id) ?? 0,
        attempts: mine.filter((a) => a.status === "submitted").length,
        best10: best.length ? Math.max(...best) : null,
        inProgressId: mine.find((a) => a.status === "in_progress")?.id ?? null,
      };
    }),
  };
}

export type StudentDashboard = Awaited<ReturnType<typeof studentDashboard>>;
