import { handle, readJson } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { getDefaultScoring, setDefaultScoring } from "@/services/settings";

export const GET = handle(async (_req: Request) => {
  await requireAdmin();
  return getDefaultScoring(ctx());
});

export const PUT = handle(async (req: Request) => {
  await requireAdmin();
  return setDefaultScoring(ctx(), await readJson(req));
});
