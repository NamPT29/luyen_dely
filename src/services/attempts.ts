import { and, desc, eq, getTableColumns, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import { badRequest, conflict, forbidden, notFound } from "@/lib/http";
import { gradeResponse, maxScore } from "@/lib/grading";
import { responseSchema } from "@/lib/schemas";
import type { AnswerKey, GradeResult, PublicContent, Response, Scoring } from "@/lib/types";
import { shuffle, type Ctx } from "./context";
import { getDefaultScoring } from "./settings";
import { notExamQuestion } from "./filters";

const A = schema.attempts;
const I = schema.attemptItems;
const V = schema.questionVersions;

/** Cho phep luu cau tra loi tre toi da ngan nay sau han (do tre mang). */
export const SAVE_GRACE_MS = 5_000;

type Tx = Parameters<Parameters<Ctx["db"]["transaction"]>[0]>[0];
type AttemptRow = typeof A.$inferSelect;
/** Dong bai lam kem noi dung/dap an cua dung phien ban cau hoi luc bat dau lam. */
type ItemRow = typeof I.$inferSelect & { contentSnapshot: PublicContent; keySnapshot: AnswerKey; explanationSnapshot: string | null };
const ITEM_COLS = { ...getTableColumns(I), contentSnapshot: V.content, keySnapshot: V.answerKey, explanationSnapshot: V.explanation };
const VERSION_JOIN = and(eq(V.questionId, I.questionId), eq(V.version, I.version));
/** Doc dong bai lam (luon qua ham nay de co noi dung cua phien ban da chot). */
const selectItems = (db: Ctx["db"] | Tx) => db.select(ITEM_COLS).from(I).innerJoin(V, VERSION_JOIN);

// ---------------------------------------------------------------- view (DTO)

export interface ItemView {
  questionId: string;
  position: number;
  /** So cau theo tai lieu goc (luyen chuyen de), vd "Cau 12". */
  displayNumber?: number;
  content: PublicContent;
  response: Response | null;
  /** true: khong con sua duoc cau tra loi. */
  locked: boolean;
  /** CHI co khi duoc phep xem dap an (xem canReveal). */
  reveal?: { result: GradeResult; answerKey: AnswerKey; explanation: string | null };
}

export interface AttemptView {
  id: string;
  mode: "practice" | "exam";
  status: "in_progress" | "submitted";
  examId: string | null;
  chapterId: string | null;
  topicId: string | null;
  examTitle: string | null;
  chapterName: string | null;
  topicTitle: string | null;
  startedAt: string;
  deadlineAt: string | null;
  serverNow: string;
  submittedAt: string | null;
  autoSubmitted: boolean;
  /** Chi co sau khi nop. */
  score: number | null;
  maxScore: number | null;
  items: ItemView[];
}

/**
 * QUY TAC DUY NHAT quyet dinh khi nao hoc sinh duoc thay dap an:
 *  - bai da nop -> thay het;
 *  - luyen tap: cau da bam "kiem tra" -> thay cau do;
 *  - con lai (dac biet: de thi dang lam) -> KHONG BAO GIO.
 */
export function canReveal(attempt: Pick<AttemptRow, "status" | "mode">, item: Pick<ItemRow, "checkedAt">): boolean {
  if (attempt.status === "submitted") return true;
  return attempt.mode === "practice" && item.checkedAt != null;
}

export function toItemView(attempt: Pick<AttemptRow, "status" | "mode">, it: ItemRow): ItemView {
  const view: ItemView = {
    questionId: it.questionId,
    position: it.position,
    content: it.contentSnapshot,
    response: it.response ?? null,
    locked: attempt.status === "submitted" || it.checkedAt != null,
  };
  if (canReveal(attempt, it)) {
    view.reveal = {
      result: it.result ?? gradeResponse(it.keySnapshot, it.response, { points: { mcq: 0, tf: 0, numeric: 0 }, tfRatios: [0, 0, 0, 0, 0] }),
      answerKey: it.keySnapshot,
      explanation: it.explanationSnapshot ?? null,
    };
  }
  return view;
}

async function buildView(ctx: Ctx, attempt: AttemptRow, items: ItemRow[]): Promise<AttemptView> {
  let examTitle: string | null = null;
  let chapterName: string | null = null;
  if (attempt.examId) {
    const [e] = await ctx.db.select({ title: schema.exams.title }).from(schema.exams).where(eq(schema.exams.id, attempt.examId));
    examTitle = e?.title ?? null;
  }
  let topicTitle: string | null = null;
  let numbers = new Map<string, number>();
  if (attempt.topicId) {
    const [t] = await ctx.db.select({ title: schema.topics.title }).from(schema.topics).where(eq(schema.topics.id, attempt.topicId));
    topicTitle = t?.title ?? null;
    const qs = items.length ? await ctx.db.select({ id: schema.questions.id, n: schema.questions.topicPosition }).from(schema.questions)
      .where(inArray(schema.questions.id, items.map((i) => i.questionId))) : [];
    numbers = new Map(qs.filter((q) => q.n != null).map((q) => [q.id, q.n!]));
  }
  if (attempt.chapterId) {
    const [c] = await ctx.db.select({ name: schema.chapters.name }).from(schema.chapters).where(eq(schema.chapters.id, attempt.chapterId));
    chapterName = c?.name ?? null;
  }
  const submitted = attempt.status === "submitted";
  return {
    id: attempt.id, mode: attempt.mode, status: attempt.status,
    examId: attempt.examId, chapterId: attempt.chapterId, topicId: attempt.topicId, examTitle, chapterName, topicTitle,
    startedAt: attempt.startedAt.toISOString(),
    deadlineAt: attempt.deadlineAt?.toISOString() ?? null,
    serverNow: ctx.now().toISOString(),
    submittedAt: attempt.submittedAt?.toISOString() ?? null,
    autoSubmitted: attempt.autoSubmitted,
    score: submitted ? attempt.score : null,
    maxScore: submitted ? attempt.maxScore : null,
    items: items.sort((a, b) => a.position - b.position).map((it) => {
      const v = toItemView(attempt, it);
      const n = numbers.get(it.questionId);
      return n == null ? v : { ...v, displayNumber: n };
    }),
  };
}

// ---------------------------------------------------------------- start

/** Chot phien ban hien tai cua cac cau (luu noi dung 1 lan / phien ban) roi gan vao bai lam. */
async function snapshotItems(ctx: Ctx, tx: Tx, attemptId: string, questionIds: string[]) {
  const qs = await tx.select().from(schema.questions).where(inArray(schema.questions.id, questionIds));
  const byId = new Map(qs.map((x) => [x.id, x]));
  await tx.insert(V).values(qs.map((x) => ({ questionId: x.id, version: x.version, content: x.content, answerKey: x.answerKey, explanation: x.explanation })))
    .onConflictDoNothing();
  await tx.insert(I).values(questionIds.map((id, position) => ({ attemptId, questionId: id, position, version: byId.get(id)!.version })));
}

export const practiceSchema = z.object({
  chapterId: z.string().uuid().optional(),
  /** Luyen ca chuyen de: lay het cau, dung thu tu tai lieu. */
  topicId: z.string().uuid().optional(),
  levels: z.array(z.number().int().min(1).max(4)).max(4).optional(),
  count: z.number().int().min(1).max(50).default(10),
  /** Chi lay cac cau trong so cau sai cua chinh hoc sinh. */
  onlyWrong: z.boolean().optional(),
});

/** Luot luyen tap bo do qua lau ma chua tra loi cau nao: xoa cho gon. */
export const STALE_PRACTICE_DAYS = 7;
export async function purgeStalePractice(ctx: Ctx, userId?: string) {
  const cutoff = new Date(ctx.now().getTime() - STALE_PRACTICE_DAYS * 86_400_000);
  const rows = await ctx.db.delete(A).where(and(
    eq(A.mode, "practice"), eq(A.status, "in_progress"), lte(A.startedAt, cutoff),
    userId ? eq(A.userId, userId) : undefined,
    sql`not exists (select 1 from ${I} where ${I.attemptId} = ${A.id} and (${I.response} is not null or ${I.checkedAt} is not null))`,
  )).returning({ id: A.id });
  return rows.length;
}

export async function startPractice(ctx: Ctx, userId: string, input: unknown): Promise<AttemptView> {
  const d = practiceSchema.parse(input);
  await purgeStalePractice(ctx, userId);
  if (d.topicId) return startTopicPractice(ctx, userId, d.topicId);
  if (!d.chapterId && !d.onlyWrong) throw badRequest("Cần chọn chương");
  const conds = [
    eq(schema.questions.active, true),
    d.chapterId ? eq(schema.questions.chapterId, d.chapterId) : undefined,
    d.levels?.length ? inArray(schema.questions.level, d.levels) : undefined,
    d.onlyWrong ? undefined : notExamQuestion, // cau de thi chi lam trong de
  ].filter((c) => c !== undefined);
  let pool = (await ctx.db.select({ id: schema.questions.id }).from(schema.questions).where(and(...conds))).map((r) => r.id);
  if (d.onlyWrong) {
    const wrong = new Set((await wrongNotebookIds(ctx, userId)));
    pool = pool.filter((id) => wrong.has(id));
  }
  if (pool.length === 0) throw badRequest("Không có câu hỏi phù hợp");
  const picked = shuffle(pool, ctx.rng).slice(0, d.count);
  const scoring = await getDefaultScoring(ctx);

  const id = await ctx.db.transaction(async (tx) => {
    const [a] = await tx.insert(A).values({
      userId, mode: "practice", chapterId: d.chapterId ?? null, scoring, startedAt: ctx.now(),
    }).returning({ id: A.id });
    await snapshotItems(ctx, tx, a!.id, picked);
    return a!.id;
  });
  return getAttemptView(ctx, userId, id);
}

/** Luyen chuyen de: neu dang co luot do thi tiep tuc, khong tao luot moi. */
async function startTopicPractice(ctx: Ctx, userId: string, topicId: string): Promise<AttemptView> {
  const [topic] = await ctx.db.select().from(schema.topics).where(eq(schema.topics.id, topicId));
  if (!topic) throw notFound("Không tìm thấy chuyên đề");
  const [open] = await ctx.db.select({ id: A.id }).from(A)
    .where(and(eq(A.userId, userId), eq(A.topicId, topicId), eq(A.status, "in_progress")));
  if (open) return getAttemptView(ctx, userId, open.id);
  const ids = (await ctx.db.select({ id: schema.questions.id }).from(schema.questions)
    .where(and(eq(schema.questions.topicId, topicId), eq(schema.questions.active, true)))
    .orderBy(schema.questions.topicPosition, schema.questions.createdAt).limit(300)).map((r) => r.id);
  if (ids.length === 0) throw badRequest("Chuyên đề chưa có câu hỏi");
  const scoring = await getDefaultScoring(ctx);
  const id = await ctx.db.transaction(async (tx) => {
    const [a] = await tx.insert(A).values({
      userId, mode: "practice", chapterId: topic.chapterId, topicId, scoring, startedAt: ctx.now(),
    }).returning({ id: A.id });
    await snapshotItems(ctx, tx, a!.id, ids);
    return a!.id;
  });
  return getAttemptView(ctx, userId, id);
}

/** Bat dau (hoac tiep tuc) bai thi thu. Moi nguoi chi co 1 bai dang lam cho moi de. */
export async function startExam(ctx: Ctx, userId: string, examId: string): Promise<AttemptView> {
  const [exam] = await ctx.db.select().from(schema.exams).where(eq(schema.exams.id, examId));
  if (!exam || !exam.published) throw notFound("Không tìm thấy đề thi");

  const [open] = await ctx.db.select().from(A).where(and(eq(A.userId, userId), eq(A.examId, examId), eq(A.status, "in_progress")));
  if (open) return getAttemptView(ctx, userId, open.id); // tu nop neu da het gio

  const eqs = await ctx.db.select({ questionId: schema.examQuestions.questionId }).from(schema.examQuestions)
    .where(eq(schema.examQuestions.examId, examId)).orderBy(schema.examQuestions.position);
  const scoring = exam.scoring ?? (await getDefaultScoring(ctx));
  const now = ctx.now();
  try {
    const id = await ctx.db.transaction(async (tx) => {
      const [a] = await tx.insert(A).values({
        userId, mode: "exam", examId, scoring, startedAt: now,
        deadlineAt: new Date(now.getTime() + exam.durationMinutes * 60_000),
      }).returning({ id: A.id });
      await snapshotItems(ctx, tx, a!.id, eqs.map((e) => e.questionId));
      return a!.id;
    });
    return getAttemptView(ctx, userId, id);
  } catch (e) {
    // hai yeu cau bat dau dong thoi: chi muc unique cho phep 1 bai mo
    if (/attempts_one_open_exam_uq|unique/i.test(String(e)) || (e as { code?: string }).code === "23505") {
      const [again] = await ctx.db.select().from(A).where(and(eq(A.userId, userId), eq(A.examId, examId), eq(A.status, "in_progress")));
      if (again) return getAttemptView(ctx, userId, again.id);
    }
    throw e;
  }
}

// ---------------------------------------------------------------- read / save / check / submit

async function loadOwned(ctx: Ctx, userId: string, id: string): Promise<AttemptRow> {
  const [a] = await ctx.db.select().from(A).where(eq(A.id, id));
  if (!a) throw notFound("Không tìm thấy bài làm");
  if (a.userId !== userId) throw forbidden(); // khong xem duoc bai nguoi khac
  return a;
}

const isExpired = (a: AttemptRow, now: Date, graceMs = 0) =>
  a.mode === "exam" && a.status === "in_progress" && a.deadlineAt != null && now.getTime() >= a.deadlineAt.getTime() + graceMs;

export async function getAttemptView(ctx: Ctx, userId: string, id: string): Promise<AttemptView> {
  let a = await loadOwned(ctx, userId, id);
  if (isExpired(a, ctx.now(), SAVE_GRACE_MS)) {
    await submitAttempt(ctx, userId, id); // het gio -> tu nop
    a = await loadOwned(ctx, userId, id);
  }
  const items = await selectItems(ctx.db).where(eq(I.attemptId, id));
  return buildView(ctx, a, items);
}

/** Lock hang bai lam trong transaction de luu/nop khong de len nhau. */
async function lockAttempt(tx: Tx, id: string): Promise<AttemptRow> {
  const [a] = await tx.select().from(A).where(eq(A.id, id)).for("update");
  if (!a) throw notFound("Không tìm thấy bài làm");
  return a;
}

/** Tu dong luu cau tra loi. Khong tra dap an. */
export async function saveAnswer(ctx: Ctx, userId: string, attemptId: string, questionId: string, input: unknown) {
  const response = responseSchema.parse(input) as Response;
  const expired = await ctx.db.transaction(async (tx) => {
    const a = await lockAttempt(tx, attemptId);
    if (a.userId !== userId) throw forbidden();
    if (a.status === "submitted") throw conflict("Bài đã nộp", "submitted");
    if (isExpired(a, ctx.now(), SAVE_GRACE_MS)) return true;
    const [it] = await selectItems(tx).where(and(eq(I.attemptId, attemptId), eq(I.questionId, questionId)));
    if (!it) throw notFound("Câu hỏi không thuộc bài làm");
    if (it.checkedAt) throw conflict("Câu này đã được kiểm tra", "locked");
    if (it.keySnapshot.type !== response.type) throw badRequest("Dạng câu trả lời không khớp");
    await tx.update(I).set({ response, answeredAt: ctx.now() }).where(and(eq(I.attemptId, attemptId), eq(I.questionId, questionId)));
    return false;
  });
  if (expired) {
    await submitAttempt(ctx, userId, attemptId);
    throw conflict("Đã hết giờ, bài đã được nộp", "expired");
  }
  return { ok: true as const, savedAt: ctx.now().toISOString() };
}

/** Luyen tap: cham ngay 1 cau va tra dap an + loi giai cua CHINH cau do. */
export async function checkPracticeItem(ctx: Ctx, userId: string, attemptId: string, questionId: string): Promise<ItemView> {
  const view = await ctx.db.transaction(async (tx) => {
    const a = await lockAttempt(tx, attemptId);
    if (a.userId !== userId) throw forbidden();
    if (a.mode !== "practice") throw forbidden("Đề thi thử không xem đáp án trước khi nộp");
    if (a.status === "submitted") throw conflict("Bài đã nộp", "submitted");
    const [it] = await selectItems(tx).where(and(eq(I.attemptId, attemptId), eq(I.questionId, questionId)));
    if (!it) throw notFound("Câu hỏi không thuộc bài làm");
    if (!it.response) throw badRequest("Hãy trả lời trước khi kiểm tra");
    const result = it.checkedAt && it.result ? it.result : gradeResponse(it.keySnapshot, it.response, a.scoring);
    const checkedAt = it.checkedAt ?? ctx.now();
    await tx.update(I).set({ result, checkedAt }).where(and(eq(I.attemptId, attemptId), eq(I.questionId, questionId)));
    return toItemView(a, { ...it, result, checkedAt });
  });
  return view;
}

/** Nop bai (thu cong hoac tu dong khi het gio). Idempotent. */
export async function submitAttempt(ctx: Ctx, userId: string, attemptId: string): Promise<AttemptView> {
  await ctx.db.transaction(async (tx) => {
    const a = await lockAttempt(tx, attemptId);
    if (a.userId !== userId) throw forbidden();
    if (a.status === "submitted") return;
    await finalize(ctx, tx, a);
  });
  return getAttemptViewNoExpire(ctx, userId, attemptId);
}

async function getAttemptViewNoExpire(ctx: Ctx, userId: string, id: string) {
  const a = await loadOwned(ctx, userId, id);
  const items = await selectItems(ctx.db).where(eq(I.attemptId, id));
  return buildView(ctx, a, items);
}

async function finalize(ctx: Ctx, tx: Tx, a: AttemptRow) {
  const items = await selectItems(tx).where(eq(I.attemptId, a.id));
  const now = ctx.now();
  const late = a.deadlineAt != null && now.getTime() >= a.deadlineAt.getTime();
  let total = 0;
  for (const it of items) {
    // luyen tap: cau chua tra loi khong tinh la sai (khong vao so cau sai)
    if (a.mode === "practice" && !it.checkedAt && !it.response) continue;
    const result = it.result ?? gradeResponse(it.keySnapshot, it.response, a.scoring);
    total += result.earned;
    if (!it.result) await tx.update(I).set({ result }).where(and(eq(I.attemptId, a.id), eq(I.questionId, it.questionId)));
  }
  const max = maxScore(items.map((i) => i.keySnapshot.type), a.scoring);
  await tx.update(A).set({
    status: "submitted",
    // nop muon sau han: ghi nhan dung gio het han
    submittedAt: late && a.deadlineAt ? a.deadlineAt : now,
    autoSubmitted: late,
    score: Math.round(total * 1e6) / 1e6,
    maxScore: max,
  }).where(eq(A.id, a.id));
}

/** Quet cac bai thi da qua han (goi tu cron). Tra ve so bai da nop. */
export async function finalizeExpiredAttempts(ctx: Ctx): Promise<number> {
  const cutoff = new Date(ctx.now().getTime() - SAVE_GRACE_MS);
  const rows = await ctx.db.select({ id: A.id, userId: A.userId }).from(A)
    .where(and(eq(A.status, "in_progress"), eq(A.mode, "exam"), isNotNull(A.deadlineAt), lte(A.deadlineAt, cutoff)));
  for (const r of rows) await submitAttempt(ctx, r.userId, r.id);
  return rows.length;
}

// ---------------------------------------------------------------- history & wrong notebook

export async function listAttempts(ctx: Ctx, userId: string, limit = 50) {
  const rows = await ctx.db.select({
    id: A.id, mode: A.mode, status: A.status, startedAt: A.startedAt, submittedAt: A.submittedAt,
    deadlineAt: A.deadlineAt, autoSubmitted: A.autoSubmitted,
    score: A.score, maxScore: A.maxScore, examTitle: schema.exams.title, chapterName: schema.chapters.name, topicTitle: schema.topics.title,
    questionCount: sql<number>`(select count(*)::int from ${I} where ${I.attemptId} = "attempts"."id")`,
  }).from(A).leftJoin(schema.exams, eq(A.examId, schema.exams.id))
    .leftJoin(schema.chapters, eq(A.chapterId, schema.chapters.id))
    .leftJoin(schema.topics, eq(A.topicId, schema.topics.id))
    .where(eq(A.userId, userId)).orderBy(desc(A.startedAt)).limit(Math.min(limit, 200));
  // diem chi hien sau khi nop
  return rows.map((r) => (r.status === "submitted" ? r : { ...r, score: null, maxScore: null }));
}

interface WrongRow { questionId: string; item: ItemRow; at: Date }

/** Lan lam gan nhat cua moi cau (da cham) cua hoc sinh; cau con sai/thieu diem thi nam trong so. */
export async function latestGraded(ctx: Ctx, userId: string): Promise<WrongRow[]> {
  const rows = await ctx.db.select({ item: ITEM_COLS, submittedAt: A.submittedAt }).from(I)
    .innerJoin(V, VERSION_JOIN).innerJoin(A, eq(I.attemptId, A.id))
    .where(and(eq(A.userId, userId), isNotNull(I.result), sql`(${A.status} = 'submitted' or ${I.checkedAt} is not null)`));
  const latest = new Map<string, WrongRow>();
  for (const r of rows) {
    const at = r.item.checkedAt ?? r.submittedAt ?? new Date(0);
    const cur = latest.get(r.item.questionId);
    if (!cur || at > cur.at) latest.set(r.item.questionId, { questionId: r.item.questionId, item: r.item, at });
  }
  return [...latest.values()];
}

async function wrongNotebookIds(ctx: Ctx, userId: string) {
  return (await latestGraded(ctx, userId)).filter((r) => r.item.result!.status !== "correct").map((r) => r.questionId);
}

/** So cau sai: da lam xong nen duoc phep xem dap an + loi giai. */
export async function wrongNotebook(ctx: Ctx, userId: string) {
  const wrong = (await latestGraded(ctx, userId)).filter((r) => r.item.result!.status !== "correct")
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  const meta = wrong.length === 0 ? [] : await ctx.db.select({
    id: schema.questions.id, level: schema.questions.level, chapterId: schema.chapters.id, chapterName: schema.chapters.name,
  }).from(schema.questions).innerJoin(schema.chapters, eq(schema.questions.chapterId, schema.chapters.id))
    .where(inArray(schema.questions.id, wrong.map((w) => w.questionId)));
  const byId = new Map(meta.map((m) => [m.id, m]));
  return wrong.map((r) => ({
    questionId: r.questionId,
    chapterId: byId.get(r.questionId)?.chapterId ?? null,
    chapterName: byId.get(r.questionId)?.chapterName ?? null,
    level: byId.get(r.questionId)?.level ?? null,
    content: r.item.contentSnapshot,
    response: r.item.response,
    result: r.item.result!,
    answerKey: r.item.keySnapshot,
    explanation: r.item.explanationSnapshot,
    lastAttemptAt: r.at.toISOString(),
  }));
}
