import { badRequest } from "@/lib/http";
import { readWorkbook } from "@/lib/import/excel";
import { parseRows, type ParseResult } from "@/lib/import/rows";
import type { Ctx } from "./context";
import { insertQuestions, listChapters } from "./questions";

/** Xem truoc: doc file, bao loi tung dong, KHONG ghi DB. */
export async function previewImport(ctx: Ctx, file: ArrayBuffer | Buffer): Promise<ParseResult> {
  const rows = await readWorkbook(file);
  const chapters = await listChapters(ctx);
  return parseRows(rows, chapters);
}

/**
 * Nhap that. Mac dinh tat ca-hoac-khong: co loi thi khong ghi gi.
 * skipInvalid=true: chi ghi cac dong hop le.
 */
export async function commitImport(ctx: Ctx, file: ArrayBuffer | Buffer, opts: { skipInvalid?: boolean } = {}) {
  const res = await previewImport(ctx, file);
  if (res.errors.length > 0 && !opts.skipInvalid) {
    throw badRequest(`File còn ${res.errors.length} lỗi, chưa nhập gì. Sửa file hoặc chọn bỏ qua dòng lỗi.`);
  }
  const ids = await ctx.db.transaction(async (tx) => insertQuestions({ ...ctx, db: tx as unknown as Ctx["db"] }, res.valid.map((v) => v.question)));
  return { inserted: ids.length, skipped: res.totalRows - res.valid.length, errors: res.errors };
}
