import { handle } from "@/lib/http";
import { ctx, type Params } from "@/lib/server";
import { requireUser } from "@/lib/session";
import { checkPracticeItem } from "@/services/attempts";

/** Chi cho bai luyen tap; de thi tra 403 trong service. */
export const POST = handle(async (_req: Request, { params }: Params<{ id: string; questionId: string }>) => {
  const u = await requireUser();
  const { id, questionId } = await params;
  return checkPracticeItem(ctx(), u.id, id, questionId);
});
