import { handle } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireUser } from "@/lib/session";
import { wrongNotebook } from "@/services/attempts";

export const GET = handle(async (_req: Request) => {
  const u = await requireUser();
  return wrongNotebook(ctx(), u.id);
});
