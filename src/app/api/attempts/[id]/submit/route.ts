import { handle } from "@/lib/http";
import { ctx, type Params } from "@/lib/server";
import { requireUser } from "@/lib/session";
import { submitAttempt } from "@/services/attempts";

export const POST = handle(async (_req: Request, { params }: Params<{ id: string }>) => {
  const u = await requireUser();
  return submitAttempt(ctx(), u.id, (await params).id);
});
