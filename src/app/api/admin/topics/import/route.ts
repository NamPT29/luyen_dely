import { badRequest, handle } from "@/lib/http";
import { WordFileError } from "@/lib/import/word";
import { ctx } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { commitTopicImport, previewTopicImport, topicImportOptions } from "@/services/topics";

/** multipart: file (.docx), chapterId, level, mode=preview|commit */
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Thiếu file");
  const opts = topicImportOptions.parse({ chapterId: form.get("chapterId"), level: form.get("level") ?? undefined, kind: form.get("kind") ?? undefined });
  const buf = Buffer.from(await file.arrayBuffer());
  try {
    return form.get("mode") === "commit" ? await commitTopicImport(ctx(), buf, opts) : await previewTopicImport(ctx(), buf, opts.chapterId, opts.kind);
  } catch (e) {
    if (e instanceof WordFileError) throw badRequest(e.message);
    throw e;
  }
});
