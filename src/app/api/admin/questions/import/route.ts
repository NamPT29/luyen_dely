import { badRequest, handle } from "@/lib/http";
import { ImportFileError } from "@/lib/import/excel";
import { ctx } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { commitImport, previewImport } from "@/services/import";

/** multipart: file, mode=preview|commit, skipInvalid=true|false */
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Thiếu file");
  const buf = await file.arrayBuffer();
  try {
    if (form.get("mode") === "commit") {
      return await commitImport(ctx(), buf, { skipInvalid: form.get("skipInvalid") === "true" });
    }
    const r = await previewImport(ctx(), buf);
    return { totalRows: r.totalRows, valid: r.valid.length, errors: r.errors, preview: r.valid.slice(0, 50).map((v) => ({ row: v.row, type: v.question.content.type, level: v.question.level, statement: v.question.content.statement })) };
  } catch (e) {
    if (e instanceof ImportFileError) throw badRequest(e.message);
    throw e;
  }
});
