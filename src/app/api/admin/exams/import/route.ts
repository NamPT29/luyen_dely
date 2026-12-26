import { badRequest, handle } from "@/lib/http";
import { WordFileError } from "@/lib/import/word";
import { ctx } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { commitExamImport, examImportOptions, previewExamImport } from "@/services/examImport";

export const dynamic = "force-dynamic";

/** multipart: file (.docx nhieu de), chapterId, level, durationMinutes, published, mode=preview|commit */
export const POST = handle(async (req: Request) => {
  const admin = await requireAdmin();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Thiếu file");
  const opts = examImportOptions.parse({
    chapterId: form.get("chapterId"), level: form.get("level") ?? undefined,
    durationMinutes: form.get("durationMinutes") ?? undefined, published: form.get("published") ?? "true",
  });
  const buf = Buffer.from(await file.arrayBuffer());
  try {
    return form.get("mode") === "commit" ? await commitExamImport(ctx(), buf, opts, admin.id) : await previewExamImport(ctx(), buf, opts.chapterId);
  } catch (e) {
    if (e instanceof WordFileError) throw badRequest(e.message);
    throw e;
  }
});
