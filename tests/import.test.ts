import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildTemplate, readWorkbook, ImportFileError } from "@/lib/import/excel";
import { parseRows, type ChapterRef, type RawRow } from "@/lib/import/rows";
import { commitImport, previewImport } from "@/services/import";
import { listQuestions } from "@/services/questions";
import { testCtx } from "./helpers";

const chapters: ChapterRef[] = [{ id: "11111111-1111-4111-8111-111111111111", slug: "dong-hoc", name: "Chương 2. Động học" }];
const row = (n: number, cells: RawRow["cells"]): RawRow => ({ rowNumber: n, cells });
const good = { type: "mcq", chapter: "dong-hoc", level: "2", statement: "Đề?", a: "1", b: "2", c: "3", d: "4", answer: "C" } as const;

describe("parse từng dòng", () => {
  it("dòng hợp lệ cả 3 dạng", () => {
    const r = parseRows([
      row(2, good),
      row(3, { ...good, type: "tf", answer: "ĐSĐS" }),
      row(4, { type: "numeric", chapter: "Chương 2. Động học", level: "3", statement: "Tính", answer: "19,6", tolerance: "5", tolerance_type: "rel", unit: "m" }),
    ], chapters);
    expect(r.errors).toEqual([]);
    expect(r.valid.map((v) => v.question.answerKey)).toEqual([
      { type: "mcq", correct: 2 },
      { type: "tf", answers: [true, false, true, false] },
      { type: "numeric", answer: 19.6, tolerance: { kind: "rel", value: 0.05 } },
    ]);
  });

  it("báo lỗi đúng dòng, đúng cột, nhiều lỗi một dòng", () => {
    const r = parseRows([
      row(2, good),
      row(3, { ...good, level: "5", answer: "E" }),
      row(4, { ...good, type: "xyz" }),
      row(5, { ...good, chapter: "khong-co", b: "" }),
      row(6, { ...good, type: "tf", answer: "ĐSĐ" }),
      row(7, { type: "numeric", chapter: "dong-hoc", level: "1", statement: "x", answer: "abc", tolerance: "-1" }),
    ], chapters);
    expect(r.valid.map((v) => v.row)).toEqual([2]);
    const by = (row: number) => r.errors.filter((e) => e.row === row).map((e) => e.field).sort();
    expect(by(3)).toEqual(["answer", "level"]);
    expect(by(4)).toEqual(["type"]);
    expect(by(5)).toEqual(["b", "chapter"]);
    expect(by(6)).toEqual(["answer"]);
    expect(by(7)).toEqual(["answer", "tolerance"]);
    expect(r.totalRows).toBe(6);
  });
});

async function xlsx(rows: unknown[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("s");
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const HEAD = ["type", "chapter", "level", "statement", "a", "b", "c", "d", "answer"];

describe("file Excel", () => {
  it("file mẫu tải về đọc lại được và không có lỗi", async () => {
    const t = await testCtx();
    const res = await previewImport(t.ctx, await buildTemplate());
    expect(res.errors).toEqual([]);
    expect(res.valid).toHaveLength(3);
  });

  it("xem trước không ghi DB; commit có lỗi thì không ghi gì (mặc định)", async () => {
    const t = await testCtx();
    const buf = await xlsx([HEAD, ["mcq", "dong-hoc", 1, "ok", "a", "b", "c", "d", "A"], ["mcq", "dong-hoc", 9, "lỗi", "a", "b", "c", "d", "A"], [], ["mcq", "dong-hoc", 2, "ok2", "a", "b", "c", "d", "B"]]);
    const prev = await previewImport(t.ctx, buf);
    expect(prev.valid).toHaveLength(2);
    expect(prev.errors).toEqual([{ row: 3, field: "level", message: expect.any(String) }]);
    expect(await listQuestions(t.ctx)).toHaveLength(0);

    await expect(commitImport(t.ctx, buf)).rejects.toMatchObject({ status: 400 });
    expect(await listQuestions(t.ctx)).toHaveLength(0);

    const out = await commitImport(t.ctx, buf, { skipInvalid: true });
    expect(out).toMatchObject({ inserted: 2, skipped: 1 });
    expect(await listQuestions(t.ctx)).toHaveLength(2);
  });

  it("file sai: thiếu cột bắt buộc, không phải xlsx", async () => {
    await expect(readWorkbook(await xlsx([["type", "level"], ["mcq", 1]]))).rejects.toBeInstanceOf(ImportFileError);
    await expect(readWorkbook(Buffer.from("not an excel file"))).rejects.toBeInstanceOf(ImportFileError);
  });
});

describe("tìm kiếm & thống kê câu hỏi (admin)", () => {
  it("tìm theo đề bài, ký tự % được hiểu là chữ thường", async () => {
    const t = await testCtx();
    const { createQuestion, listQuestions, questionCounts } = await import("@/services/questions");
    const base = { chapterId: t.chapters[0]!.id, level: 1, answerKey: { type: "mcq", correct: 0 } };
    await createQuestion(t.ctx, { ...base, content: { type: "mcq", statement: "Vận tốc 100% ánh sáng", options: ["a", "b", "c", "d"] } });
    await createQuestion(t.ctx, { ...base, content: { type: "mcq", statement: "Gia tốc rơi tự do", options: ["a", "b", "c", "d"] } });
    expect((await listQuestions(t.ctx, { search: "vận TỐC" })).length).toBe(1);
    expect((await listQuestions(t.ctx, { search: "100%" })).length).toBe(1);
    expect((await listQuestions(t.ctx, { search: "%" })).length).toBe(1);
    expect(await questionCounts(t.ctx)).toEqual([{ chapterId: t.chapters[0]!.id, level: 1, type: "mcq", active: true, n: 2 }]);
  });
});
