import { handle } from "@/lib/http";
import { ctx, type Params } from "@/lib/server";
import { requireUser } from "@/lib/session";
import { getAttemptView } from "@/services/attempts";

export const GET = handle(async (_req: Request, { params }: Params<{ id: string }>) => {
  const u = await requireUser();
  return getAttemptView(ctx(), u.id, (await params).id);
});
