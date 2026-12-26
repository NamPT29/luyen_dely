import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { schema } from "@/db";
import { parseExamDocx, parseMcqAnswer, parseShortAnswer, parseTfAnswer } from "@/lib/import/exam";
import { withinTolerance } from "@/lib/grading";
import { saveAnswer, startExam, startPractice, submitAttempt } from "@/services/attempts";
import { commitExamImport, previewExamImport } from "@/services/examImport";
import { chapterOverview, adminTree } from "@/services/topics";
import { gradeCounts, studentDashboard } from "@/services/dashboard";
import { testCtx } from "./helpers";

const FIXTURE = readFileSync(path.resolve(__dirname, "fixtures/de-thi-mau.docx"));

describe("đọc đáp án đề thi", () => {
  it("đúng/sai dạng \"a) Đ; b) S; …\"; trả lời ngắn có tên đại lượng nhiều chữ", () => {
    expect(parseTfAnswer("a) Đ; b) Đ; c) S; d) Đ")).toEqual([true, true, false, true]);
    expect(parseTfAnswer("a) S; b) S; c) S; d) Đ;")).toEqual([false, false, false, true]);
    expect(parseShortAnswer("BC ≈ 0,75 m")).toMatchObject({ answer: 0.75, unit: "m" });
    expect(parseShortAnswer("ε = 2,25")).toMatchObject({ answer: 2.25, unit: "" });
    expect(parseShortAnswer("U = 10 V (xem ⚠)")).toMatchObject({ answer: 10, unit: "V" });
    expect(parseShortAnswer("|q| ≈ 2,0.10⁻⁸ C")).toMatchObject({ answer: 2, tolerance: { value: 0.05 }, unit: "×10⁻⁸ C" });
    expect(parseShortAnswer("C(−7,5 m; 0)")).toBeNull();
    // luy thua, cong thuc -> khong cham; don vi co mu van giu
    expect(parseShortAnswer("≈ 8.10¹⁵ phân tử")).toMatchObject({ answer: 8, tolerance: { value: 0.5 }, unit: "×10¹⁵ phân tử" });
    expect(parseShortAnswer("F = 8.10⁻¹⁵ N")).toMatchObject({ answer: 8, unit: "×10⁻¹⁵ N" });
    expect(parseShortAnswer("≈ 1,44.10²⁵")).toMatchObject({ answer: 1.44, unit: "×10²⁵" });
    expect(parseShortAnswer("n = 9.10²⁴ m⁻³")).toMatchObject({ answer: 9, unit: "×10²⁴ m⁻³" });
    expect(parseShortAnswer("p1 = 10⁵ Pa")).toBeNull();
    expect(parseShortAnswer("F ≈ 7,3.10⁻¹⁷ N, hướng xuống")).toBeNull();
    expect(parseShortAnswer("U_MN = 4,5.10⁹.Q")).toBeNull();
    expect(parseShortAnswer("F = 0,02 N, nằm ngang, ra xa phía nguồn")).toBeNull();
    expect(parseShortAnswer("0,138 T; F đi vào mặt hình")).toBeNull();
    expect(parseShortAnswer("S = π(0,2.10⁻³)²")).toBeNull();
    expect(parseShortAnswer("p = 2NkT/V")).toBeNull();
    expect(parseShortAnswer("x ≈ 909 cm³")).toMatchObject({ answer: 909, unit: "cm³" });
    expect(parseShortAnswer("9,8 m/s²")).toMatchObject({ answer: 9.8, unit: "m/s²" });
    expect(parseShortAnswer("81%")).toMatchObject({ answer: 81, unit: "%" });
    expect(parseShortAnswer("1,3π rad")).toMatchObject({ unit: "rad" });
  });
  it("trắc nghiệm: 1 đáp án; \"A hoặc B\" (đề lỗi, 2 đáp án) thì không chấm tự động", () => {
    expect(["D", "D (theo hướng dẫn)", "B.", "C – theo video"].map(parseMcqAnswer)).toEqual([3, 3, 1, 2]);
    expect(["A hoặc B", "A/B", "A, C", "B hay D", "A = 2 J", "Đáp án khác"].map(parseMcqAnswer)).toEqual([null, null, null, null, null, null]);
  });
  it("trả lời ngắn: số + đơn vị, ≈, \"a = 4\", π; sai số theo cách làm tròn của đáp án", () => {
    expect(parseShortAnswer("−8 cm")).toEqual({ answer: -8, tolerance: { kind: "abs", value: 0.5 }, unit: "cm" });
    expect(parseShortAnswer("≈ 17,3 cm/s")).toEqual({ answer: 17.3, tolerance: { kind: "abs", value: 0.05 }, unit: "cm/s" });
    expect(parseShortAnswer("0,195 J")?.tolerance).toEqual({ kind: "abs", value: 0.0005 });
    expect(parseShortAnswer("a = 4")).toMatchObject({ answer: 4, unit: "" });
    expect(parseShortAnswer("81%")).toMatchObject({ answer: 81, unit: "%" });
    expect(parseShortAnswer("A = 1 (đơn vị theo trục x)")).toMatchObject({ answer: 1, unit: "" });
    const pi3 = parseShortAnswer("π/3 rad")!;
    expect(pi3.tolerance.kind).toBe("rel");
    expect(withinTolerance(1.05, pi3.answer, pi3.tolerance)).toBe(true);
    expect(parseShortAnswer("1,3π rad")!.answer).toBeCloseTo(4.084, 3);
    expect(parseShortAnswer("±2π√46 ≈ ±42,6 cm/s")).toBeNull();
    expect(parseShortAnswer("—")).toBeNull();
    expect(parseTfAnswer("Đ – S – Đ – Đ")).toEqual([true, false, true, true]);
    expect(parseTfAnswer("Không làm được")).toBeNull();
  });

  it("tách từng đề, 3 phần, ghép ảnh; đối chiếu bảng đáp án nhanh", async () => {
    const r = await parseExamDocx(FIXTURE);
    expect(r.exams.map((e) => e.title)).toEqual(["Đề giữa học kì 1 – Số 01", "Đề giữa học kì 1 – Số 02"]);
    const e = r.exams[0]!;
    expect(e.questions.map((q) => [q.part, q.number, q.answer.type])).toEqual([
      ["mcq", 1, "mcq"], ["tf", 1, "tf"], ["numeric", 1, "numeric"], ["numeric", 2, "numeric"], ["numeric", 3, "numeric"],
    ]);
    const msgs = r.warnings.filter((w) => w.exam === e.title).map((w) => `${w.part}${w.number}: ${w.message.replace(/ – (bỏ|nên|đang) .*$/, "")}`);
    expect(msgs).toEqual([
      "mcq2: Đáp án “—” không chấm tự động được",
      expect.stringMatching(/^tf1: Ghép 2 ảnh/),
      "tf1: Lời giải ghi “Đ – S – Đ – Đ” nhưng bảng đáp án nhanh ghi “Đ – S – Đ – S”",
      "numeric4: Đáp án “±2√3 cm” không chấm tự động được",
    ]);
  });
});

describe("nhập đề thi", () => {
  it("tạo đề theo thứ tự, câu nằm trong nhóm Đề thi, nhập lại không trùng; không lẫn vào luyện chuyên đề", async () => {
    const t = await testCtx();
    const ch = t.chapters[7]!; // Ly 11 · Chuong 1
    const prev = await previewExamImport(t.ctx, FIXTURE, ch.id);
    expect(prev.exams.map((e) => [e.title, e.counts, e.answers.mcq, e.answers.tf])).toEqual([
      ["Vật lí 11 – Đề giữa học kì 1 – Số 01", { mcq: 1, tf: 1, numeric: 3 }, "C", ["ĐSĐĐ"]],
      ["Vật lí 11 – Đề giữa học kì 1 – Số 02", { mcq: 1, tf: 1, numeric: 3 }, "C", ["ĐSĐĐ"]],
    ]);
    expect(JSON.stringify(prev)).not.toContain("data:image"); // xem truoc khong gui anh

    const res = await commitExamImport(t.ctx, FIXTURE, { chapterId: ch.id });
    expect(res).toMatchObject({ examsCreated: 2, examsSkipped: 0, questionsInserted: 9, questionsReused: 1 });
    expect(await commitExamImport(t.ctx, FIXTURE, { chapterId: ch.id })).toMatchObject({ examsCreated: 0, examsSkipped: 2, questionsInserted: 0 });

    const exams = await t.ctx.db.select().from(schema.exams);
    expect(exams.map((e) => [e.title, e.durationMinutes, e.published, e.grade, e.term])).toContainEqual(["Vật lí 11 – Đề giữa học kì 1 – Số 01", 50, true, 11, "ghk1"]);

    // nhom "De thi" chi hien trong cay quan tri, khong hien o trang chuong / luyen ngau nhien
    const tree = (await adminTree(t.ctx)).find((c) => c.id === ch.id)!;
    expect(tree.kinds.find((k) => k.kind === "exam")).toMatchObject({ total: 9 });
    const ov = await chapterOverview(t.ctx, t.studentId, ch.id);
    expect(ov.topics).toEqual([]);
    expect(ov.totalQuestions).toBe(0);
    await expect(startPractice(t.ctx, t.studentId, { chapterId: ch.id, count: 10 })).rejects.toThrow("Không có câu hỏi phù hợp");
  });

  it("trang học sinh: đề có lớp + kì; câu trong đề không tính vào chuyên đề / tiến độ chương", async () => {
    const t = await testCtx();
    const ch = t.chapters[7]!;
    const before = (await gradeCounts(t.ctx)).find((g) => g.grade === 11)!;
    await commitExamImport(t.ctx, FIXTURE, { chapterId: ch.id });
    const after = (await gradeCounts(t.ctx)).find((g) => g.grade === 11)!;
    expect(after).toMatchObject({ questions: before.questions, topics: before.topics, exams: before.exams + 2 });

    const d = await studentDashboard(t.ctx, t.studentId);
    const mine = d.exams.filter((e) => e.title.includes("Đề giữa học kì 1"));
    expect(mine.map((e) => [e.grade, e.term, e.questionCount, e.attempts, e.inProgressId, e.lastSubmittedId])).toEqual([
      [11, "ghk1", 5, 0, null, null], [11, "ghk1", 5, 0, null, null],
    ]);
    expect(d.chapters.find((c) => c.id === ch.id)).toMatchObject({ total: 0, topics: 0 });

    // lam xong de -> co diem gan nhat, nhung tien do chuong van khong tinh cau trong de
    const a = await startExam(t.ctx, t.studentId, mine[0]!.id);
    await submitAttempt(t.ctx, t.studentId, a.id);
    const d2 = await studentDashboard(t.ctx, t.studentId);
    expect(d2.exams.find((e) => e.id === mine[0]!.id)).toMatchObject({ attempts: 1, lastSubmittedId: a.id, last10: 0, best10: 0 });
    expect(d2.chapters.find((c) => c.id === ch.id)).toMatchObject({ done: 0 });
  });

  it("làm đề: không lộ đáp án trước khi nộp; chấm Đ/S lũy tiến và trả lời ngắn theo sai số", async () => {
    const t = await testCtx();
    const ch = t.chapters[7]!;
    await commitExamImport(t.ctx, FIXTURE, { chapterId: ch.id });
    const [exam] = await t.ctx.db.select().from(schema.exams).where(eq(schema.exams.title, "Vật lí 11 – Đề giữa học kì 1 – Số 01"));
    const v = await startExam(t.ctx, t.studentId, exam!.id);
    expect(v.items.map((i) => i.content.type)).toEqual(["mcq", "tf", "numeric", "numeric", "numeric"]);
    expect(v.items[2]!.content).toMatchObject({ unit: "cm" });
    const raw = JSON.stringify(v);
    expect(raw).not.toMatch(/answerKey|"answers"|"correct"|tolerance|LOI-GIAI-MAT/);

    const [mcq, tf, n1, n2, n3] = v.items;
    await saveAnswer(t.ctx, t.studentId, v.id, mcq!.questionId, { type: "mcq", choice: 2 });
    await saveAnswer(t.ctx, t.studentId, v.id, tf!.questionId, { type: "tf", answers: [true, false, true, false] });
    await saveAnswer(t.ctx, t.studentId, v.id, n1!.questionId, { type: "numeric", value: "-8,3" });
    await saveAnswer(t.ctx, t.studentId, v.id, n2!.questionId, { type: "numeric", value: "1,05" });
    await saveAnswer(t.ctx, t.studentId, v.id, n3!.questionId, { type: "numeric", value: "5" });
    const done = await submitAttempt(t.ctx, t.studentId, v.id);
    expect(done.items.map((i) => i.reveal!.result.earned)).toEqual([0.25, 0.5, 0.25, 0.25, 0]);
    expect(JSON.stringify(done)).toContain("LOI-GIAI-MAT-1"); // sau khi nop moi thay loi giai
  });
});
