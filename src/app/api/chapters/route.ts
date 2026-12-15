import { handle } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireUser } from "@/lib/session";
import { listChapters } from "@/services/questions";

export const GET = handle(async (_req: Request) => {
  await requireUser();
  return listChapters(ctx());
});
