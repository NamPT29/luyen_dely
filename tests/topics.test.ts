import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseTopicDocx, WordFileError } from "@/lib/import/word";
import { checkPracticeItem, getAttemptView, saveAnswer, startPractice } from "@/services/attempts";
import { chapterOverview, commitTopicImport, getImage, previewTopicImport } from "@/services/topics";
import { listQuestions } from "@/services/questions";
import { testCtx } from "./helpers";

const FIXTURE = readFileSync(path.resolve(__dirname, "fixtures/chuyen-de-mau.docx"));
const LESSON_FIXTURE = readFileSync(path.resolve(__dirname, "fixtures/bai-hoc-dung-sai.docx"));
const TEXT_FIXTURE = readFileSync(path.resolve(__dirname, "fixtures/chuyen-de-go-chu.docx"));
const SHORT_FIXTURE = readFileSync(path.resolve(__dirname, "fixtures/tra-loi-ngan.docx"));

describe("đọc file Word chuyên đề", () => {
  it("tách chuyên đề theo tiêu đề, ảnh -> đề, đáp án, lời giải; bỏ ghi chú tự giải", async () => {
    const r = await parseTopicDocx(FIXTURE);
    expect(r.topics.map((t) => [t.title, t.questions.map((q) => `${q.number}${"ABCD"[q.answer]}`)])).toEqual([
      ["Dạng 1. Chuyển động thẳng đều", ["1C", "3A"]], // câu 3: đáp án lấy từ "Chọn A" trong lời giải
      ["Dạng 2.1. Vật thả rơi", ["1D"]], // tiêu đề con "2.1." -> "Dạng 2.1."; đáp án chữ thường "d"
    ]);
    const q1 = r.topics[0]!.questions[0]!;
    expect(q1.explanation).toBe("s = v.t = 5.10 = 50 m\n→ Chọn C.");
    expect(q1.image?.mime).toBe("image/png");
    expect(r.skippedNotes).toBe(1);
    expect(r.warnings.map((w) => [w.number, w.message.split(" ")[0]])).toEqual([[2, "Câu"], [4, "Không"]]); // tự luận, thiếu ảnh
  });

  it("dòng \"Lời giải (đáp án...)\" không có \"Câu N\": đánh số theo thứ tự trong từng chuyên đề", async () => {
    const r = await parseTopicDocx(readFileSync(path.resolve(__dirname, "fixtures/chuyen-de-khong-so-cau.docx")));
    expect(r.topics.map((t) => [t.title, t.questions.map((q) => `${q.number}${"ABCD"[q.answer]}`)])).toEqual([
      ["Dạng 1. Tổng hợp lực", ["1C", "2B"]],
      ["Dạng 2. Cân bằng", ["1A"]],
    ]);
    expect(r.topics[0]!.questions[1]!.explanation).toBe("giải câu 2");
    expect(r.skippedNotes).toBe(2);
    expect(r.warnings).toEqual([{ topic: "Dạng 1. Tổng hợp lực", number: 3, message: expect.stringContaining("Không tìm thấy đáp án") }]);
  });

  it("đề gõ chữ: lời dẫn + hình + A–D (từng dòng hoặc chung dòng), \"Đáp án: X\", \"Giải:\"; bỏ phần lý thuyết", async () => {
    const r = await parseTopicDocx(TEXT_FIXTURE);
    expect(r.topics.map((t) => [t.title, t.questions.map((q) => `${q.number}${"ABCD"[q.answer]}`)])).toEqual([
      ["BÀI 2. BA ĐỊNH LUẬT NIU-TƠN", ["1B", "2A"]],
      ["BÀI 3. LỰC HẤP DẪN", ["1B"]],
    ]);
    const [q1, q2] = r.topics[0]!.questions;
    expect(q1).toMatchObject({
      statement: "Khi xe buýt tăng tốc đột ngột thì hành khách", image: null,
      options: ["dừng lại ngay.", "ngả người về phía sau.", "chúi người về phía trước.", "ngả người sang bên."],
      explanation: "Quán tính ⇒ ngả về phía sau.\nA, C, D sai ⇒ chọn B.",
    });
    expect(q2!.options).toEqual(["hướng lên.", "hướng xuống.", "bằng 0.", "vuông góc mặt nghiêng."]);
    expect(q2!.image?.mime).toBe("image/png");
    expect(r.warnings).toEqual([{ topic: "BÀI 2. BA ĐỊNH LUẬT NIU-TƠN", number: 3, message: expect.stringContaining("Không tìm thấy đáp án") }]);
  });

  it("tên bài (kiểu Title) làm tiền tố chuyên đề; câu Đúng/Sai \"a Đ; b S…\"; đề tách 2 ảnh được ghép lại", async () => {
    const r = await parseTopicDocx(LESSON_FIXTURE);
    expect(r.topics.map((t) => [t.title, t.questions.map((q) => q.number)])).toEqual([
      ["Bài 2. Các đại lượng điều hòa – Ví dụ minh họa", [1, 2]],
      ["Bài 2. Các đại lượng điều hòa – Luyện tập", [1]],
      ["Bài 2. Các đại lượng điều hòa – Bài tập rèn luyện", [1]],
      ["Bài 2. Các đại lượng điều hòa – Level 1", [2]],
    ]);
    expect(r.topics[2]!.questions[0]!.answer).toBe(3);
    const [q1, q2] = r.topics[0]!.questions;
    expect(q1!.tf).toEqual([true, false, false, true]);
    expect(q2!.tf).toBeNull();
    expect(q2!.answer).toBe(2);
    const { PNG } = await import("pngjs");
    const img = PNG.sync.read(q1!.image!.data);
    expect([img.width, img.height]).toEqual([4, 5]); // 2 + 3 dong ghep doc
    // "dap an: a) T = 4 s" va "dap an: A = 4 cm" khong phai phuong an A -> bo qua, khong cham nham
    expect(r.warnings.map((w) => [w.number, w.message.split(" – ")[0]])).toEqual([
      [1, expect.stringContaining("Ghép 2 ảnh")], [2, "Không tìm thấy đáp án A/B/C/D (hoặc đáp số trả lời ngắn)"], [3, "Không tìm thấy đáp án A/B/C/D (hoặc đáp số trả lời ngắn)"],
      [4, "Không tìm thấy đáp án A/B/C/D (hoặc đáp số trả lời ngắn)"], // "C cach A 14 cm" la ten diem, khong phai phuong an C
      [1, "Không tìm thấy đáp án A/B/C/D (hoặc đáp số trả lời ngắn)"], // "A ≈ 1,16.10⁶ J" la cong A, khong phai phuong an A
    ]);
  });

  it("đề là ảnh + dòng \"Đáp án X. …\"; tên tài liệu không có \"Bài N\" làm tên chuyên đề", async () => {
    const r = await parseTopicDocx(readFileSync(path.resolve(__dirname, "fixtures/dap-an-sau-anh.docx")));
    expect(r.topics.map((t) => [t.title, t.questions.map((q) => [q.number, "ABCD"[q.answer]])])).toEqual([
      ["250 câu trắc nghiệm Dòng điện", [[1, "A"], [2, "B"]]],
    ]);
    expect(r.topics[0]!.questions[1]!.explanation).toBe("I = q/t.\n⚠ Đáp án in là D.");
    expect(r.warnings.map((w) => [w.number, w.message.split(" – ")[0]])).toEqual([[3, "Không tìm thấy đáp án A/B/C/D (hoặc đáp số trả lời ngắn)"]]); // "A = 2 J"
    const o = await parseTopicDocx(readFileSync(path.resolve(__dirname, "fixtures/on-tap-khong-tieu-de.docx")));
    expect(o.topics.map((t) => [t.title, t.questions.length])).toEqual([["Ôn tập Dòng điện", 1]]);
    expect(o.warnings).toEqual([]); // khong con "Chua phan dang"
  });

  it("đề là ảnh + \"Lời giải câu N: a) Đ b) S …\" (hoặc \"…: B\"); số câu đánh lại trong chuyên đề", async () => {
    const r = await parseTopicDocx(readFileSync(path.resolve(__dirname, "fixtures/loi-giai-cau-n.docx")));
    expect(r.topics.map((t) => [t.title, t.questions.map((q) => [q.number, q.tf ? q.tf.map((x) => (x ? "Đ" : "S")).join("") : "ABCD"[q.answer]])])).toEqual([
      ["Bài 1. Điện tích – Đúng/Sai tổng hợp", [[1, "ĐSĐS"], [2, "SSSĐ"]]],
      ["Bài 2. Tụ điện – Đúng/Sai tổng hợp", [[1, "B"]]],
    ]);
    expect(r.topics[0]!.questions[0]!.explanation).toBe("a) Cọ xát.");
    expect(r.warnings).toEqual([]);
  });

  it("câu trả lời ngắn (đề là ảnh); ghép 2 ảnh JPEG; bỏ đáp án \"A 310 K; B …\", \"A (⚠ đề lỗi)\", nhiều đáp số, đáp số có ⚠", async () => {
    const r = await parseTopicDocx(SHORT_FIXTURE);
    const qs = r.topics[0]!.questions;
    expect(r.topics.map((t) => t.title)).toEqual(["Bài 4. Nhiệt dung – Nhiệt lượng – Rèn luyện: trả lời ngắn"]);
    expect(qs.map((q) => [q.number, q.numeric ? `${q.numeric.answer} ${q.numeric.unit}` : "ABCD"[q.answer]])).toEqual([
      [1, "5678 J/(kg.K)"], [2, "940500 J"], [6, "B"],
    ]);
    expect(qs[0]!.numeric!.tolerance).toEqual({ kind: "abs", value: 0.5 });
    expect(qs[0]!.image!.mime).toBe("image/jpeg"); // 2 anh JPEG ghep thanh 1
    expect(r.warnings.map((w) => [w.number, w.message.split(" ")[0]])).toEqual([[1, "Ghép"], [3, "Không"], [4, "Đáp"], [5, "Không"], [7, "Không"], [8, "Đề"], [9, "Không"], [10, "Đáp"]]);
    // 7: dap so ghi "⚠" (dang tranh cai); 8: de co phuong an A–D nhung khong phuong an nao dung
    // 9: "Chọn C" chi nam trong ghi chu ⚠ -> khong lay lam dap an; 10: "C (⚠ video chọn D)" -> dap an tranh cai
  });

  it("file hỏng báo lỗi rõ ràng", async () => {
    await expect(parseTopicDocx(Buffer.from("not a docx"))).rejects.toBeInstanceOf(WordFileError);
  });
});

describe("nhập chuyên đề & luyện theo chuyên đề", () => {
  it("loại câu hỏi: mặc định định lượng; chọn định tính thì chuyên đề thuộc nhóm định tính", async () => {
    const t = await testCtx();
    const ch = t.chapters[1]!.id;
    await commitTopicImport(t.ctx, FIXTURE, { chapterId: ch, kind: "qualitative" });
    const ov = await chapterOverview(t.ctx, t.studentId, ch);
    expect(ov.topics.map((x) => x.kind)).toEqual(["qualitative", "qualitative"]);
    // cùng tên chuyên đề nhưng khác loại là hai chuyên đề riêng
    expect((await previewTopicImport(t.ctx, FIXTURE, ch, "quantitative")).topics.every((x) => !x.existing)).toBe(true);
    expect((await previewTopicImport(t.ctx, FIXTURE, ch, "qualitative")).topics.every((x) => x.existing)).toBe(true);
    await expect(commitTopicImport(t.ctx, FIXTURE, { chapterId: ch, kind: "khac" })).rejects.toBeTruthy();
  });

  it("nhập đề gõ chữ: lưu lời dẫn + phương án, học sinh không thấy đáp án; nhập lại không trùng", async () => {
    const t = await testCtx();
    const ch = t.chapters[2]!.id;
    const prev = await previewTopicImport(t.ctx, TEXT_FIXTURE, ch, "qualitative");
    expect(prev).toMatchObject({ total: 3, duplicates: 0 });
    expect(prev.topics[0]!.questions[0]).toMatchObject({ image: null, statement: expect.stringContaining("xe buýt") });
    expect(await commitTopicImport(t.ctx, TEXT_FIXTURE, { chapterId: ch, kind: "qualitative" })).toMatchObject({ inserted: 3, topicsCreated: 2 });
    expect(await commitTopicImport(t.ctx, TEXT_FIXTURE, { chapterId: ch, kind: "qualitative" })).toMatchObject({ inserted: 0, duplicates: 3 });

    const ov = await chapterOverview(t.ctx, t.studentId, ch);
    const v = await startPractice(t.ctx, t.studentId, { topicId: ov.topics[0]!.id });
    expect(v.items.map((i) => i.content.type === "mcq" && i.content.options[1])).toEqual(["ngả người về phía sau.", "hướng xuống."]);
    expect(v.items[1]!.content.image).toBeTruthy();
    expect(JSON.stringify(v)).not.toMatch(/Quán tính|correct"?:\s*1/);
  });

  it("nhập câu Đúng/Sai có ảnh: lưu đúng dạng, chấm lũy tiến, không lộ đáp án trước khi kiểm tra", async () => {
    const t = await testCtx();
    const ch = t.chapters[7]!.id; // Ly 11 · Chuong 1
    const prev = await previewTopicImport(t.ctx, LESSON_FIXTURE, ch);
    expect(prev.topics[0]!.questions.map((q) => [q.type, q.answer])).toEqual([["tf", "ĐSSĐ"], ["mcq", "C"]]);
    await commitTopicImport(t.ctx, LESSON_FIXTURE, { chapterId: ch });
    const ov = await chapterOverview(t.ctx, t.studentId, ch);
    const v = await startPractice(t.ctx, t.studentId, { topicId: ov.topics[0]!.id });
    const tf = v.items[0]!;
    expect(tf.content).toMatchObject({ type: "tf", statements: ["", "", "", ""] });
    expect(tf.content.image).toBeTruthy();
    expect(JSON.stringify(v)).not.toMatch(/answers|vmax/);
    await saveAnswer(t.ctx, t.studentId, v.id, tf.questionId, { type: "tf", answers: [true, false, true, true] });
    const checked = await checkPracticeItem(t.ctx, t.studentId, v.id, tf.questionId);
    expect(checked.reveal!.result.earned).toBe(0.5); // dung 3/4 y
  });

  it("nhập câu trả lời ngắn: lưu dạng numeric + đơn vị, không lộ đáp số, chấm theo sai số khi kiểm tra", async () => {
    const t = await testCtx();
    const ch = t.chapters[7]!.id;
    const prev = await previewTopicImport(t.ctx, SHORT_FIXTURE, ch);
    expect(prev.topics[0]!.questions.map((q) => [q.type, q.answer])).toEqual([["numeric", "5678 J/(kg.K)"], ["numeric", "940500 J"], ["mcq", "B"]]);
    expect(await commitTopicImport(t.ctx, SHORT_FIXTURE, { chapterId: ch })).toMatchObject({ inserted: 3 });
    const ov = await chapterOverview(t.ctx, t.studentId, ch);
    const v = await startPractice(t.ctx, t.studentId, { topicId: ov.topics[0]!.id });
    const n = v.items[0]!;
    expect(n.content).toMatchObject({ type: "numeric", unit: "J/(kg.K)" });
    expect(JSON.stringify(v)).not.toMatch(/5678|940500|tolerance/);
    await saveAnswer(t.ctx, t.studentId, v.id, n.questionId, { type: "numeric", value: "5678,3" });
    expect((await checkPracticeItem(t.ctx, t.studentId, v.id, n.questionId)).reveal!.result.status).toBe("correct");
    const n2 = v.items[1]!;
    await saveAnswer(t.ctx, t.studentId, v.id, n2.questionId, { type: "numeric", value: "940600" });
    expect((await checkPracticeItem(t.ctx, t.studentId, v.id, n2.questionId)).reveal!.result.status).not.toBe("correct");
  });

  it("xem trước không ghi DB; nhập tạo chuyên đề + câu có ảnh; nhập lại không trùng", async () => {
    const t = await testCtx();
    const ch = t.chapters[1]!.id;
    const prev = await previewTopicImport(t.ctx, FIXTURE, ch);
    expect(prev).toMatchObject({ total: 3, duplicates: 0 });
    expect(prev.topics[0]!.questions[0]!.image).toMatch(/^data:image\/png;base64,/);
    expect(await listQuestions(t.ctx)).toHaveLength(0);

    expect(await commitTopicImport(t.ctx, FIXTURE, { chapterId: ch, level: 3 })).toMatchObject({ inserted: 3, duplicates: 0, topicsCreated: 2 });
    const qs = await listQuestions(t.ctx);
    expect(qs).toHaveLength(3);
    expect(qs.every((q) => q.level === 3 && q.topicId && q.content.image)).toBe(true);
    const img = await getImage(t.ctx, qs[0]!.content.image!);
    expect(img.mime).toBe("image/png");
    expect(img.data.subarray(1, 4).toString()).toBe("PNG");

    expect(await commitTopicImport(t.ctx, FIXTURE, { chapterId: ch })).toMatchObject({ inserted: 0, duplicates: 3, topicsCreated: 0 });
    expect((await previewTopicImport(t.ctx, FIXTURE, ch)).duplicates).toBe(3);
    expect(await listQuestions(t.ctx)).toHaveLength(3);
  });

  it("luyện chuyên đề: đúng thứ tự, số câu theo tài liệu, tiếp tục lượt đang dở, tiến độ trên trang chương", async () => {
    const t = await testCtx();
    const ch = t.chapters[1]!.id;
    await commitTopicImport(t.ctx, FIXTURE, { chapterId: ch });
    let ov = await chapterOverview(t.ctx, t.studentId, ch);
    expect(ov.topics.every((x) => x.kind === "quantitative")).toBe(true);
    expect(ov.topics.map((x) => [x.title, x.total, x.done])).toEqual([["Dạng 1. Chuyển động thẳng đều", 2, 0], ["Dạng 2.1. Vật thả rơi", 1, 0]]);

    const v = await startPractice(t.ctx, t.studentId, { topicId: ov.topics[0]!.id });
    expect(v.topicTitle).toBe("Dạng 1. Chuyển động thẳng đều");
    expect(v.items.map((i) => i.displayNumber)).toEqual([1, 3]);
    expect(JSON.stringify(v)).not.toContain("Chọn C"); // lời giải chưa lộ
    expect(v.items[0]!.content).toMatchObject({ type: "mcq", options: ["", "", "", ""] });

    const qid = v.items[0]!.questionId;
    await saveAnswer(t.ctx, t.studentId, v.id, qid, { type: "mcq", choice: 2 });
    const checked = await checkPracticeItem(t.ctx, t.studentId, v.id, qid);
    expect(checked.reveal).toMatchObject({ result: { status: "correct" }, explanation: "s = v.t = 5.10 = 50 m\n→ Chọn C." });

    const again = await startPractice(t.ctx, t.studentId, { topicId: ov.topics[0]!.id });
    expect(again.id).toBe(v.id); // tiếp tục, không tạo lượt mới
    ov = await chapterOverview(t.ctx, t.studentId, ch);
    expect(ov.topics[0]).toMatchObject({ done: 1, correctCount: 1, inProgressId: v.id });
    expect((await getAttemptView(t.ctx, t.studentId, v.id)).items[1]!.reveal).toBeUndefined();
  });
});
