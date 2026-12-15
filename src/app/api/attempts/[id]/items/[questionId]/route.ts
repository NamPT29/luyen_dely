import { handle, readJson } from "@/lib/http";
import { ctx, type Params } from "@/lib/server";
import { requireUser } from "@/lib/session";
import { saveAnswer } from "@/services/attempts";

export const PUT = handle(async (req: Request, { params }: Params<{ id: string; questionId: string }>) => {
  const u = await requireUser();
  const { id, questionId } = await params;
  return saveAnswer(ctx(), u.id, id, questionId, await readJson(req));
});
