import { beforeEach, describe, expect, it } from "vitest";
import {
  checkPracticeItem, finalizeExpiredAttempts, getAttemptView, listAttempts, saveAnswer, startExam, startPractice,
  submitAttempt, wrongNotebook, type AttemptView,
} from "@/services/attempts";
import { createManualExam, createMatrixExam, setExamPublished } from "@/services/exams";
import { addQ, mcq, num, SECRET_EXPL, testCtx, tf } from "./helpers";

type T = Awaited<ReturnType<typeof testCtx>>;
let t: T;
let q: { mcq: string; tf: string; num: string };

const KEY_MARKERS = ["answerKey", "keySnapshot", "explanation", SECRET_EXPL, "987.654", '"correct"'];
const assertNoLeak = (v: unknown) => {
  const s = JSON.stringify(v);
  for (const m of KEY_MARKERS) expect(s, `lộ "${m}"`).not.toContain(m);
  expect(s).not.toContain('"reveal"');
};

async function makeExam(durationMinutes = 30) {
  const id = await createManualExam(t.ctx, { title: "Đề 1", durationMinutes, questionIds: [q.mcq, q.tf, q.num] });
  await setExamPublished(t.ctx, id, true);
  return id;
}
const ans = (v: AttemptView, qid: string) => v.items.find((i) => i.questionId === qid)!;

beforeEach(async () => {
  t = await testCtx();
  const ch = t.chapters[1]!.id;
  q = {
    mcq: await addQ(t.ctx, ch, mcq(), { type: "mcq", correct: 1 }),
    tf: await addQ(t.ctx, ch, tf(), { type: "tf", answers: [true, false, true, false] }, 2),
    num: await addQ(t.ctx, ch, num(), { type: "numeric", answer: 987.654, tolerance: { kind: "abs", value: 0.5 } }, 3),
  };
});

describe("thi thử: không lộ đáp án trước khi nộp", () => {
  it("view khi bắt đầu, sau khi lưu, và sau khi tải lại đều không có đáp án/lời giải", async () => {
    const examId = await makeExam();
    const v = await startExam(t.ctx, t.studentId, examId);
    assertNoLeak(v);
    expect(v.score).toBeNull();
    expect(v.items).toHaveLength(3);

    const saved = await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 1 });
    assertNoLeak(saved);
    assertNoLeak(await getAttemptView(t.ctx, t.studentId, v.id));
    assertNoLeak(await listAttempts(t.ctx, t.studentId));
    assertNoLeak(await wrongNotebook(t.ctx, t.studentId));
  });

  it("không được dùng 'kiểm tra' của luyện tập trên đề thi", async () => {
    const v = await startExam(t.ctx, t.studentId, await makeExam());
    await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 0 });
    await expect(checkPracticeItem(t.ctx, t.studentId, v.id, q.mcq)).rejects.toMatchObject({ status: 403 });
  });

  it("sau khi nộp mới có đáp án, lời giải và điểm", async () => {
    const v = await startExam(t.ctx, t.studentId, await makeExam());
    await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 1 });
    await saveAnswer(t.ctx, t.studentId, v.id, q.tf, { type: "tf", answers: [true, false, true, true] });
    await saveAnswer(t.ctx, t.studentId, v.id, q.num, { type: "numeric", value: "987,7" });
    const done = await submitAttempt(t.ctx, t.studentId, v.id);
    expect(done.status).toBe("submitted");
    expect(done.score).toBeCloseTo(0.25 + 0.5 + 0.25, 6);
    expect(done.maxScore).toBeCloseTo(1.5, 6);
    expect(ans(done, q.mcq).reveal).toMatchObject({ answerKey: { correct: 1 }, explanation: SECRET_EXPL, result: { status: "correct" } });
    expect(ans(done, q.tf).reveal?.result.status).toBe("partial");
  });

  it("người khác không xem/lưu/nộp được bài của mình", async () => {
    const v = await startExam(t.ctx, t.studentId, await makeExam());
    await expect(getAttemptView(t.ctx, t.otherId, v.id)).rejects.toMatchObject({ status: 403 });
    await expect(saveAnswer(t.ctx, t.otherId, v.id, q.mcq, { type: "mcq", choice: 1 })).rejects.toMatchObject({ status: 403 });
    await expect(submitAttempt(t.ctx, t.otherId, v.id)).rejects.toMatchObject({ status: 403 });
  });

  it("đề chưa công bố thì không bắt đầu được", async () => {
    const id = await createManualExam(t.ctx, { title: "nháp", durationMinutes: 10, questionIds: [q.mcq] });
    await expect(startExam(t.ctx, t.studentId, id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("thi thử: lưu tiến độ & đồng hồ", () => {
  it("tải lại / bắt đầu lại trả về cùng bài với câu trả lời đã lưu và cùng hạn", async () => {
    const examId = await makeExam(30);
    const v1 = await startExam(t.ctx, t.studentId, examId);
    expect(new Date(v1.deadlineAt!).getTime() - new Date(v1.startedAt).getTime()).toBe(30 * 60_000);
    await saveAnswer(t.ctx, t.studentId, v1.id, q.mcq, { type: "mcq", choice: 3 });
    await saveAnswer(t.ctx, t.studentId, v1.id, q.mcq, { type: "mcq", choice: 2 }); // ghi đè
    t.advance(10 * 60_000);
    const v2 = await startExam(t.ctx, t.studentId, examId);
    expect(v2.id).toBe(v1.id);
    expect(v2.deadlineAt).toBe(v1.deadlineAt);
    expect(ans(v2, q.mcq).response).toEqual({ type: "mcq", choice: 2 });
  });

  it("hết giờ: tự nộp khi đọc lại, chấm theo những gì đã lưu", async () => {
    const v = await startExam(t.ctx, t.studentId, await makeExam(30));
    await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 1 });
    t.advance(30 * 60_000 + 6_000);
    const after = await getAttemptView(t.ctx, t.studentId, v.id);
    expect(after.status).toBe("submitted");
    expect(after.autoSubmitted).toBe(true);
    expect(after.score).toBeCloseTo(0.25, 6);
    expect(after.submittedAt).toBe(v.deadlineAt); // ghi đúng giờ hết hạn
  });

  it("hết giờ: lưu thêm bị từ chối và bài được nộp; trong thời gian ân hạn vẫn lưu được", async () => {
    const v = await startExam(t.ctx, t.studentId, await makeExam(30));
    t.advance(30 * 60_000 + 2_000); // trong 5s ân hạn
    await expect(saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 1 })).resolves.toMatchObject({ ok: true });
    t.advance(10_000);
    await expect(saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 0 })).rejects.toMatchObject({ status: 409, code: "expired" });
    const after = await getAttemptView(t.ctx, t.studentId, v.id);
    expect(after.status).toBe("submitted");
    expect(ans(after, q.mcq).response).toEqual({ type: "mcq", choice: 1 }); // câu trả lời muộn không ghi đè
  });

  it("job quét tự nộp các bài quá hạn", async () => {
    const examId = await makeExam(5);
    const v = await startExam(t.ctx, t.studentId, examId);
    expect(await finalizeExpiredAttempts(t.ctx)).toBe(0);
    t.advance(6 * 60_000);
    expect(await finalizeExpiredAttempts(t.ctx)).toBe(1);
    expect((await listAttempts(t.ctx, t.studentId))[0]).toMatchObject({ id: v.id, status: "submitted" });
  });

  it("nộp 2 lần: idempotent, điểm không đổi; nộp xong không lưu được nữa", async () => {
    const v = await startExam(t.ctx, t.studentId, await makeExam());
    await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 1 });
    const a = await submitAttempt(t.ctx, t.studentId, v.id);
    t.advance(60_000);
    const b = await submitAttempt(t.ctx, t.studentId, v.id);
    expect(b.score).toBe(a.score);
    expect(b.submittedAt).toBe(a.submittedAt);
    await expect(saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 0 })).rejects.toMatchObject({ status: 409 });
  });

  it("nộp rồi có thể làm lại đề: bài mới độc lập", async () => {
    const examId = await makeExam();
    const v1 = await startExam(t.ctx, t.studentId, examId);
    await submitAttempt(t.ctx, t.studentId, v1.id);
    const v2 = await startExam(t.ctx, t.studentId, examId);
    expect(v2.id).not.toBe(v1.id);
    expect(v2.status).toBe("in_progress");
  });

  it("từ chối câu trả lời sai dạng hoặc câu không thuộc bài", async () => {
    const v = await startExam(t.ctx, t.studentId, await makeExam());
    await expect(saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "numeric", value: "1" })).rejects.toMatchObject({ status: 400 });
    await expect(saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 9 })).rejects.toBeTruthy();
    await expect(saveAnswer(t.ctx, t.studentId, v.id, "00000000-0000-4000-8000-000000000000", { type: "mcq", choice: 1 })).rejects.toMatchObject({ status: 404 });
  });

  it("sửa/ẩn câu hỏi sau khi bắt đầu không làm lệch bài đang làm", async () => {
    const v = await startExam(t.ctx, t.studentId, await makeExam());
    const { updateQuestion, setQuestionActive } = await import("@/services/questions");
    await updateQuestion(t.ctx, q.mcq, { chapterId: t.chapters[1]!.id, level: 1, content: mcq("Đã sửa"), answerKey: { type: "mcq", correct: 0 }, explanation: "mới" });
    await setQuestionActive(t.ctx, q.tf, false);
    await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 1 });
    const done = await submitAttempt(t.ctx, t.studentId, v.id);
    expect(ans(done, q.mcq).content).toMatchObject({ statement: "Câu?" });
    expect(ans(done, q.mcq).reveal?.result.status).toBe("correct"); // chấm theo đáp án lúc bắt đầu
    expect(done.items).toHaveLength(3);
  });
});

describe("luyện theo chương", () => {
  it("chỉ lộ đáp án của câu đã bấm kiểm tra; câu khác vẫn kín", async () => {
    const v = await startPractice(t.ctx, t.studentId, { chapterId: t.chapters[1]!.id, count: 10 });
    expect(v.items).toHaveLength(3);
    assertNoLeak(v);

    await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 0 });
    assertNoLeak(await getAttemptView(t.ctx, t.studentId, v.id)); // đã trả lời nhưng chưa kiểm tra

    const checked = await checkPracticeItem(t.ctx, t.studentId, v.id, q.mcq);
    expect(checked.reveal).toMatchObject({ answerKey: { correct: 1 }, explanation: SECRET_EXPL, result: { status: "wrong" } });
    expect(checked.locked).toBe(true);

    const view = await getAttemptView(t.ctx, t.studentId, v.id);
    expect(ans(view, q.mcq).reveal).toBeDefined();
    expect(ans(view, q.tf).reveal).toBeUndefined();
    expect(ans(view, q.num).reveal).toBeUndefined();
    expect(JSON.stringify(ans(view, q.tf))).not.toContain(SECRET_EXPL);
    expect(view.score).toBeNull(); // chưa nộp
  });

  it("phải trả lời trước khi kiểm tra; câu đã kiểm tra bị khoá, không đổi đáp án để 'gian'", async () => {
    const v = await startPractice(t.ctx, t.studentId, { chapterId: t.chapters[1]!.id });
    await expect(checkPracticeItem(t.ctx, t.studentId, v.id, q.mcq)).rejects.toMatchObject({ status: 400 });
    await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 0 });
    await checkPracticeItem(t.ctx, t.studentId, v.id, q.mcq);
    await expect(saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 1 })).rejects.toMatchObject({ code: "locked" });
    const again = await checkPracticeItem(t.ctx, t.studentId, v.id, q.mcq); // idempotent
    expect(again.reveal?.result.status).toBe("wrong");
  });

  it("lọc theo mức độ; câu bị ẩn không được chọn; chương trống báo lỗi", async () => {
    const ch = t.chapters[1]!.id;
    const v = await startPractice(t.ctx, t.studentId, { chapterId: ch, levels: [2, 3] });
    expect(v.items.map((i) => i.questionId).sort()).toEqual([q.tf, q.num].sort());
    const { setQuestionActive } = await import("@/services/questions");
    await setQuestionActive(t.ctx, q.tf, false);
    // chỉ còn câu mức 2 đã bị ẩn -> không có gì để chọn
    await expect(startPractice(t.ctx, t.studentId, { chapterId: ch, levels: [2] })).rejects.toMatchObject({ status: 400 });
    const v3 = await startPractice(t.ctx, t.studentId, { chapterId: ch });
    expect(v3.items.map((i) => i.questionId)).not.toContain(q.tf);
  });

  it("chương không có câu hỏi -> 400", async () => {
    await expect(startPractice(t.ctx, t.studentId, { chapterId: t.chapters[5]!.id })).rejects.toMatchObject({ status: 400 });
  });
});

describe("lịch sử & sổ câu sai", () => {
  it("câu làm sai/thiếu điểm vào sổ; làm đúng lần sau thì ra khỏi sổ", async () => {
    const examId = await makeExam();
    const v = await startExam(t.ctx, t.studentId, examId);
    await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 0 }); // sai
    await saveAnswer(t.ctx, t.studentId, v.id, q.tf, { type: "tf", answers: [true, false, true, false] }); // đúng
    // câu số bỏ trống
    await submitAttempt(t.ctx, t.studentId, v.id);

    const book = await wrongNotebook(t.ctx, t.studentId);
    expect(book.map((b) => b.questionId).sort()).toEqual([q.mcq, q.num].sort());
    expect(book.find((b) => b.questionId === q.mcq)).toMatchObject({ explanation: SECRET_EXPL, response: { choice: 0 } });
    expect(await wrongNotebook(t.ctx, t.otherId)).toEqual([]); // sổ riêng từng người

    // luyện lại chỉ các câu sai, rồi làm đúng
    t.advance(60_000);
    const p = await startPractice(t.ctx, t.studentId, { onlyWrong: true });
    expect(p.items.map((i) => i.questionId).sort()).toEqual([q.mcq, q.num].sort());
    await saveAnswer(t.ctx, t.studentId, p.id, q.mcq, { type: "mcq", choice: 1 });
    await checkPracticeItem(t.ctx, t.studentId, p.id, q.mcq);
    const after = await wrongNotebook(t.ctx, t.studentId);
    expect(after.map((b) => b.questionId)).toEqual([q.num]);
  });

  it("bài luyện chưa trả lời không vào sổ câu sai; bài đang làm không lộ điểm trong lịch sử", async () => {
    const p = await startPractice(t.ctx, t.studentId, { chapterId: t.chapters[1]!.id });
    await submitAttempt(t.ctx, t.studentId, p.id);
    expect(await wrongNotebook(t.ctx, t.studentId)).toEqual([]);
    const e = await startExam(t.ctx, t.studentId, await makeExam());
    const hist = await listAttempts(t.ctx, t.studentId);
    expect(hist.find((h) => h.id === e.id)).toMatchObject({ status: "in_progress", score: null, maxScore: null });
  });
});

describe("đề theo ma trận / thủ công", () => {
  it("ma trận chọn đủ số câu, không trùng; thiếu câu báo lỗi và không tạo đề", async () => {
    const ch = t.chapters[1]!.id;
    const id = await createMatrixExam(t.ctx, { title: "MT", durationMinutes: 15, matrix: [{ chapterId: ch, type: "mcq", count: 1 }, { chapterId: ch, count: 2 }] });
    await setExamPublished(t.ctx, id, true);
    const v = await startExam(t.ctx, t.studentId, id);
    expect(new Set(v.items.map((i) => i.questionId)).size).toBe(3);
    await expect(createMatrixExam(t.ctx, { title: "x", durationMinutes: 5, matrix: [{ chapterId: ch, level: 4, count: 1 }] })).rejects.toMatchObject({ status: 400 });
  });

  it("ma trận không chọn chương thì lấy từ mọi chương, đủ theo dạng; danh sách đề có số câu", async () => {
    const other = t.chapters[4]!.id;
    const extra = await addQ(t.ctx, other, mcq("chương khác"), { type: "mcq", correct: 0 });
    const id = await createMatrixExam(t.ctx, { title: "Mọi chương", durationMinutes: 50, matrix: [{ type: "mcq", count: 2 }, { type: "numeric", count: 1 }] });
    const { listExams } = await import("@/services/exams");
    const [e] = await listExams(t.ctx, { publishedOnly: false });
    expect(e).toMatchObject({ id, questionCount: 3 });
    await setExamPublished(t.ctx, id, true);
    const v = await startExam(t.ctx, t.studentId, id);
    expect(v.items.map((i) => i.questionId).sort()).toEqual([q.mcq, extra, q.num].sort());
  });

  it("đề thủ công từ chối câu trùng / bị ẩn / không tồn tại", async () => {
    const { setQuestionActive } = await import("@/services/questions");
    await expect(createManualExam(t.ctx, { title: "x", durationMinutes: 5, questionIds: [q.mcq, q.mcq] })).rejects.toMatchObject({ status: 400 });
    await setQuestionActive(t.ctx, q.tf, false);
    await expect(createManualExam(t.ctx, { title: "x", durationMinutes: 5, questionIds: [q.tf] })).rejects.toMatchObject({ status: 400 });
    await expect(createManualExam(t.ctx, { title: "x", durationMinutes: 5, questionIds: ["00000000-0000-4000-8000-000000000000"] })).rejects.toMatchObject({ status: 400 });
  });

  it("đề có cấu hình điểm riêng; đổi cấu hình mặc định không ảnh hưởng bài đã bắt đầu", async () => {
    const scoring = { points: { mcq: 1, tf: 2, numeric: 1 }, tfRatios: [0, 0.25, 0.5, 0.75, 1] };
    const id = await createManualExam(t.ctx, { title: "CH", durationMinutes: 10, scoring, questionIds: [q.mcq, q.tf] });
    await setExamPublished(t.ctx, id, true);
    const v = await startExam(t.ctx, t.studentId, id);
    const { setDefaultScoring } = await import("@/services/settings");
    await setDefaultScoring(t.ctx, { points: { mcq: 9, tf: 9, numeric: 9 }, tfRatios: [0, 0, 0, 0, 1] });
    await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 1 });
    await saveAnswer(t.ctx, t.studentId, v.id, q.tf, { type: "tf", answers: [true, false, true, true] }); // 3 ý đúng
    const done = await submitAttempt(t.ctx, t.studentId, v.id);
    expect(done.score).toBe(1 + 1.5);
    expect(done.maxScore).toBe(3);
  });
});

describe("dashboard học sinh", () => {
  it("thống kê, tiến độ chương, đề thi, bài đang làm; không chứa đáp án", async () => {
    const { studentDashboard } = await import("@/services/dashboard");
    const examId = await makeExam(30);
    const v = await startExam(t.ctx, t.studentId, examId);
    let d = await studentDashboard(t.ctx, t.studentId);
    assertNoLeak(d);
    expect(d.inProgress.map((x) => x.id)).toEqual([v.id]);
    expect(d.exams[0]).toMatchObject({ id: examId, questionCount: 3, attempts: 0, best10: null, inProgressId: v.id });
    expect(d.chapters.find((c) => c.id === t.chapters[1]!.id)).toMatchObject({ total: 3, done: 0 });

    await saveAnswer(t.ctx, t.studentId, v.id, q.mcq, { type: "mcq", choice: 1 }); // đúng 0,25
    await saveAnswer(t.ctx, t.studentId, v.id, q.tf, { type: "tf", answers: [false, true, false, true] }); // sai hết
    t.advance(31 * 60_000); // hết giờ: dashboard tự nộp
    d = await studentDashboard(t.ctx, t.studentId);
    expect(d.inProgress).toEqual([]);
    expect(d.exams[0]).toMatchObject({ attempts: 1, best10: 1.7, inProgressId: null }); // 0,25/1,5 -> 1,7/10
    expect(d.stats).toMatchObject({ attemptsDone: 1, questionsDone: 3, wrongCount: 2, correctRate: 33, avgExamScore10: 1.7 });
    expect(d.chapters.find((c) => c.id === t.chapters[1]!.id)).toMatchObject({ total: 3, done: 3, correctCount: 1 });

    const book = await wrongNotebook(t.ctx, t.studentId);
    expect(book[0]).toMatchObject({ chapterId: t.chapters[1]!.id, chapterName: t.chapters[1]!.name });
  });
});
