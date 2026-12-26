import { handle, readJson } from "@/lib/http";
import { ctx, type Params } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { updateExam } from "@/services/exams";

export const PATCH = handle(async (req: Request, { params }: Params<{ id: string }>) => {
  await requireAdmin();
  await updateExam(ctx(), (await params).id, await readJson(req));
});
