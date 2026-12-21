import { handle, readJson } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { moveQuestions } from "@/services/questions";

/** { ids | filter, toChapterId }: chuyen cau hoi (kem chuyen de) sang chuong khac. */
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return moveQuestions(ctx(), await readJson(req));
});
